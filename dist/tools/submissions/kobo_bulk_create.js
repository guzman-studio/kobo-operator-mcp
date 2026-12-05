import { z } from "zod";
import { toolFileInputSchema } from "../helpers.js";
import { safeToolCall, toolDescription } from "../helpers.js";
import { loadBulkAnalysis } from "./bulkHelpers.js";
const inputSchema = z.object({
    projectUid: z.string().optional(),
    file: toolFileInputSchema,
    confirmationToken: z.string().optional(),
});
export function createKoboBulkCreateTool(services) {
    return {
        name: "kobo_bulk_create",
        description: toolDescription("Crea registros masivamente desde CSV, XLSX o JSON, con preview/validación previa y confirmación obligatoria.", "Create submissions in bulk from CSV, XLSX, or JSON with prior preview/validation and mandatory confirmation."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const { projectUid, analysis } = await loadBulkAnalysis(services, context.sessionId, input);
            if (analysis.totalRows === 0) {
                throw new Error("El archivo no contiene filas de datos para crear registros.");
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
            };
            if (!input.confirmationToken) {
                return services.core.confirmationGuard.requireConfirmation(context.sessionId, {
                    toolName: "kobo_bulk_create",
                    params,
                    summary: `Crear ${analysis.totalRows} registro(s) desde ${analysis.fileName}`,
                    destructive: false,
                    affectedCount: analysis.totalRows,
                    message: `${services.core.responseFormatter.formatBulkAnalysis(analysis, "preview")}\n\nEstoy listo para crear ${analysis.totalRows} registro(s). ¿Confirmas la carga masiva?`,
                });
            }
            services.core.confirmationGuard.assertConfirmed(context.sessionId, "kobo_bulk_create", params, input.confirmationToken);
            const result = await services.apis.submissions.bulkCreate(projectUid, analysis.records);
            return {
                success: result.failed === 0,
                data: result,
                message: services.core.responseFormatter.formatBulkResult("crear", result.created, result.failed, result.failures),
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
//# sourceMappingURL=kobo_bulk_create.js.map