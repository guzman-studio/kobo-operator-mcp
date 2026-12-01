import { z } from "zod";

import type { ServerServices } from "../../services.js";
import { safeToolCall, toolDescription } from "../helpers.js";

export function createKoboListProjectsTool(services: ServerServices) {
  const inputSchema = z.object({
    status: z.enum(["active", "archived", "all"]).default("active"),
    search: z.string().optional(),
    limit: z.number().int().positive().max(200).default(50),
  });

  return {
    name: "kobo_list_projects",
    description: toolDescription(
      "Lista proyectos Kobo con estado, envíos y fechas; útil para descubrir o seleccionar el proyecto con el que vas a trabajar.",
      "List Kobo projects with status, submission count, and dates; useful for discovery and selection.",
    ),
    inputSchema,
    handler: async (input: z.infer<typeof inputSchema>, context) =>
      safeToolCall(services, async () => {
        const projects = await services.apis.projects.listProjects(input);
        return {
          success: true,
          data: projects,
          message: services.core.responseFormatter.formatProjects(projects),
          nextStep:
            projects.length > 0
              ? "Puedes indicar el UID del proyecto o usar kobo_resolve_project para fijar uno activo."
              : undefined,
        };
      }),
  };
}
