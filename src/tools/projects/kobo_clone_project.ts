import { z } from "zod";

import type { ServerServices } from "../../services.js";
import { safeToolCall, toolDescription } from "../helpers.js";

export function createKoboCloneProjectTool(services: ServerServices) {
  const inputSchema = z.object({
    sourceProjectUid: z.string().min(1),
    newName: z.string().min(1),
    cloneData: z.boolean().default(false),
  });

  return {
    name: "kobo_clone_project",
    description: toolDescription(
      "Clona un proyecto Kobo existente para crear una variante del formulario y su configuración.",
      "Clone an existing Kobo project to create a form/configuration variant.",
    ),
    inputSchema,
    handler: async (input: z.infer<typeof inputSchema>, context) =>
      safeToolCall(services, async () => {
        const cloned = await services.apis.projects.cloneProject(
          input.sourceProjectUid,
          input.newName,
        );
        services.core.contextManager.setActiveProject(context.sessionId, cloned.uid);
        return {
          success: true,
          data: cloned,
          message: `Proyecto clonado correctamente como '${cloned.name}'.`,
          warnings: input.cloneData
            ? [
                "La API base de clonación se implementó como clonado de estructura; si necesitas copiar datos, se requerirá una exportación/importación adicional.",
              ]
            : undefined,
        };
      }),
  };
}
