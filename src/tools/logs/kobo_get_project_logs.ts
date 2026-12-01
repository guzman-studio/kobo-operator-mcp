import { z } from "zod";

import type { ServerServices } from "../../services.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";

export function createKoboGetProjectLogsTool(services: ServerServices) {
  const inputSchema = z.object({
    projectUid: z.string().optional(),
    filterAction: z.enum(["project", "form", "data", "permissions"]).optional(),
    limit: z.number().int().positive().max(200).default(20),
  });

  return {
    name: "kobo_get_project_logs",
    description: toolDescription(
      "Obtiene el historial de actividad de un proyecto Kobo para auditoría.",
      "Fetch the activity history for a Kobo project for audit purposes.",
    ),
    inputSchema,
    handler: async (input: z.infer<typeof inputSchema>, context) =>
      safeToolCall(services, async () => {
        const projectUid = await resolveProjectUid(
          services,
          context.sessionId,
          input.projectUid,
        );
        const logs = await services.apis.logs.getProjectLogs(projectUid, input.limit);
        const filtered = input.filterAction
          ? logs.filter(
              (entry) =>
                typeof input.filterAction === "string" &&
                String(entry.action).includes(input.filterAction),
            )
          : logs;
        return {
          success: true,
          data: filtered,
          message: services.core.responseFormatter.formatLogs(filtered),
        };
      }),
  };
}
