import { readFile } from "node:fs/promises";
import { z } from "zod";
import { readTabularFile } from "../../utils/qualityWorkbook.js";
const normalizer = z.enum([
    "trim",
    "collapse_spaces",
    "digits_only",
    "remove_separators",
    "uppercase",
    "lowercase",
    "strip_accents",
    "title_case",
]);
const onFail = z.enum(["hold", "not_approved"]).optional();
export const ruleSchema = z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("required"), field: z.string(), onFail, note: z.string().optional() }),
    z.object({
        kind: z.literal("format"),
        field: z.string(),
        normalize: z.array(normalizer).optional(),
        pattern: z.string().optional(),
        length: z.object({ min: z.number().optional(), max: z.number().optional() }).optional(),
        onFail,
        note: z.string().optional(),
    }),
    z.object({
        kind: z.literal("allowed"),
        field: z.string(),
        values: z.array(z.string()).min(1),
        aliases: z.record(z.string(), z.string()).optional(),
        onFail,
    }),
    z.object({
        kind: z.literal("range"),
        field: z.string(),
        min: z.union([z.number(), z.string()]).optional(),
        max: z.union([z.number(), z.string()]).optional(),
        onFail,
    }),
    z.object({ kind: z.literal("date_order"), before: z.string(), after: z.string(), onFail }),
    z.object({
        kind: z.literal("regex_replace"),
        field: z.string(),
        pattern: z.string(),
        replacement: z.string(),
        flags: z.string().optional(),
    }),
    z.object({
        kind: z.literal("set_value"),
        field: z.string(),
        value: z.union([z.string(), z.number(), z.boolean()]),
        when: z
            .object({ field: z.string(), equals: z.string().optional(), isEmpty: z.boolean().optional() })
            .optional(),
    }),
]);
export const referenceInputSchema = z.object({
    name: z.string().optional().describe("Nombre legible de la tabla maestra"),
    filePath: z.string().describe("Excel/CSV con la tabla maestra (p. ej. lista oficial de seleccionados)"),
    sheet: z.string().optional(),
    keyColumn: z.string().describe("Columna de la maestra que identifica a la persona/hogar"),
    recordKeyField: z.string().describe("Campo del formulario que debe coincidir con keyColumn"),
    compare: z
        .array(z.object({
        recordField: z.string(),
        referenceColumn: z.string(),
        mode: z.enum(["name", "exact"]).optional(),
        fixFromReference: z.boolean().optional(),
    }))
        .min(1),
    requireKeyInReference: z.boolean().optional(),
});
export const planShape = {
    rules: z
        .array(ruleSchema)
        .optional()
        .describe("Reglas que el usuario pide verificar/corregir. Nada se asume: solo se evalúa lo declarado."),
    identity: z
        .object({
        keyFields: z.array(z.string()).min(1).describe("Identificador único (p. ej. DNI)"),
        confirmFields: z
            .array(z.string())
            .optional()
            .describe("Campos que deben coincidir para ser la misma persona (nombre, fecha de nacimiento, código...)"),
        keep: z.enum(["most_complete", "earliest", "latest"]).optional(),
        sameThreshold: z.number().min(0).max(1).optional(),
        flagSameConfirmDifferentKey: z.boolean().optional(),
    })
        .optional(),
    references: z.array(referenceInputSchema).optional(),
    minFixConfidence: z.enum(["alta", "media", "baja"]).optional(),
    excludeStatuses: z
        .array(z.enum(["approved", "pending", "not_approved", "unset"]))
        .optional()
        .describe("Estados actuales que salen del análisis (se listan en su propia hoja)"),
    sameThreshold: z.number().min(0).max(1).optional(),
    probableThreshold: z.number().min(0).max(1).optional(),
    ignoreFields: z
        .array(z.string())
        .optional()
        .describe("Campos que el análisis automático debe ignorar (p. ej. un dato legítimamente repetido)"),
    auto: z.boolean().optional().describe("Desactivar el análisis automático (por defecto activo)"),
    displayFields: z.array(z.string()).optional().describe("Campos que se muestran como columnas en cada hoja"),
};
const planObject = z.object(planShape);
export async function buildPlan(input) {
    const references = [];
    for (const reference of input.references ?? []) {
        const { rows } = readTabularFile(await readFile(reference.filePath), reference.sheet);
        references.push({
            rows,
            name: reference.name,
            keyColumn: reference.keyColumn,
            recordKeyField: reference.recordKeyField,
            compare: reference.compare,
            requireKeyInReference: reference.requireKeyInReference,
        });
    }
    return {
        rules: input.rules,
        identity: input.identity,
        references,
        minFixConfidence: input.minFixConfidence,
        excludeStatuses: input.excludeStatuses,
        sameThreshold: input.sameThreshold,
        probableThreshold: input.probableThreshold,
        ignoreFields: input.ignoreFields,
        auto: input.auto,
    };
}
//# sourceMappingURL=qualitySchemas.js.map