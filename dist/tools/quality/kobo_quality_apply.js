import { z } from "zod";
import { DEFAULT_ACTIONS, executeQualityPlan, fetchAll, loadPlan, loadSchema, writeReport, } from "../../utils/qualityActions.js";
import { analyzeWithAuto } from "../../utils/autoQuality.js";
import { buildQualityWorkbook } from "../../utils/qualityWorkbook.js";
import { safeToolCall, toolDescription } from "../helpers.js";
const inputSchema = z.object({
    planId: z.string().describe("planId devuelto por kobo_quality_audit"),
    actions: z
        .array(z.enum(["fix", "approve", "hold", "not_approve"]))
        .optional()
        .describe("Qué ejecutar. Por defecto todas: fix, approve, hold, not_approve. Este MCP nunca elimina registros."),
    allowDowngrade: z
        .boolean()
        .default(false)
        .describe("Permite cambiar un registro ya Aprobado a otro estado si el análisis lo exige"),
    confirmationToken: z.string().optional(),
    outputPath: z.string().optional(),
});
export function createKoboQualityApplyTool(services) {
    return {
        name: "kobo_quality_apply",
        description: toolDescription("Ejecuta en masa (cientos o miles de registros) el plan de kobo_quality_audit: 1) aplica las correcciones seguras, 2) vuelve a leer y re-analiza los datos ya editados, 3) aprueba solo lo que quedó 100% limpio, deja En espera lo dudoso y marca No aprobado lo bloqueante, 4) opcionalmente elimina duplicados confirmados. Guarda snapshots para deshacer y genera un Excel final con el resultado. Requiere confirmación en dos pasos.", "Executes a kobo_quality_audit plan at scale: applies safe fixes, re-reads and re-analyses edited data, then approves only what is clean, holds doubtful records, rejects blocking ones. Never deletes. Snapshots for undo; final Excel report. Two-step confirmation."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const stored = await loadPlan(services, input.planId);
            const actions = input.actions ?? DEFAULT_ACTIONS;
            const params = {
                planId: input.planId,
                actions: [...actions].sort(),
                allowDowngrade: input.allowDowngrade,
            };
            if (!input.confirmationToken) {
                const records = await fetchAll(services, stored.projectUid);
                const analysis = analyzeWithAuto(records, stored.plan, await loadSchema(services, stored.projectUid));
                const c = analysis.counts;
                return services.core.confirmationGuard.requireConfirmation(context.sessionId, {
                    toolName: "kobo_quality_apply",
                    params,
                    summary: `Ejecutar plan de calidad ${input.planId} (${actions.join(", ")})`,
                    destructive: false,
                    affectedCount: c.total - c.excluded,
                    message: [
                        `Se ejecutará sobre ${c.total - c.excluded} registros (${c.excluded} fuera del análisis):`,
                        actions.includes("fix") ? `  🛠️ Editar ${c.corregir} registros con correcciones seguras` : "",
                        actions.includes("approve") ? `  ✅ Aprobar hasta ${c.aprobar + c.corregir} (tras re-verificar)` : "",
                        actions.includes("hold") ? `  🟡 Dejar En espera ${c.revision_manual}` : "",
                        actions.includes("not_approve") ? `  🔴 No aprobado ${c.no_aprobar + c.duplicado}` : "",
                        input.allowDowngrade ? "  ⚠️ Se permite degradar registros ya Aprobados." : "",
                        `Confirma con el token para continuar.`,
                    ]
                        .filter(Boolean)
                        .join("\n"),
                });
            }
            services.core.confirmationGuard.assertConfirmed(context.sessionId, "kobo_quality_apply", params, input.confirmationToken);
            const outcome = await executeQualityPlan(services, stored.projectUid, stored.plan, {
                actions,
                allowDowngrade: input.allowDowngrade,
                toolName: "kobo_quality_apply",
                summary: `Plan de calidad ${input.planId}`,
            });
            const workbook = buildQualityWorkbook(outcome.analysisAfter, outcome.recordsAfter, {
                projectLabel: stored.projectUid,
                displayFields: stored.displayFields,
                executionLog: outcome.log,
            });
            const reportPath = await writeReport(services, `resultado-${input.planId}.xlsx`, workbook, input.outputPath);
            const s = outcome.stats;
            const failures = s.fixFailed + s.verifyFailed + s.statusFailed;
            return {
                success: failures === 0,
                data: { ...s, reportPath, undoBatchId: outcome.batchId },
                message: [
                    `Plan ${input.planId} ejecutado.`,
                    `  Editados: ${s.fixed}${s.fixFailed ? ` (fallaron ${s.fixFailed})` : ""}${s.verifyFailed ? ` · ${s.verifyFailed} no coinciden al releer` : ""}`,
                    `  Aprobados: ${s.approved} · En espera: ${s.held} · No aprobados: ${s.notApproved}${s.statusFailed ? ` (fallaron ${s.statusFailed})` : ""}`,
                    s.skippedProtected ? `  Omitidos por estar ya Aprobados: ${s.skippedProtected}` : "",
                    outcome.batchId ? `  Deshacer ediciones: kobo_bulk_edit con snapshotBatchId=${outcome.batchId}` : "",
                    `Reporte final: ${reportPath}`,
                ]
                    .filter(Boolean)
                    .join("\n"),
            };
        }),
    };
}
//# sourceMappingURL=kobo_quality_apply.js.map