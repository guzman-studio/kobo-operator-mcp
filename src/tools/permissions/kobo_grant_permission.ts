import { z } from "zod";

import type { ServerServices } from "../../services.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";

export function createKoboGrantPermissionTool(services: ServerServices) {
  const inputSchema = z.object({
    projectUid: z.string().optional(),
    username: z.string().min(1),
    permissions: z.array(
      z.enum([
        "view_asset",
        "change_asset",
        "view_submissions",
        "add_submissions",
        "change_submissions",
        "validate_submissions",
        "delete_submissions",
        "manage_asset",
      ]),
    ),
    rowLevelFilter: z
      .object({
        type: z.enum(["by_user", "by_condition"]),
        usernames: z.array(z.string()).optional(),
        field: z.string().optional(),
        value: z.string().optional(),
      })
      .optional(),
  });

  return {
    name: "kobo_grant_permission",
    description: toolDescription(
      "Otorga permisos Kobo, incluyendo filtros de acceso por fila cuando se necesita.",
      "Grant Kobo permissions, including row-level access filters when needed.",
    ),
    inputSchema,
    handler: async (input: z.infer<typeof inputSchema>, context) =>
      safeToolCall(services, async () => {
        const projectUid = await resolveProjectUid(
          services,
          context.sessionId,
          input.projectUid,
        );
        const assignments = await services.apis.permissions.grantPermission(
          projectUid,
          input.username,
          input.permissions,
          input.rowLevelFilter,
        );
        return {
          success: true,
          data: assignments,
          message: `Permisos otorgados correctamente a '${input.username}'.`,
        };
      }),
  };
}
