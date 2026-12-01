import { z } from "zod";

import type { ServerServices } from "../../services.js";
import { safeToolCall, toolDescription } from "../helpers.js";

export function createKoboCopyTeamTool(services: ServerServices) {
  const inputSchema = z.object({
    sourceProjectUid: z.string().min(1),
    targetProjectUid: z.string().min(1),
    confirmationToken: z.string().optional(),
  });

  return {
    name: "kobo_copy_team",
    description: toolDescription(
      "Copia el equipo y permisos de un proyecto Kobo hacia otro proyecto.",
      "Copy team members and permissions from one Kobo project to another.",
    ),
    inputSchema,
    handler: async (input: z.infer<typeof inputSchema>, context) =>
      safeToolCall(services, async () => {
        const params = {
          sourceProjectUid: input.sourceProjectUid,
          targetProjectUid: input.targetProjectUid,
        };

        if (!input.confirmationToken) {
          return services.core.confirmationGuard.requireConfirmation(context.sessionId, {
            toolName: "kobo_copy_team",
            params,
            summary: `Copiar permisos de ${input.sourceProjectUid} a ${input.targetProjectUid}`,
            destructive: true,
            message: `Estoy a punto de copiar el equipo del proyecto ${input.sourceProjectUid} al proyecto ${input.targetProjectUid}.\n\n¿Confirmas la copia?`,
          });
        }

        services.core.confirmationGuard.assertConfirmed(
          context.sessionId,
          "kobo_copy_team",
          params,
          input.confirmationToken,
        );

        const result = await services.apis.permissions.copyTeam(
          input.sourceProjectUid,
          input.targetProjectUid,
        );
        return {
          success: true,
          data: result,
          message: `Se copiaron ${result.copied} asignaciones de permisos al proyecto destino.`,
        };
      }),
  };
}
