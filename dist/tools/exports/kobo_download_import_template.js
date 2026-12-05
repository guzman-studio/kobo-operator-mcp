import { z } from "zod";
import { createTemplateCsv, createTemplateWorkbook } from "../../utils/bulkSubmissions.js";
import { inferMimeType, toInlineArtifact } from "../../utils/fileInputs.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
export function createKoboDownloadImportTemplateTool(services) {
    const inputSchema = z.object({
        projectUid: z.string().optional(),
        format: z.enum(["xlsx", "csv"]).default("xlsx"),
    });
    return {
        name: "kobo_download_import_template",
        description: toolDescription("Genera una plantilla de importación alineada al schema actual del formulario para cargas masivas o correcciones.", "Generate an import template aligned with the current form schema for bulk uploads or corrections."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
            const schema = await services.apis.forms.getProjectSchema(projectUid);
            const extension = input.format;
            const fileName = `${schema.projectName.replace(/[^\w-]+/gu, "_") || projectUid}_template.${extension}`;
            const buffer = input.format === "xlsx" ? createTemplateWorkbook(schema) : createTemplateCsv(schema);
            return {
                success: true,
                data: {
                    projectUid,
                    format: input.format,
                    fields: schema.fields.map((field) => field.name),
                },
                artifacts: [toInlineArtifact(fileName, inferMimeType(fileName), buffer)],
                message: `Plantilla '${fileName}' generada correctamente para ${schema.fields.length} campo(s).`,
            };
        }),
    };
}
//# sourceMappingURL=kobo_download_import_template.js.map