import { z } from "zod";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
export function createKoboUpdateProjectTool(services) {
    const inputSchema = z.object({
        projectUid: z.string().optional(),
        name: z.string().min(1).optional(),
        description: z.string().optional(),
        sector: z.string().optional(),
        country: z.string().optional(),
        tags: z.array(z.string().min(1)).optional(),
    });
    return {
        name: "kobo_update_project",
        description: toolDescription("Actualiza nombre, descripción, sector, país y etiquetas de un proyecto Kobo.", "Update the name, description, sector, country, and tags of a Kobo project."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
            if (input.name === undefined &&
                input.description === undefined &&
                input.sector === undefined &&
                input.country === undefined &&
                input.tags === undefined) {
                throw new Error("Debes indicar al menos un campo para actualizar el proyecto.");
            }
            const updated = await services.apis.projects.updateProject(projectUid, {
                name: input.name,
                description: input.description,
                sector: input.sector,
                country: input.country,
                tags: input.tags,
            });
            return {
                success: true,
                data: updated,
                message: `Proyecto actualizado correctamente.\n\n${services.core.responseFormatter.formatProject(updated)}`,
            };
        }),
    };
}
//# sourceMappingURL=kobo_update_project.js.map