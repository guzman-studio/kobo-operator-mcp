import { z } from "zod";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
export function createKoboGetSyncUrlTool(services) {
    const inputSchema = z.object({
        projectUid: z.string().optional(),
        format: z.enum(["xls", "csv"]),
        name: z.string().optional(),
        includeMedia: z.boolean().default(false),
        includeAllVersions: z.boolean().default(false),
        useLabels: z.boolean().default(true),
        lang: z.string().optional(),
    });
    return {
        name: "kobo_get_sync_url",
        description: toolDescription("Obtiene o crea una URL de exportación síncrona para consumir datos Kobo desde otros sistemas.", "Get or create a synchronous export URL for Kobo data consumption by external systems."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
            const apiFormat = input.format;
            const fileExtension = input.format === "xls" ? "xlsx" : input.format;
            const result = await services.apis.exports.getOrCreateSyncExport(projectUid, apiFormat, input.name, {
                includeMedia: input.includeMedia,
                includeAllVersions: input.includeAllVersions,
                useLabels: input.useLabels,
                lang: input.lang,
            });
            return {
                success: true,
                data: result,
                artifacts: [
                    {
                        kind: "url",
                        name: input.name ?? `sync-export.${fileExtension}`,
                        mimeType: "text/plain",
                        url: result.url,
                    },
                ],
                message: `URL síncrona disponible:\n${result.url}`,
            };
        }),
    };
}
//# sourceMappingURL=kobo_get_sync_url.js.map