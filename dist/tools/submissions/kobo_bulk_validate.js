import { safeToolCall, toolDescription } from "../helpers.js";
import { bulkFileInputSchema, loadBulkAnalysis } from "./bulkHelpers.js";
export function createKoboBulkValidateTool(services) {
    return {
        name: "kobo_bulk_validate",
        description: toolDescription("Valida un archivo de carga masiva contra el schema del formulario y marca errores antes de crear registros.", "Validate a bulk import file against the form schema and flag errors before creating submissions."),
        inputSchema: bulkFileInputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const { analysis } = await loadBulkAnalysis(services, context.sessionId, input);
            return {
                success: analysis.errors.length === 0,
                data: analysis,
                message: services.core.responseFormatter.formatBulkAnalysis(analysis, "validate"),
                ...(analysis.unknownColumns.length > 0
                    ? {
                        warnings: [
                            "Las columnas desconocidas no se enviarán a Kobo durante la creación masiva.",
                        ],
                    }
                    : {}),
            };
        }),
    };
}
//# sourceMappingURL=kobo_bulk_validate.js.map