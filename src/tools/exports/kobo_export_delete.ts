import { z } from "zod";

import type { ServerServices } from "../../services.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";

export function createKoboExportDeleteTool(services: ServerServices) {
  const inputSchema = z.object({
    projectUid: z.string().optional(),
    exportId: z.union([z.string().min(1), z.number().int().positive()]),
    confirmationToken: z.string().optional(),
  });

  return {
    name: "kobo_export_delete",
    description: toolDescription(
      "Elimina una exportación o configuración guardada. Requiere confirmación.",
      "Delete an export job or saved export setting. Confirmation required.",
    ),
    inputSchema,
    handler: async (input: z.infer<typeof inputSchema>, context) =>
      safeToolCall(services, async () => {
        const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
        const exportSetting = await services.apis.exports.getExport(projectUid, input.exportId);
        const params = {
          projectUid,
          exportId: String(input.exportId),
        };

        if (!input.confirmationToken) {
          return services.core.confirmationGuard.requireConfirmation(context.sessionId, {
            toolName: "kobo_export_delete",
            params,
            summary: `Eliminar exportación ${input.exportId}`,
            destructive: true,
            message: `${services.core.responseFormatter.formatExport(
              exportSetting,
            )}\n\nEsta exportación/configuración será eliminada. ¿Confirmas?`,
          });
        }

        services.core.confirmationGuard.assertConfirmed(
          context.sessionId,
          "kobo_export_delete",
          params,
          input.confirmationToken,
        );

        await services.apis.exports.deleteExport(projectUid, input.exportId);
        return {
          success: true,
          message: `La exportación/configuración ${input.exportId} fue eliminada correctamente.`,
        };
      }),
  };
}
