import { safeToolCall, toolDescription } from "../helpers.js";
import { bulkFileInputSchema, loadBulkAnalysis } from "./bulkHelpers.js";
import type { ServerServices } from "../../services.js";

export function createKoboBulkPreviewFileTool(services: ServerServices) {
  return {
    name: "kobo_bulk_preview_file",
    description: toolDescription(
      "Lee un archivo de carga masiva y muestra cómo se mapearían sus columnas al formulario Kobo antes de crear registros.",
      "Read a bulk import file and preview how its columns would map into the Kobo form before creating records.",
    ),
    inputSchema: bulkFileInputSchema,
    handler: async (input: any, context) =>
      safeToolCall(services, async () => {
        const { analysis } = await loadBulkAnalysis(services, context.sessionId, input);
        return {
          success: true,
          data: analysis,
          message: services.core.responseFormatter.formatBulkAnalysis(analysis, "preview"),
        };
      }),
  };
}
