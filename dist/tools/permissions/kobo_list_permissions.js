import { z } from "zod";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
export function createKoboListPermissionsTool(services) {
    const inputSchema = z.object({
        projectUid: z.string().optional(),
    });
    return {
        name: "kobo_list_permissions",
        description: toolDescription("Lista usuarios y permisos asignados en un proyecto Kobo.", "List users and permission assignments in a Kobo project."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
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
                message: `${services.core.responseFormatter.formatPermissions(permissions)}\n\n${services.core.responseFormatter.formatEffectivePermissions(effective)}`,
            };
        }),
    };
}
//# sourceMappingURL=kobo_list_permissions.js.map