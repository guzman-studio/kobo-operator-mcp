import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { z } from "zod";
import { prepareSubmissionQuery, resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
import { submissionDateRangeSchema, submissionValidationStatusSchema } from "../submissions/submissionQuerySchemas.js";
export function createKoboExportDataTool(services) {
    const inputSchema = z.object({
        projectUid: z.string().optional(),
        format: z.enum(["xls", "csv", "geojson", "spss_labels", "stata_labels"]),
        includeMedia: z.boolean().default(false),
        includeAllVersions: z.boolean().default(false),
        /** true = encabezados con etiquetas; false = nombres técnicos de las preguntas (lang "_xml"). */
        useLabels: z.boolean().default(true),
        hierarchyInLabels: z.boolean().optional(),
        /** Nativos de Kobo: both | summary | details. "labels" y "names" se aceptan como alias de summary. */
        multipleSelect: z.enum(["both", "summary", "details", "labels", "names"]).default("both"),
        name: z.string().optional(),
        query: z.string().optional(),
        filters: z.record(z.string(), z.unknown()).optional(),
        dateRange: submissionDateRangeSchema.optional(),
        fields: z.array(z.string()).optional(),
        validationStatus: submissionValidationStatusSchema.default("all"),
        lang: z.string().optional(),
        groupSep: z.string().default("/"),
        /** Si se indica, descarga el archivo ya listo a esta ruta local (la URL de Kobo exige el token). */
        localPath: z.string().optional(),
    });
    return {
        name: "kobo_export_data",
        description: toolDescription("Genera una exportación de datos Kobo y devuelve la URL de descarga cuando queda lista.", "Create a Kobo data export job and return the download URL once ready."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
            const apiFormat = input.format;
            const fileExtension = input.format === "xls" ? "xlsx" : input.format;
            const { localPath, ...exportInput } = input;
            const { filters } = await prepareSubmissionQuery(services, projectUid, {
                filters: exportInput.filters,
            });
            const job = await services.apis.exports.createExport(projectUid, {
                ...exportInput,
                ...(filters ? { filters } : {}),
                format: apiFormat,
            });
            const completed = await services.apis.exports.waitForExport(projectUid, job.uid ?? job.id ?? "");
            const downloadUrl = completed.download_url ??
                completed.result ??
                completed.url;
            let savedTo;
            let downloadError;
            if (localPath && downloadUrl && completed.status !== "error") {
                try {
                    const target = resolve(process.cwd(), localPath);
                    await mkdir(dirname(target), { recursive: true });
                    await writeFile(target, await services.apis.exports.downloadExportFile(downloadUrl));
                    savedTo = target;
                }
                catch (error) {
                    downloadError = error instanceof Error ? error.message : String(error);
                }
            }
            return {
                success: completed.status !== "error" && !downloadError,
                data: completed,
                ...(downloadUrl
                    ? {
                        artifacts: [
                            {
                                kind: "url",
                                name: `${completed.name ?? input.name ?? `export-${projectUid}`}.${fileExtension}`,
                                mimeType: "text/plain",
                                url: downloadUrl,
                            },
                        ],
                    }
                    : {}),
                message: `${services.core.responseFormatter.formatExport(completed)}${downloadUrl ? `\n- URL: ${downloadUrl}` : ""}${savedTo ? `
- Archivo guardado en: ${savedTo}` : ""}${downloadError ? `
- No se pudo descargar a ${localPath}: ${downloadError}` : ""}${input.query || input.filters || input.dateRange || input.validationStatus !== "all"
                    ? "\n- Alcance: exportación filtrada"
                    : ""}`,
            };
        }),
    };
}
//# sourceMappingURL=kobo_export_data.js.map