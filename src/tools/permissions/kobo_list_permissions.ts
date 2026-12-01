import { z } from "zod";

import type { ServerServices } from "../../services.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";

export function createKoboListPermissionsTool(services: ServerServices) {
  const inputSchema = z.object({
    projectUid: z.string().optional(),
  });

  return {
    name: "kobo_list_permissions",
    description: toolDescription(
      "Lista usuarios y permisos asignados en un proyecto Kobo.",
      "List users and permission assignments in a Kobo project.",
    ),
    inputSchema,
    handler: async (input: z.infer<typeof inputSchema>, context) =>
      safeToolCall(services, async () => {
        const projectUid = await resolveProjectUid(
          services,
          context.sessionId,
          input.projectUid,
        );
        const [permissions, effective] = await Promise.all([
          services.apis.permissions.listPermissions(projectUid),
          services.apis.permissions.getEffectivePermissions(projectUid),
        ]);
        return {
          success: true,
          data: {
            assignments: permissions,
            effective,
          },
          message: `${services.core.responseFormatter.formatPermissions(
            permissions,
          )}\n\n${services.core.responseFormatter.formatEffectivePermissions(effective)}`,
        };
      }),
  };
}
