import { z } from "zod";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
export function createKoboGetProjectSchemaTool(services) {
    const inputSchema = z.object({
        projectUid: z.string().optional(),
    });
    return {
        name: "kobo_get_project_schema",
        description: toolDescription("Devuelve el esquema técnico del formulario Kobo: campos, grupos, repeats, choices y metadatos.", "Return the technical Kobo form schema: fields, groups, repeats, choices, and metadata."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
            const schema = await services.apis.forms.getProjectSchema(projectUid);
            return {
                success: true,
                data: schema,
                message: services.core.responseFormatter.formatSchema(schema),
            };
        }),
    };
}
//# sourceMappingURL=kobo_get_project_schema.js.map