import { z } from "zod";

import type { ServerServices } from "../../services.js";
import { safeToolCall, toolDescription } from "../helpers.js";

export function createKoboCreateProjectTool(services: ServerServices) {
  const inputSchema = z.object({
    name: z.string().min(1),
    description: z.string().optional(),
    sector: z.string().optional(),
    country: z.string().optional(),
    tags: z.array(z.string()).optional(),
  });

  return {
    name: "kobo_create_project",
    description: toolDescription(
      "Crea un proyecto Kobo vacío y lo deja como proyecto activo de la conversación.",
      "Create an empty Kobo project and mark it as the active project for the conversation.",
    ),
    inputSchema,
    handler: async (input: z.infer<typeof inputSchema>, context) =>
      safeToolCall(services, async () => {
        const project = await services.apis.projects.createProject(input);
        services.core.contextManager.setActiveProject(context.sessionId, project.uid);
        return {
          success: true,
          data: project,
          message: `Proyecto '${project.name}' creado correctamente.`,
          nextStep:
            "Si quieres, ahora puedes crear o cargar el formulario con kobo_create_form_nl o kobo_create_form_file.",
        };
      }),
  };
}
