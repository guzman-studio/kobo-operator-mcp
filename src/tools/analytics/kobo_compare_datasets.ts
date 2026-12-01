import { readFile } from "node:fs/promises";

import { z } from "zod";

import type { ServerServices } from "../../services.js";
import type { KoboToolResult, ToolRuntimeContext } from "../../types.js";
import { detectIdentifier } from "../../utils/autoQuality.js";
import { normalizeText } from "../../utils/fieldNormalizer.js";
import { fetchAll, writeReport } from "../../utils/qualityActions.js";
import { similarity, text } from "../../utils/qualityEngine.js";
import { readTabularFile, sheetsToBuffer } from "../../utils/qualityWorkbook.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";

const sourceSchema = z
  .object({
    projectUid: z.string().optional().describe("Proyecto Kobo (omitir si es un archivo)"),
    filePath: z.string().optional().describe("Excel/CSV (omitir si es un proyecto Kobo)"),
    sheet: z.string().optional(),
    label: z.string().optional(),
  })
  .refine((value) => Boolean(value.projectUid || value.filePath), { message: "Indica projectUid o filePath." });

const inputSchema = z.object({
  a: sourceSchema.describe("Fuente A (p. ej. lista de seleccionados o formulario de inscripción)"),
  b: sourceSchema.describe("Fuente B (p. ej. formulario de evaluación o seguimiento)"),
  keyA: z.array(z.string()).optional().describe("Campos clave en A. Si se omiten se infieren por solapamiento real de valores"),
  keyB: z.array(z.string()).optional().describe("Campos clave en B (pueden llamarse distinto)"),
  confirm: z
    .array(z.object({ a: z.string(), b: z.string() }))
    .optional()
    .describe("Pares de campos (nombre, fecha...) para confirmar que una coincidencia es la misma entidad"),
  sameThreshold: z.number().min(0).max(1).default(0.88),
  outputPath: z.string().optional(),
});

type Input = z.infer<typeof inputSchema>;
type Row = Record<string, unknown>;
interface Loaded {
  label: string;
  columns: string[];
  rows: Row[];
  idOf: (row: Row, index: number) => string;
}

const norm = (value: unknown): string => normalizeText(text(value)).replace(/\s+/gu, "");

async function load(
  services: ServerServices,
  source: z.infer<typeof sourceSchema>,
  sessionId: string,
): Promise<Loaded> {
  if (source.filePath) {
    const { rows, columns } = readTabularFile(await readFile(source.filePath), source.sheet);
    return {
      label: source.label ?? source.filePath.split(/[\\/]/u).pop() ?? "archivo",
      columns,
      rows,
      idOf: (row, index) => text(row["_id"]) || `fila ${index + 2}`,
    };
  }
  const projectUid = await resolveProjectUid(services, sessionId, source.projectUid);
  const records = (await fetchAll(services, projectUid)) as Row[];
  const columns = [...new Set(records.flatMap((record) => Object.keys(record)))].filter(
    (key) => !(key.startsWith("_") && key !== "_id") && !key.startsWith("meta/"),
  );
  return { label: source.label ?? projectUid, columns, rows: records, idOf: (row) => text(row["_id"]) };
}

/** Elige el par de columnas A/B con mayor solapamiento de valores con forma de identificador. */
function inferKeys(a: Loaded, b: Loaded): { keyA: string; keyB: string; overlap: number } | undefined {
  const candidates = (data: Loaded) =>
    data.columns
      .map((column) => {
        const values = data.rows.map((row) => text(row[column])).filter(Boolean);
        return { column, set: new Set(values.map((v) => norm(v))), shape: detectIdentifier(values) };
      })
      .filter((item) => item.shape);
  let best: { keyA: string; keyB: string; overlap: number } | undefined;
  const bCandidates = candidates(b);
  for (const left of candidates(a)) {
    for (const right of bCandidates) {
      let common = 0;
      for (const value of left.set) {
        if (right.set.has(value)) common += 1;
      }
      const overlap = common / Math.min(left.set.size, right.set.size);
      if (overlap > (best?.overlap ?? 0.05)) {
        best = { keyA: left.column, keyB: right.column, overlap };
      }
    }
  }
  return best;
}

export function createKoboCompareDatasetsTool(services: ServerServices) {
  return {
    name: "kobo_compare_datasets",
    description: toolDescription(
      "Cruza dos fuentes cualesquiera (formularios Kobo o Excel/CSV) y separa: coinciden en ambas, solo en A, solo en B, coincidencias ambiguas (clave repetida), datos distintos pese a la misma clave y posibles coincidencias con clave mal digitada. La clave de cruce se infiere del solapamiento real de valores si no se indica, así que funciona aunque las columnas se llamen distinto. Úsalo para 'seleccionados sin encuesta', 'encuestados sin selección' o pendientes entre instrumentos. Solo lectura; genera un Excel con una pestaña por categoría.",
      "Cross two arbitrary sources (Kobo forms or Excel/CSV) into matched, only-A, only-B, ambiguous, same-key-different-data and probable-mistyped-key sets. The join key is inferred from actual value overlap when not given. Read-only; writes a multi-sheet Excel.",
    ),
    inputSchema,
    handler: async (input: Input, context: ToolRuntimeContext): Promise<KoboToolResult> =>
      safeToolCall(services, async () => {
        const a = await load(services, input.a, context.sessionId);
        const b = await load(services, input.b, context.sessionId);

        let keyA = input.keyA;
        let keyB = input.keyB;
        let inferred: { keyA: string; keyB: string; overlap: number } | undefined;
        if (!keyA?.length || !keyB?.length) {
          inferred = inferKeys(a, b);
          if (!inferred) {
            return {
              success: false,
              message: "No se encontró una columna común con valores coincidentes para cruzar. Indica keyA y keyB.",
            };
          }
          keyA = [inferred.keyA];
          keyB = [inferred.keyB];
        }
        const keyOf = (row: Row, keys: string[]) => keys.map((key) => norm(row[key])).join("|");
        const emptyKey = (key: string) => !key.replace(/\|/gu, "");

        const indexOf = (data: Loaded, keys: string[]) => {
          const map = new Map<string, number[]>();
          data.rows.forEach((row, index) => {
            const key = keyOf(row, keys);
            if (!emptyKey(key)) map.set(key, [...(map.get(key) ?? []), index]);
          });
          return map;
        };
        const indexA = indexOf(a, keyA!);
        const indexB = indexOf(b, keyB!);
        const show = (data: Loaded, row: Row, index: number, keys: string[]) => ({
          _id: data.idOf(row, index),
          ...Object.fromEntries(keys.map((key) => [key, text(row[key])])),
          ...Object.fromEntries((input.confirm ?? []).map((pair) => [(data === a ? pair.a : pair.b), text(row[data === a ? pair.a : pair.b])])),
        });

        const matched: Array<Record<string, unknown>> = [];
        const differing: Array<Record<string, unknown>> = [];
        const ambiguous: Array<Record<string, unknown>> = [];
        const onlyA: Array<Record<string, unknown>> = [];
        const onlyB: Array<Record<string, unknown>> = [];
        const usedB = new Set<number>();
        const emptyA: Array<Record<string, unknown>> = [];

        a.rows.forEach((row, index) => {
          const key = keyOf(row, keyA!);
          if (emptyKey(key)) {
            emptyA.push(show(a, row, index, keyA!));
            return;
          }
          const inA = indexA.get(key)!;
          const inB = indexB.get(key) ?? [];
          if (inB.length === 0) {
            onlyA.push(show(a, row, index, keyA!));
            return;
          }
          inB.forEach((bi) => usedB.add(bi));
          if (inA.length > 1 || inB.length > 1) {
            ambiguous.push({ clave: key, "filas en A": inA.map((i) => a.idOf(a.rows[i]!, i)).join(", "), "filas en B": inB.map((i) => b.idOf(b.rows[i]!, i)).join(", ") });
            return;
          }
          const bi = inB[0]!;
          const mismatches = (input.confirm ?? [])
            .map((pair) => ({ pair, score: similarity(text(row[pair.a]), text(b.rows[bi]![pair.b])) }))
            .filter((item) => text(row[item.pair.a]) && text(b.rows[bi]![item.pair.b]) && item.score < input.sameThreshold);
          const line = { clave: key, "_id A": a.idOf(row, index), "_id B": b.idOf(b.rows[bi]!, bi) };
          if (mismatches.length) {
            differing.push({ ...line, Diferencias: mismatches.map((m) => `${m.pair.a}: '${text(row[m.pair.a])}' vs '${text(b.rows[bi]![m.pair.b])}' (${(m.score * 100).toFixed(0)}%)`).join("; ") });
          } else {
            matched.push(line);
          }
        });
        b.rows.forEach((row, index) => {
          if (!usedB.has(index)) {
            const key = keyOf(row, keyB!);
            if (!emptyKey(key)) onlyB.push(show(b, row, index, keyB!));
          }
        });

        // Posibles coincidencias entre los "solo en": misma persona con clave mal digitada.
        const probable: Array<Record<string, unknown>> = [];
        let probableNote = "";
        if (input.confirm?.length) {
          const soloA = a.rows.map((row, index) => ({ row, index })).filter(({ row }) => !indexB.has(keyOf(row, keyA!)) && !emptyKey(keyOf(row, keyA!)));
          const soloB = b.rows.map((row, index) => ({ row, index })).filter(({ index }) => !usedB.has(index));
          if (soloA.length * soloB.length <= 400_000) {
            for (const left of soloA) {
              let best: { index: number; score: number; row: Row } | undefined;
              for (const right of soloB) {
                const scores = input.confirm.map((pair) => (text(left.row[pair.a]) && text(right.row[pair.b]) ? similarity(text(left.row[pair.a]), text(right.row[pair.b])) : 0));
                const score = scores.reduce((sum, value) => sum + value, 0) / scores.length;
                if (score >= input.sameThreshold && (!best || score > best.score)) best = { index: right.index, score, row: right.row };
              }
              if (best) {
                probable.push({ "_id A": a.idOf(left.row, left.index), "clave A": text(left.row[keyA![0]!]), "_id B": b.idOf(best.row, best.index), "clave B": text(best.row[keyB![0]!]), Similitud: Number((best.score * 100).toFixed(0)) });
              }
            }
          } else {
            probableNote = "Búsqueda de claves mal digitadas omitida: demasiadas combinaciones.";
          }
        }

        const report = sheetsToBuffer([
          [
            "Resumen",
            [
              { Concepto: "Fuente A", Valor: `${a.label} (${a.rows.length})` },
              { Concepto: "Fuente B", Valor: `${b.label} (${b.rows.length})` },
              { Concepto: "Clave A", Valor: keyA!.join(" + ") },
              { Concepto: "Clave B", Valor: keyB!.join(" + ") },
              ...(inferred ? [{ Concepto: "Clave inferida (solapamiento)", Valor: `${(inferred.overlap * 100).toFixed(0)}%` }] : []),
              { Concepto: "Coinciden en ambas", Valor: matched.length },
              { Concepto: "Misma clave, datos distintos", Valor: differing.length },
              { Concepto: "Ambiguas (clave repetida)", Valor: ambiguous.length },
              { Concepto: "Solo en A", Valor: onlyA.length },
              { Concepto: "Solo en B", Valor: onlyB.length },
              { Concepto: "Posibles (clave mal digitada)", Valor: probable.length },
              { Concepto: "A sin clave", Valor: emptyA.length },
            ],
          ],
          ["Ambos", matched, ["clave", "_id A", "_id B"]],
          ["Datos_distintos", differing, ["clave", "_id A", "_id B", "Diferencias"]],
          ["Ambiguos", ambiguous, ["clave", "filas en A", "filas en B"]],
          ["Solo_A", onlyA, ["_id"]],
          ["Solo_B", onlyB, ["_id"]],
          ["Posibles_coincidencias", probable, ["_id A", "_id B"]],
          ["A_sin_clave", emptyA, ["_id"]],
        ]);
        const reportPath = await writeReport(services, `cruce-${Date.now()}.xlsx`, report, input.outputPath);
        return {
          success: true,
          data: {
            keyA, keyB, inferred: inferred ?? null,
            counts: { matched: matched.length, differing: differing.length, ambiguous: ambiguous.length, onlyA: onlyA.length, onlyB: onlyB.length, probable: probable.length },
            reportPath,
          },
          warnings: probableNote ? [probableNote] : [],
          message: [
            `Cruce ${a.label} (${a.rows.length}) ↔ ${b.label} (${b.rows.length}) por ${keyA!.join("+")} ↔ ${keyB!.join("+")}${inferred ? ` (clave inferida, solapamiento ${(inferred.overlap * 100).toFixed(0)}%)` : ""}.`,
            `  Coinciden: ${matched.length} · Datos distintos: ${differing.length} · Ambiguos: ${ambiguous.length}`,
            `  Solo en A: ${onlyA.length} · Solo en B: ${onlyB.length} · Posibles con clave mal digitada: ${probable.length}`,
            `Excel: ${reportPath}`,
          ].join("\n"),
        };
      }),
  };
}
