import { z } from "zod";
import { safeToolCall, toolDescription } from "../helpers.js";
export function createKoboArchiveProjectTool(services) {
    const inputSchema = z.object({
        projectUid: z.string().min(1),
        action: z.enum(["archive", "unarchive"]),
        confirmationToken: z.string().optional(),
    });
    return {
        name: "kobo_archive_project",
        description: toolDescription("Archiva o desarchiva un proyecto Kobo. Archivar siempre requiere confirmación.", "Archive or unarchive a Kobo project. Archiving always requires confirmation."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const project = await services.apis.projects.getProject(input.projectUid);
            const params = {
                projectUid: input.projectUid,
                action: input.action,
            };
            if (input.action === "archive" && !input.confirmationToken) {
                return services.core.confirmationGuard.requireConfirmation(context.sessionId, {
                    toolName: "kobo_archive_project",
                    params,
                    summary: `Archivar el proyecto '${project.name}'`,
                    destructive: true,
                    message: `Estoy a punto de archivar el proyecto '${project.name}'. Al archivarlo dejará de aceptar nuevos envíos, pero conservará sus datos.\n\n¿Confirmas el archivado?`,
                });
            }
            if (input.action === "archive") {
                services.core.confirmationGuard.assertConfirmed(context.sessionId, "kobo_archive_project", params, input.confirmationToken);
            }
            const patched = await services.apis.projects.patchProject(input.projectUid, {
                settings: {
                    ...(project.settings ?? {}),
                    status: input.action === "archive" ? "archived" : "deployed",
                },
            });
            return {
                success: true,
                data: patched,
                message: input.action === "archive"
                    ? `Proyecto '${project.name}' archivado correctamente.`
                    : `Proyecto '${project.name}' reactivado correctamente.`,
            };
        }),
    };
}
//# sourceMappingURL=kobo_archive_project.js.map