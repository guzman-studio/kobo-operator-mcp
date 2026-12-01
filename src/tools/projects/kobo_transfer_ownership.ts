import { z } from "zod";

import type { ServerServices } from "../../services.js";
import { safeToolCall, toolDescription } from "../helpers.js";

export function createKoboTransferOwnershipTool(services: ServerServices) {
  const inputSchema = z.object({
    projectUid: z.string().min(1),
    newOwnerUsername: z.string().min(1),
    confirmationToken: z.string().optional(),
  });

  return {
    name: "kobo_transfer_ownership",
    description: toolDescription(
      "Transfiere la propiedad de un proyecto Kobo a otro usuario. Siempre requiere confirmación.",
      "Transfer Kobo project ownership to another user. Always requires confirmation.",
    ),
    inputSchema,
    handler: async (input: z.infer<typeof inputSchema>, context) =>
      safeToolCall(services, async () => {
        const project = await services.apis.projects.getProject(input.projectUid);
        const params = {
          projectUid: input.projectUid,
          newOwnerUsername: input.newOwnerUsername,
        };

        if (!input.confirmationToken) {
          return services.core.confirmationGuard.requireConfirmation(context.sessionId, {
            toolName: "kobo_transfer_ownership",
            params,
            summary: `Transferir la propiedad del proyecto '${project.name}' a '${input.newOwnerUsername}'`,
            destructive: true,
            message: `Estoy a punto de transferir la propiedad del proyecto '${project.name}' al usuario '${input.newOwnerUsername}'. Esta acción es irreversible.\n\n¿Confirmas la transferencia?`,
          });
        }

        services.core.confirmationGuard.assertConfirmed(
          context.sessionId,
          "kobo_transfer_ownership",
          params,
          input.confirmationToken,
        );

        await services.apis.projects.transferOwnership(
          input.projectUid,
          input.newOwnerUsername,
        );

        return {
          success: true,
          message: `La propiedad del proyecto '${project.name}' se transfirió a '${input.newOwnerUsername}'.`,
        };
      }),
  };
}
