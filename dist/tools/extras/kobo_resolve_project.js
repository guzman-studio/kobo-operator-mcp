import { z } from "zod";
import { safeToolCall, toolDescription } from "../helpers.js";
export function createKoboResolveProjectTool(services) {
    const inputSchema = z.object({
        query: z.string().min(1),
        status: z.enum(["active", "archived", "all"]).default("all"),
    });
    return {
        name: "kobo_resolve_project",
        description: toolDescription("Resuelve un proyecto Kobo por nombre o texto aproximado y lo deja activo para la conversación.", "Resolve a Kobo project by name or fuzzy text and mark it active for the conversation."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const projects = await services.apis.projects.listProjects({
                status: input.status,
                limit: 100,
            });
            const resolved = services.core.disambiguationEngine.resolve({
                query: input.query,
                candidates: projects,
                fuseKeys: ["name", "settings.description", "uid"],
                previewKeys: ["name", "uid", "status"],
            });
            if (!resolved.resolved && resolved.candidates?.length === 1) {
                const project = projects.find((item) => item.uid === resolved.candidates?.[0]?.id);
                if (project) {
                    services.core.contextManager.setActiveProject(context.sessionId, project.uid);
                    return {
                        success: true,
                        data: project,
                        message: `Proyecto activo resuelto: '${project.name}' (${project.uid}).`,
                    };
                }
            }
            if (resolved.resolved && resolved.uniqueMatch) {
                const project = resolved.uniqueMatch;
                services.core.contextManager.setActiveProject(context.sessionId, project.uid);
                return {
                    success: true,
                    data: project,
                    message: `Proyecto activo resuelto: '${project.name}' (${project.uid}).`,
                };
            }
            if (resolved.candidates) {
                services.core.contextManager.setLastSearchResults(context.sessionId, resolved.candidates);
                return {
                    success: true,
                    candidates: resolved.candidates,
                    data: projects,
                    message: `${resolved.message}\n\n${services.core.responseFormatter.formatCandidates(resolved.candidates)}`,
                };
            }
            return {
                success: false,
                message: resolved.message,
            };
        }),
    };
}
//# sourceMappingURL=kobo_resolve_project.js.map