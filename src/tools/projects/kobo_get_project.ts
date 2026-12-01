import { z } from "zod";

import type { ServerServices } from "../../services.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";

export function createKoboGetProjectTool(services: ServerServices) {
  const inputSchema = z.object({
    projectUid: z.string().optional(),
  });

  return {
    name: "kobo_get_project",
    description: toolDescription(
      "Obtiene el detalle operativo de un proyecto Kobo: estado, owner, envíos, despliegue y metadatos clave.",
      "Get the operational detail of a Kobo project: status, owner, submissions, deployment, and key metadata.",
    ),
    inputSchema,
    handler: async (input: z.infer<typeof inputSchema>, context) =>
      safeToolCall(services, async () => {
        const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
        const project = await services.apis.projects.getProject(projectUid);
        services.core.contextManager.setActiveProject(context.sessionId, projectUid);
        return {
          success: true,
          data: project,
          message: services.core.responseFormatter.formatProject(project),
        };
      }),
  };
}
