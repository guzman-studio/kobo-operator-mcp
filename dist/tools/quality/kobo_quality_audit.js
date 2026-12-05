import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { fetchAll, loadSchema, newPlanId, savePlan, writeReport } from "../../utils/qualityActions.js";
import { analyzeWithAuto } from "../../utils/autoQuality.js";
import { buildQualityWorkbook } from "../../utils/qualityWorkbook.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
import { buildPlan, planShape } from "./qualitySchemas.js";
const inputSchema = z.object({
    projectUid: z.string().optional(),
    ...planShape,
    outputPath: z
        .string()
        .optional()
        .describe("Ruta .xlsx donde guardar el reporte (por defecto en el directorio de estado local)"),
});
export function createKoboQualityAuditTool(services) {
    return {
        name: "kobo_quality_audit",
        description: toolDescription("Auditoría automática de calidad de datos: sin necesidad de reglas, infiere del formulario y de los datos reales qué es atípico (valores extremos MAD/IQR, centinelas, negativos, fechas imposibles o futuras, GPS inválido, capturas demasiado rápidas o solapadas), qué campos son identificadores (documento, código, folio...) y dónde hay duplicados reales frente a claves mal digitadas, opciones inválidas y espacios/formatos corregibles. Clasifica cada registro con las etiquetas nativas de Kobo: Aprobado (sin errores, o corregido con seguridad), En espera (dudoso/atípico) o No aprobado (duplicado confirmado). Nunca elimina. Opcionalmente acepta reglas extra, campos de confirmación y tablas maestras en Excel. NO modifica Kobo: genera un Excel con pestaña por categoría y por estado y un planId para ejecutar con kobo_quality_apply.", "Automatic data quality audit with zero required rules: infers outliers, sentinels, impossible dates, bad GPS, speeding/overlaps, identifier fields and true duplicates vs mistyped keys from the form and the data itself. Labels each record with native Kobo states (Approved / On hold / Not approved). Never deletes. Optional extra rules and master tables. Read-only: writes a multi-sheet Excel report and returns a planId for kobo_quality_apply."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
            const plan = await buildPlan(input);
            const records = await fetchAll(services, projectUid);
            const analysis = analyzeWithAuto(records, plan, await loadSchema(services, projectUid));
            const planId = newPlanId();
            await savePlan(services, {
                planId,
                projectUid,
                createdAt: new Date().toISOString(),
                plan,
                displayFields: input.displayFields ?? [],
            });
            // Monitoreo: hallazgos por regla y cambios frente a la corrida anterior del mismo proyecto.
            const ruleCounts = new Map();
            for (const result of analysis.results) {
                for (const issue of result.issues) {
                    ruleCounts.set(issue.rule, (ruleCounts.get(issue.rule) ?? 0) + 1);
                }
            }
            const stateFile = join(services.config.KOBO_LOCAL_STATE_DIR, "quality-monitor", `${projectUid}.json`);
            let previous;
            try {
                previous = JSON.parse(await readFile(stateFile, "utf8"));
            }
            catch {
                previous = undefined;
            }
            const buckets = {};
            for (const result of analysis.results) {
                buckets[result.id] = result.excluded ? "excluido" : result.bucket;
            }
            const delta = previous
                ? {
                    nuevos: Object.keys(buckets).filter((id) => !(id in previous.buckets)).length,
                    nuevosConProblemas: Object.keys(buckets).filter((id) => !(id in previous.buckets) && !["aprobar", "excluido"].includes(buckets[id])).length,
                    resueltos: Object.keys(buckets).filter((id) => previous.buckets[id] && previous.buckets[id] !== "aprobar" && buckets[id] === "aprobar").length,
                    empeoraron: Object.keys(buckets).filter((id) => previous.buckets[id] === "aprobar" && !["aprobar", "excluido"].includes(buckets[id])).length,
                }
                : undefined;
            await mkdir(join(stateFile, ".."), { recursive: true });
            await writeFile(stateFile, JSON.stringify({ at: new Date().toISOString(), buckets }), "utf8");
            const workbook = buildQualityWorkbook(analysis, records, {
                projectLabel: projectUid,
                displayFields: input.displayFields,
                extraSheets: [
                    [
                        "Hallazgos_por_regla",
                        [...ruleCounts.entries()]
                            .sort((a, b) => b[1] - a[1])
                            .map(([Concepto, Valor]) => ({ Concepto, Valor })),
                    ],
                    ...(delta && previous
                        ? [
                            [
                                "Cambios_vs_anterior",
                                [
                                    { Concepto: `Corrida anterior`, Valor: previous.at },
                                    { Concepto: "Registros nuevos", Valor: delta.nuevos },
                                    { Concepto: "Nuevos con problemas", Valor: delta.nuevosConProblemas },
                                    { Concepto: "Problemas resueltos", Valor: delta.resueltos },
                                    { Concepto: "Antes limpios, ahora con problemas", Valor: delta.empeoraron },
                                ],
                            ],
                        ]
                        : []),
                ],
            });
            const reportPath = await writeReport(services, `auditoria-${planId}.xlsx`, workbook, input.outputPath);
            const c = analysis.counts;
            const warnings = [];
            warnings.push(...(analysis.auto?.notes ?? []));
            if (analysis.unresolvedFields.length > 0) {
                warnings.push(`Estos campos no existen en los datos y sus reglas no se evaluaron: ${analysis.unresolvedFields.join(", ")}.`);
            }
            return {
                success: true,
                data: { planId, reportPath, counts: c, unresolvedFields: analysis.unresolvedFields, delta, inferredIdentifiers: analysis.auto?.identifiers ?? [] },
                warnings,
                message: [
                    `Auditoría de ${c.total} registros (${c.excluded} fuera del análisis por estado).`,
                    `  ✅ Aprobar tal cual:        ${c.aprobar}`,
                    `  🛠️ Corregir y aprobar:      ${c.corregir}`,
                    `  🟡 Revisión manual (espera): ${c.revision_manual}`,
                    `  🔴 No aprobar:              ${c.no_aprobar}`,
                    `  🔁 Duplicados (No aprobado): ${c.duplicado}`,
                    ``,
                    delta
                        ? `Desde la corrida anterior: ${delta.nuevos} nuevos (${delta.nuevosConProblemas} con problemas), ${delta.resueltos} resueltos, ${delta.empeoraron} empeoraron.`
                        : "Primera corrida de monitoreo para este proyecto.",
                    `Hallazgos más frecuentes: ${[...ruleCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([rule, n]) => `${rule} (${n})`).join(", ") || "ninguno"}`,
                    analysis.auto?.identifiers.length
                        ? `Identificadores inferidos por la forma de los datos: ${analysis.auto.identifiers
                            .map((id) => `${id.field} (${id.length} caracteres${id.template ? `, formato ${id.template}` : ""})`)
                            .join(", ")}. Si alguno no lo es, repite con ignoreFields.`
                        : "",
                    `Reporte Excel: ${reportPath}`,
                    `Para ejecutar: kobo_quality_apply con planId=${planId}.`,
                ]
                    .filter(Boolean)
                    .join("\n"),
                nextStep: `kobo_quality_apply { planId: "${planId}" }`,
            };
        }),
    };
}
//# sourceMappingURL=kobo_quality_audit.js.map