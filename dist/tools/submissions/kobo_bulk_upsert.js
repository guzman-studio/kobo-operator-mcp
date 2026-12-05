import { z } from "zod";
import { toolFileInputSchema } from "../helpers.js";
import { safeToolCall, toolDescription } from "../helpers.js";
import { ensureMatchByPresent, loadBulkAnalysis } from "./bulkHelpers.js";
const inputSchema = z.object({
    projectUid: z.string().optional(),
    file: toolFileInputSchema,
    matchBy: z.array(z.string().min(1)).min(1),
    confirmationToken: z.string().optional(),
});
export function createKoboBulkUpsertTool(services) {
    return {
        name: "kobo_bulk_upsert",
        description: toolDescription("Hace upsert masivo usando campos de coincidencia explícitos: crea registros nuevos, actualiza coincidencias únicas y reporta filas ambiguas.", "Run bulk upserts with explicit match fields: create new submissions, update unique matches, and report ambiguous rows."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const { projectUid, analysis } = await loadBulkAnalysis(services, context.sessionId, input);
            ensureMatchByPresent(analysis, input.matchBy);
            if (analysis.totalRows === 0) {
                throw new Error("El archivo no contiene filas de datos para hacer upsert.");
            }
            if (analysis.errors.length > 0) {
                return {
                    success: false,
                    data: analysis,
                    message: services.core.responseFormatter.formatBulkAnalysis(analysis, "validate"),
                };
            }
            const params = {
                projectUid,
                fileName: analysis.fileName,
                totalRows: analysis.totalRows,
                fileHash: analysis.fileHash,
                matchBy: input.matchBy,
            };
            if (!input.confirmationToken) {
                return services.core.confirmationGuard.requireConfirmation(context.sessionId, {
                    toolName: "kobo_bulk_upsert",
                    params,
                    summary: `Hacer upsert de ${analysis.totalRows} fila(s) desde ${analysis.fileName}`,
                    destructive: false,
                    affectedCount: analysis.totalRows,
                    message: `${services.core.responseFormatter.formatBulkAnalysis(analysis, "preview")}\n\nUsaré estos campos para encontrar coincidencias: ${input.matchBy.join(", ")}.\nSi una fila coincide con un solo registro, la actualizaré. Si no coincide, crearé un registro nuevo. Si hay varias coincidencias, la fila quedará reportada como ambigua.\n\n¿Confirmas el upsert masivo?`,
                });
            }
            services.core.confirmationGuard.assertConfirmed(context.sessionId, "kobo_bulk_upsert", params, input.confirmationToken);
            const result = await services.apis.submissions.bulkUpsert(projectUid, analysis.records, input.matchBy);
            return {
                success: result.failed === 0 && result.ambiguous === 0,
                data: result,
                message: [
                    `Se crearon ${result.created} registro(s).`,
                    `Se actualizaron ${result.updated} registro(s).`,
                    `Quedaron ${result.ambiguous} fila(s) ambiguas.`,
                    `Fallaron ${result.failed} fila(s).`,
                    ...(result.failures.length > 0
                        ? ["", ...result.failures.slice(0, 10).map((failure) => `- ${failure}`)]
                        : []),
                ].join("\n"),
                ...(analysis.unknownColumns.length > 0
                    ? {
                        warnings: [
                            `Se ignoraron estas columnas desconocidas: ${analysis.unknownColumns.join(", ")}`,
                        ],
                    }
                    : {}),
            };
        }),
    };
}
//# sourceMappingURL=kobo_bulk_upsert.js.map