import { z } from "zod";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
export function createKoboExportRepeatGroupsTool(services) {
    const inputSchema = z.object({
        projectUid: z.string().optional(),
        groupName: z.string().optional(),
    });
    return {
        name: "kobo_export_repeat_groups",
        description: toolDescription("Exporta grupos repetibles de Kobo como hojas separadas dentro de un Excel.", "Export Kobo repeat groups as separate sheets inside an Excel workbook."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
            const job = await services.apis.exports.createExport(projectUid, {
                format: "xlsx",
                includeGroups: true,
                name: input.groupName
                    ? `repeat-groups-${input.groupName}`
                    : "repeat-groups-export",
            });
            const completed = await services.apis.exports.waitForExport(projectUid, job.uid ?? job.id ?? "");
            const downloadUrl = completed.download_url ??
                services.apis.client.resolveUrl(`/api/v2/assets/${projectUid}/export-settings/${completed.uid ?? completed.id}/data/?format=xlsx`);
            return {
                success: completed.status !== "error",
                data: completed,
                artifacts: [
                    {
                        kind: "url",
                        name: "repeat-groups.xlsx",
                        mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                        url: downloadUrl,
                    },
                ],
                warnings: input.groupName
                    ? [
                        "La API v1 exporta todos los grupos repetibles; el parámetro groupName se conserva como nombre lógico del job.",
                    ]
                    : undefined,
                message: `Exportación de grupos repetibles lista.\n${downloadUrl}`,
            };
        }),
    };
}
//# sourceMappingURL=kobo_export_repeat_groups.js.map