import { z } from "zod";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
export function createKoboExportDataTool(services) {
    const inputSchema = z.object({
        projectUid: z.string().optional(),
        format: z.enum(["xls", "csv", "geojson", "spss_labels", "stata_labels"]),
        includeMedia: z.boolean().default(false),
        fields: z.array(z.string()).optional(),
        validationStatus: z.enum(["approved", "not_approved", "all"]).default("all"),
        lang: z.string().optional(),
    });
    return {
        name: "kobo_export_data",
        description: toolDescription("Genera una exportación de datos Kobo y devuelve la URL de descarga cuando queda lista.", "Create a Kobo data export job and return the download URL once ready."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
            const apiFormat = input.format === "xls" ? "xlsx" : input.format;
            const job = await services.apis.exports.createExport(projectUid, input);
            const completed = await services.apis.exports.waitForExport(projectUid, job.uid ?? job.id ?? "");
            const downloadUrl = completed.download_url ??
                completed.url ??
                services.apis.client.resolveUrl(`/api/v2/assets/${projectUid}/export-settings/${completed.uid ?? completed.id}/data/?format=${apiFormat}`);
            return {
                success: completed.status !== "error",
                data: completed,
                artifacts: [
                    {
                        kind: "url",
                        name: `${completed.name}.${apiFormat}`,
                        mimeType: "text/plain",
                        url: downloadUrl,
                    },
                ],
                message: `${services.core.responseFormatter.formatExport(completed)}\n- URL: ${downloadUrl}`,
            };
        }),
    };
}
//# sourceMappingURL=kobo_export_data.js.map