import { z } from "zod";

import type { ServerServices } from "../../services.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";

export function createKoboExportListTool(services: ServerServices) {
  const inputSchema = z.object({
    projectUid: z.string().optional(),
  });

  return {
    name: "kobo_export_list",
    description: toolDescription(
      "Lista exportaciones/configuraciones guardadas de un proyecto Kobo para reutilizarlas o depurarlas.",
      "List saved exports/export settings of a Kobo project so they can be reused or cleaned up.",
    ),
    inputSchema,
    handler: async (input: z.infer<typeof inputSchema>, context) =>
      safeToolCall(services, async () => {
        const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
        const exports = await services.apis.exports.listExports(projectUid);
        return {
          success: true,
          data: exports,
          message: services.core.responseFormatter.formatExportList(exports),
        };
      }),
  };
}
