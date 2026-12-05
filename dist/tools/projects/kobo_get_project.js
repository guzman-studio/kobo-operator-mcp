import { z } from "zod";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
export function createKoboGetProjectTool(services) {
    const inputSchema = z.object({
        projectUid: z.string().optional(),
    });
    return {
        name: "kobo_get_project",
        description: toolDescription("Obtiene el detalle operativo de un proyecto Kobo: estado, owner, envíos, despliegue y metadatos clave.", "Get the operational detail of a Kobo project: status, owner, submissions, deployment, and key metadata."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
            const project = await services.apis.projects.getProject(projectUid);
            services.core.contextManager.setActiveProject(context.sessionId, projectUid);
            return {
                success: true,
                data: project,
                message: services.core.responseFormatter.formatProject(project),
            };
        }),
    };
}
//# sourceMappingURL=kobo_get_project.js.map