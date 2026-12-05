import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { z } from "zod";
import { evaluateRules } from "../../utils/qualityRules.js";
import { sheetsToBuffer } from "../../utils/qualityWorkbook.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
const condition = z.object({
    field: z.string().min(1),
    equals: z.string().optional(),
    notEquals: z.string().optional(),
    in: z.array(z.string()).optional(),
    notEmpty: z.boolean().optional(),
});
const base = { id: z.string().optional(), message: z.string().optional(), when: z.union([condition, z.array(condition)]).optional() };
export const ruleSchema = z.discriminatedUnion("type", [
    z.object({ ...base, type: z.literal("required"), field: z.string().min(1) }),
    z.object({
        ...base,
        type: z.literal("pattern"),
        field: z.string().min(1),
        pattern: z.string().min(1),
        mode: z.enum(["must_match", "must_not_match"]).optional(),
    }),
    z.object({
        ...base,
        type: z.literal("placeholder"),
        field: z.string().min(1),
        values: z.array(z.string()).optional(),
        repeatedDigits: z.boolean().optional(),
        minLength: z.number().int().positive().optional(),
    }),
    z.object({
        ...base,
        type: z.literal("date"),
        field: z.string().min(1),
        min: z.string().optional(),
        max: z.string().optional(),
        invalidAs: z.array(z.string()).optional(),
    }),
    z.object({ ...base, type: z.literal("duplicate"), fields: z.array(z.string().min(1)).min(1) }),
    z.object({
        ...base,
        type: z.literal("count"),
        parts: z.array(z.string().min(1)).min(1),
        total: z.string().optional(),
        repeat: z.string().optional(),
    }),
]);
/**
 * Revisa la calidad de los datos de CUALQUIER proyecto con reglas descritas en datos (campo vacío,
 * patrón, valor de relleno, fechas imposibles, claves repetidas, conteos que no cuadran), incluso dentro
 * de grupos repetibles con `[*]`. No modifica nada.
 */
export function createKoboCheckRulesTool(services) {
    const inputSchema = z.object({
        projectUid: z.string().optional(),
        rules: z.array(ruleSchema).min(1).max(200),
        /** Campo que se muestra como etiqueta de cada envío en el informe. */
        labelField: z.string().optional(),
        validationStatus: z.enum(["approved", "rejected", "pending", "not_approved", "all"]).default("all"),
        filters: z.record(z.string(), z.unknown()).optional(),
        /** Cuántos hallazgos devolver en la respuesta (el informe completo va al archivo). */
        sampleSize: z.number().int().min(0).max(100).default(15),
        /** Guarda todos los hallazgos en un Excel (.xlsx) o CSV (.csv). */
        outputPath: z.string().optional(),
    });
    return {
        name: "kobo_check_rules",
        description: toolDescription("Revisa la calidad de los datos con reglas que describes (vacíos, patrones, valores de relleno, fechas imposibles, duplicados, conteos que no cuadran), también dentro de grupos repetibles con [*]. No modifica nada; puede guardar el informe completo en Excel o CSV.", "Check data quality with rules you describe (empty values, patterns, placeholders, impossible dates, duplicates, inconsistent counts), also inside repeat groups using [*]. Changes nothing; can save the full report as Excel or CSV."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
            const records = (await services.apis.submissions.listAllSubmissions(projectUid, {
                validationStatus: input.validationStatus,
                ...(input.filters ? { filters: input.filters } : {}),
            }));
            const result = evaluateRules(records, input.rules, { labelField: input.labelField });
            const summaryRows = Object.entries(result.summary).map(([regla, item]) => ({
                Regla: regla,
                Tipo: item.type,
                Hallazgos: item.findings,
                "Envíos afectados": item.submissions,
            }));
            const findingRows = result.findings.map((finding) => ({
                Regla: finding.ruleId,
                "_id envío": finding.submissionId,
                Etiqueta: finding.label ?? "",
                Campo: finding.path,
                Valor: finding.value,
                Mensaje: finding.message,
            }));
            let file;
            if (input.outputPath) {
                file = resolve(process.cwd(), input.outputPath);
                await mkdir(dirname(file), { recursive: true });
                if (file.toLowerCase().endsWith(".csv")) {
                    const header = ["Regla", "_id envío", "Etiqueta", "Campo", "Valor", "Mensaje"];
                    const csv = [header, ...findingRows.map((row) => header.map((key) => String(row[key] ?? "")))]
                        .map((line) => line.map((cell) => `"${cell.replace(/"/gu, '""')}"`).join(","))
                        .join("\n");
                    await writeFile(file, `﻿${csv}`, "utf8");
                }
                else {
                    await writeFile(file, sheetsToBuffer([
                        ["Resumen", summaryRows, ["Regla", "Tipo", "Hallazgos", "Envíos afectados"]],
                        ["Hallazgos", findingRows, ["Regla", "_id envío", "Etiqueta", "Campo", "Valor", "Mensaje"]],
                    ]));
                }
            }
            const lines = summaryRows.map((row) => `- ${row.Regla}: ${row.Hallazgos} hallazgo(s) en ${row["Envíos afectados"]} envío(s)`);
            return {
                success: true,
                data: {
                    evaluados: result.evaluated,
                    hallazgos: result.findings.length,
                    resumen: result.summary,
                    muestra: result.findings.slice(0, input.sampleSize),
                    archivo: file ?? null,
                },
                message: `Revisé ${result.evaluated} envío(s) con ${input.rules.length} regla(s): ${result.findings.length} hallazgo(s).\n${lines.join("\n")}` +
                    (file ? `\nInforme completo: ${file}` : "") +
                    (result.findings.length > input.sampleSize && !file ? "\nUsa outputPath para guardar todos los hallazgos." : ""),
            };
        }),
    };
}
//# sourceMappingURL=kobo_check_rules.js.map