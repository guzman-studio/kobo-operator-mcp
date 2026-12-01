import { z } from "zod";

import type { ServerServices } from "../../services.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";

export function createKoboExportGetTool(services: ServerServices) {
  const inputSchema = z.object({
    projectUid: z.string().optional(),
    exportId: z.union([z.string().min(1), z.number().int().positive()]),
  });

  return {
    name: "kobo_export_get",
    description: toolDescription(
      "Obtiene el detalle de una exportación o configuración guardada por su ID.",
      "Get the detail of an export job or saved export setting by ID.",
    ),
    inputSchema,
    handler: async (input: z.infer<typeof inputSchema>, context) =>
      safeToolCall(services, async () => {
        const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
        const exportSetting = await services.apis.exports.getExport(projectUid, input.exportId);
        return {
          success: true,
          data: exportSetting,
          message: services.core.responseFormatter.formatExport(exportSetting),
        };
      }),
  };
}
