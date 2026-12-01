import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { z } from "zod";

import type { ServerServices } from "../../services.js";
import type { KoboSubmission, KoboToolResult, ToolRuntimeContext } from "../../types.js";
import { detectIdentifier } from "../../utils/autoQuality.js";
import { fetchAll, writeReport } from "../../utils/qualityActions.js";
import { FieldResolver, text } from "../../utils/qualityEngine.js";
import { sheetsToBuffer } from "../../utils/qualityWorkbook.js";
import { applyFiltersWithTrace, describeFilter, type FilterSpec } from "../../utils/recordFilters.js";
import { normalizeText } from "../../utils/fieldNormalizer.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";

const filterSchema = z.object({
  field: z.string().describe("Campo del formulario, o _validation_status para el estado de validación"),
  op: z.enum(["eq", "neq", "in", "not_in", "empty", "not_empty", "gt", "gte", "lt", "lte", "between", "contains", "regex"]),
  value: z.unknown().optional(),
  label: z.string().optional(),
});

const definitionShape = {
  unit: z
    .object({
      fields: z.array(z.string()).optional().describe("Campos que identifican una unidad única (persona, hogar, parcela...)"),
      auto: z.boolean().optional().describe("Inferir el identificador de la unidad por la forma de los datos"),
    })
    .optional()
    .describe("Unidad de análisis. Sin esto cada registro cuenta como una unidad."),
  universe: z.array(filterSchema).optional().describe("Población elegible: filtros en cascada"),
  numerator: z.array(filterSchema).optional().describe("Condiciones adicionales del numerador, sobre el universo"),
  denominator: z
    .union([z.literal("universe"), z.array(filterSchema), z.number()])
    .optional()
    .describe("'universe' (por defecto), filtros sobre el universo, o una meta numérica externa"),
  excludeStatuses: z
    .array(z.enum(["approved", "pending", "not_approved", "unset"]))
    .optional()
    .describe("Estados de validación que no cuentan (p. ej. ['not_approved'])"),
};

const inputSchema = z.object({
  projectUid: z.string().optional(),
  name: z.string().optional().describe("Nombre del indicador; si solo se da el nombre se carga su definición guardada"),
  ...definitionShape,
  expected: z
    .object({ metric: z.enum(["numerator", "denominator"]).default("numerator"), value: z.number() })
    .optional()
    .describe("Cifra que el usuario esperaba o ve en otro tablero: activa la conciliación"),
  outputPath: z.string().optional(),
});

type Input = z.infer<typeof inputSchema>;
type Definition = Pick<Input, "unit" | "universe" | "numerator" | "denominator" | "excludeStatuses">;

interface Evaluation {
  numerator: number;
  denominator: number | null;
  waterfall: Array<{ etapa: string; criterio: string; antes: number; despues: number; excluidos: number }>;
  excluded: Array<{ _id: string; etapa: string; criterio: string; duplicadoDe: string }>;
  included: string[];
  unitKey?: string[];
  unresolved: string[];
}

function completeness(record: KoboSubmission): number {
  return Object.entries(record).filter(([key, value]) => !key.startsWith("_") && text(value) !== "").length;
}

function evaluate(
  records: KoboSubmission[],
  resolver: FieldResolver,
  definition: Definition,
  unitKeys: string[] | undefined,
  skip?: { stage: "universo" | "numerador" | "unidad" | "estado"; index?: number },
): Evaluation {
  const waterfall: Evaluation["waterfall"] = [];
  const excluded: Evaluation["excluded"] = [];
  const unresolved: string[] = [];
  let current = records;
  waterfall.push({ etapa: "base", criterio: "Registros en el proyecto", antes: records.length, despues: records.length, excluidos: 0 });

  const run = (etapa: string, filters: FilterSpec[], stageName: "universo" | "numerador" | "estado") => {
    const effective = filters.filter((_f, index) => !(skip?.stage === stageName && (skip.index ?? 0) === index));
    const { kept, steps, unresolved: missing } = applyFiltersWithTrace(current, effective, resolver);
    unresolved.push(...missing);
    for (const step of steps) {
      waterfall.push({ etapa, criterio: step.label, antes: step.before, despues: step.after, excluidos: step.excludedIds.length });
      for (const id of step.excludedIds) {
        excluded.push({ _id: id, etapa, criterio: step.label, duplicadoDe: "" });
      }
    }
    current = kept;
  };

  if (definition.excludeStatuses?.length) {
    run("estado", [{ field: "_validation_status", op: "not_in", value: definition.excludeStatuses, label: `Excluir estados: ${definition.excludeStatuses.join(", ")}` }], "estado");
  }
  run("universo", (definition.universe ?? []) as FilterSpec[], "universo");

  if (unitKeys?.length && skip?.stage !== "unidad") {
    const groups = new Map<string, KoboSubmission[]>();
    const withoutKey: KoboSubmission[] = [];
    for (const record of current) {
      const key = unitKeys.map((k) => normalizeText(text(record[k])).replace(/\s+/gu, "")).join("|");
      if (!key.replace(/\|/gu, "")) {
        withoutKey.push(record);
        continue;
      }
      groups.set(key, [...(groups.get(key) ?? []), record]);
    }
    const keepers: KoboSubmission[] = [...withoutKey];
    const before = current.length;
    let removed = 0;
    for (const members of groups.values()) {
      const sorted = [...members].sort(
        (a, b) => completeness(b) - completeness(a) || text(a._submission_time).localeCompare(text(b._submission_time)),
      );
      keepers.push(sorted[0]!);
      for (const duplicate of sorted.slice(1)) {
        removed += 1;
        excluded.push({ _id: String(duplicate._id), etapa: "unidad", criterio: "Unidad repetida (se cuenta una vez)", duplicadoDe: String(sorted[0]!._id) });
      }
    }
    current = keepers;
    waterfall.push({ etapa: "unidad", criterio: `Deduplicar por ${unitKeys.join(" + ")}`, antes: before, despues: current.length, excluidos: removed });
  }

  const universe = current;
  run("numerador", (definition.numerator ?? []) as FilterSpec[], "numerador");
  const numeratorRecords = current;

  let denominator: number | null = universe.length;
  if (typeof definition.denominator === "number") {
    denominator = definition.denominator;
  } else if (Array.isArray(definition.denominator)) {
    current = universe;
    const { kept } = applyFiltersWithTrace(universe, definition.denominator as FilterSpec[], resolver);
    denominator = kept.length;
  }

  return {
    numerator: numeratorRecords.length,
    denominator,
    waterfall,
    excluded,
    included: numeratorRecords.map((record) => String(record._id)),
    unitKey: unitKeys,
    unresolved: [...new Set(unresolved)],
  };
}

export function createKoboIndicatorTool(services: ServerServices) {
  return {
    name: "kobo_indicator",
    description: toolDescription(
      "Auditoría inteligente de indicadores. Calcula un indicador con definición explícita (unidad de análisis, universo, numerador, denominador, exclusiones) y devuelve la cascada exacta de filtros con los IDs incluidos y excluidos en cada paso. Si el usuario dice 'esa cifra no cuadra' (parámetro expected), concilia: prueba qué criterio, deduplicación o estado explica la diferencia y muestra los registros concretos. La definición se guarda por nombre para reutilizarla. Determinista: la IA no calcula, solo interpreta.",
      "Indicator audit. Computes an indicator from an explicit definition (unit, universe, numerator, denominator, exclusions) and returns the exact filter waterfall with included/excluded IDs per step. With `expected`, reconciles the difference by testing which criterion, dedupe or status explains it. Definitions are saved by name. Deterministic.",
    ),
    inputSchema,
    handler: async (input: Input, context: ToolRuntimeContext): Promise<KoboToolResult> =>
      safeToolCall(services, async () => {
        const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
        const dir = join(services.config.KOBO_LOCAL_STATE_DIR, "indicators");
        const safeName = input.name?.replace(/[^\w.-]+/gu, "_");
        let definition: Definition = {
          unit: input.unit,
          universe: input.universe,
          numerator: input.numerator,
          denominator: input.denominator,
          excludeStatuses: input.excludeStatuses,
        };
        const provided = Object.values(definition).some((value) => value !== undefined);
        if (safeName && !provided) {
          try {
            definition = JSON.parse(await readFile(join(dir, `${projectUid}__${safeName}.json`), "utf8"));
          } catch {
            return { success: false, message: `No existe una definición guardada llamada '${input.name}'.` };
          }
        } else if (safeName) {
          await mkdir(dir, { recursive: true });
          await writeFile(join(dir, `${projectUid}__${safeName}.json`), JSON.stringify(definition, null, 2), "utf8");
        }

        const records = await fetchAll(services, projectUid);
        const resolver = new FieldResolver(records);

        let unitKeys: string[] | undefined;
        if (definition.unit?.fields?.length) {
          unitKeys = definition.unit.fields.map((field) => resolver.resolve(field)).filter((key): key is string => Boolean(key));
        } else if (definition.unit?.auto) {
          const keys = new Set(records.flatMap((record) => Object.keys(record)));
          const best = [...keys]
            .filter((key) => !key.startsWith("_"))
            .map((key) => ({ key, shape: detectIdentifier(records.map((r) => text(r[key])).filter(Boolean)) }))
            .filter((item) => item.shape)
            .sort((a, b) => b.shape!.distinctRatio - a.shape!.distinctRatio)[0];
          unitKeys = best ? [best.key] : undefined;
        }

        const base = evaluate(records, resolver, definition, unitKeys);
        const pct = base.denominator ? (base.numerator / base.denominator) * 100 : null;

        // Conciliación: ¿qué escenario reproduce la cifra esperada?
        const explanation: string[] = [];
        const scenarios: Array<{ escenario: string; numerador: number; denominador: number | null }> = [];
        if (input.expected) {
          const metric = input.expected.metric;
          const observed = metric === "numerator" ? base.numerator : base.denominator ?? 0;
          const diff = observed - input.expected.value;
          const add = (escenario: string, ev: Evaluation) => {
            const value = metric === "numerator" ? ev.numerator : ev.denominator ?? 0;
            scenarios.push({ escenario, numerador: ev.numerator, denominador: ev.denominator });
            if (value === input.expected!.value) {
              explanation.push(`✔ ${escenario} → ${value}, coincide con lo esperado.`);
            }
          };
          (definition.universe ?? []).forEach((spec, index) =>
            add(`Sin el criterio de universo «${describeFilter(spec as FilterSpec)}»`, evaluate(records, resolver, definition, unitKeys, { stage: "universo", index })),
          );
          (definition.numerator ?? []).forEach((spec, index) =>
            add(`Sin el criterio de numerador «${describeFilter(spec as FilterSpec)}»`, evaluate(records, resolver, definition, unitKeys, { stage: "numerador", index })),
          );
          if (unitKeys?.length) {
            add("Contando registros en vez de unidades únicas", evaluate(records, resolver, definition, unitKeys, { stage: "unidad" }));
          }
          if (definition.excludeStatuses?.length) {
            add("Sin excluir por estado de validación", evaluate(records, resolver, { ...definition, excludeStatuses: undefined }, unitKeys));
          }
          for (const status of ["not_approved", "pending"] as const) {
            if (!definition.excludeStatuses?.includes(status)) {
              add(`Excluyendo además el estado ${status}`, evaluate(records, resolver, { ...definition, excludeStatuses: [...(definition.excludeStatuses ?? []), status] }, unitKeys));
            }
          }
          // Combinaciones de pasos cuyo conteo de excluidos suma exactamente la diferencia.
          const stepsWithLoss = base.waterfall.filter((step) => step.excluidos > 0);
          if (diff < 0) {
            const gap = -diff;
            for (const step of stepsWithLoss) {
              if (step.excluidos === gap) {
                explanation.push(`El paso «${step.criterio}» excluyó exactamente ${gap} registros: es la diferencia.`);
              }
            }
          }
          if (explanation.length === 0) {
            explanation.push(
              `Observado ${observed} vs esperado ${input.expected.value} (diferencia ${diff > 0 ? "+" : ""}${diff}). Ningún criterio, deduplicación ni estado reproduce la cifra esperada: revisa la hoja «Excluidos» y confirma la definición del tablero.`,
            );
          }
        }

        const report = sheetsToBuffer([
          [
            "Resumen",
            [
              { Concepto: "Indicador", Valor: input.name ?? "(sin nombre)" },
              { Concepto: "Numerador", Valor: base.numerator },
              { Concepto: "Denominador", Valor: base.denominator ?? "n/d" },
              { Concepto: "Porcentaje", Valor: pct === null ? "n/d" : Number(pct.toFixed(2)) },
              { Concepto: "Unidad de análisis", Valor: unitKeys?.join(" + ") ?? "registro" },
              ...(input.expected ? [{ Concepto: "Esperado", Valor: input.expected.value }] : []),
              ...explanation.map((line) => ({ Concepto: "Conciliación", Valor: line })),
            ],
          ],
          ["Cascada", base.waterfall.map((step) => ({ ...step }))],
          ["Escenarios", scenarios.map((scenario) => ({ ...scenario, denominador: scenario.denominador ?? "n/d" })), ["escenario", "numerador", "denominador"]],
          ["Incluidos", base.included.map((_id) => ({ _id })), ["_id"]],
          ["Excluidos", base.excluded, ["_id", "etapa", "criterio", "duplicadoDe"]],
          ["Definicion", [{ Definicion: JSON.stringify(definition) }]],
        ]);
        const reportPath = await writeReport(services, `indicador-${safeName ?? Date.now()}.xlsx`, report, input.outputPath);

        const warnings = base.unresolved.length ? [`Campos de la definición que no existen en los datos: ${base.unresolved.join(", ")}.`] : [];
        return {
          success: true,
          data: { numerator: base.numerator, denominator: base.denominator, percentage: pct, waterfall: base.waterfall, scenarios, explanation, reportPath },
          warnings,
          message: [
            `Indicador${input.name ? ` «${input.name}»` : ""}: ${base.numerator}${base.denominator !== null ? ` / ${base.denominator}${pct !== null ? ` = ${pct.toFixed(1)}%` : ""}` : ""} (unidad: ${unitKeys?.join(" + ") ?? "registro"}).`,
            "Cascada:",
            ...base.waterfall.map((step) => `  ${step.etapa.padEnd(10)} ${step.criterio} → ${step.despues}${step.excluidos ? ` (−${step.excluidos})` : ""}`),
            ...(explanation.length ? ["", "Conciliación:", ...explanation.map((line) => `  ${line}`)] : []),
            `Evidencia (incluidos/excluidos con ID): ${reportPath}`,
          ].join("\n"),
        };
      }),
  };
}
