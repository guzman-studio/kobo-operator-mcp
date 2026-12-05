import { z } from "zod";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
export function createKoboGetDeploymentTool(services) {
    const inputSchema = z.object({
        projectUid: z.string().optional(),
    });
    return {
        name: "kobo_get_deployment",
        description: toolDescription("Consulta el estado de despliegue del formulario, su identificador y los links disponibles.", "Check form deployment status, identifier, and available live links."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
            const summary = await services.apis.forms.getDeploymentSummary(projectUid);
            return {
                success: true,
                data: summary,
                message: services.core.responseFormatter.formatDeployment(summary),
            };
        }),
    };
}
//# sourceMappingURL=kobo_get_deployment.js.map