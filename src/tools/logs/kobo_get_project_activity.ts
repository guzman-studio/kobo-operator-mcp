import { z } from "zod";

import type { ServerServices } from "../../services.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";

export function createKoboGetProjectActivityTool(services: ServerServices) {
  const inputSchema = z.object({
    projectUid: z.string().optional(),
    limit: z.number().int().positive().max(100).default(20),
    action: z.string().optional(),
    actor: z.string().optional(),
  });

  return {
    name: "kobo_get_project_activity",
    description: toolDescription(
      "Lista la actividad del proyecto con filtros opcionales por acción o actor para seguimiento MEAL.",
      "List project activity with optional action or actor filters for MEAL-style monitoring.",
    ),
    inputSchema,
    handler: async (input: z.infer<typeof inputSchema>, context) =>
      safeToolCall(services, async () => {
        const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
        const activity = await services.apis.logs.getProjectActivity(projectUid, input);
        return {
          success: true,
          data: activity,
          message: services.core.responseFormatter.formatLogs(activity),
        };
      }),
  };
}
