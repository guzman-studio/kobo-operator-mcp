import { safeToolCall, toolDescription } from "../helpers.js";
import { bulkFileInputSchema, loadBulkAnalysis } from "./bulkHelpers.js";
export function createKoboBulkMapColumnsTool(services) {
    return {
        name: "kobo_bulk_map_columns",
        description: toolDescription("Explica cómo se mapearía cada columna de un archivo al schema del formulario Kobo y señala las que no tienen destino claro.", "Explain how each file column maps to the Kobo form schema and flag columns with no clear destination."),
        inputSchema: bulkFileInputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const { analysis } = await loadBulkAnalysis(services, context.sessionId, input);
            return {
                success: true,
                data: analysis.columnMappings,
                message: services.core.responseFormatter.formatColumnMappings(analysis.columnMappings),
                ...(analysis.unknownColumns.length > 0
                    ? {
                        warnings: [
                            `Estas columnas siguen sin mapearse: ${analysis.unknownColumns.join(", ")}`,
                        ],
                    }
                    : {}),
                nextStep: "Si el mapeo se ve bien, puedes continuar con kobo_bulk_validate, kobo_bulk_create o kobo_bulk_upsert.",
            };
        }),
    };
}
//# sourceMappingURL=kobo_bulk_map_columns.js.map