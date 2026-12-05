import { z } from "zod";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
export function createKoboGetEffectivePermissionsTool(services) {
    const inputSchema = z.object({
        projectUid: z.string().optional(),
    });
    return {
        name: "kobo_get_effective_permissions",
        description: toolDescription("Resume los permisos efectivos del usuario actual y el estado de acceso anónimo/público del proyecto.", "Summarize the current user's effective permissions and the project's anonymous/public access state."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
            const summary = await services.apis.permissions.getEffectivePermissions(projectUid);
            return {
                success: true,
                data: summary,
                message: services.core.responseFormatter.formatEffectivePermissions(summary),
            };
        }),
    };
}
//# sourceMappingURL=kobo_get_effective_permissions.js.map