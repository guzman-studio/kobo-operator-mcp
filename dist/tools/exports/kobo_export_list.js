import { z } from "zod";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
export function createKoboExportListTool(services) {
    const inputSchema = z.object({
        projectUid: z.string().optional(),
    });
    return {
        name: "kobo_export_list",
        description: toolDescription("Lista exportaciones/configuraciones guardadas de un proyecto Kobo para reutilizarlas o depurarlas.", "List saved exports/export settings of a Kobo project so they can be reused or cleaned up."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
            const exports = await services.apis.exports.listExports(projectUid);
            return {
                success: true,
                data: exports,
                message: services.core.responseFormatter.formatExportList(exports),
            };
        }),
    };
}
//# sourceMappingURL=kobo_export_list.js.map