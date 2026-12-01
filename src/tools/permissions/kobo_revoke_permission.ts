import { z } from "zod";

import type { ServerServices } from "../../services.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";

export function createKoboRevokePermissionTool(services: ServerServices) {
  const inputSchema = z.object({
    projectUid: z.string().optional(),
    username: z.string().min(1),
    permissions: z.array(z.string()).optional(),
    skipConfirmation: z.boolean().default(false),
    confirmationToken: z.string().optional(),
  });

  return {
    name: "kobo_revoke_permission",
    description: toolDescription(
      "Revoca uno o varios permisos de un usuario en un proyecto Kobo.",
      "Revoke one or more permissions from a user in a Kobo project.",
    ),
    inputSchema,
    handler: async (input: z.infer<typeof inputSchema>, context) =>
      safeToolCall(services, async () => {
        const projectUid = await resolveProjectUid(
          services,
          context.sessionId,
          input.projectUid,
        );
        const params = {
          projectUid,
          username: input.username,
          permissions: input.permissions ?? [],
        };

        if (!input.skipConfirmation && !input.confirmationToken) {
          return services.core.confirmationGuard.requireConfirmation(context.sessionId, {
            toolName: "kobo_revoke_permission",
            params,
            summary: `Revocar permisos a '${input.username}'`,
            destructive: true,
            message: `Estoy a punto de revocar permisos de '${input.username}' en el proyecto ${projectUid}.\n\n¿Confirmas la revocación?`,
          });
        }

        if (!input.skipConfirmation) {
          services.core.confirmationGuard.assertConfirmed(
            context.sessionId,
            "kobo_revoke_permission",
            params,
            input.confirmationToken,
          );
        }

        const result = await services.apis.permissions.revokePermission(
          projectUid,
          input.username,
          input.permissions,
        );
        return {
          success: true,
          data: result,
          message: `Se revocaron ${result.removed} permiso(s) de '${input.username}'.`,
        };
      }),
  };
}
