import { extname } from "node:path";
import { z } from "zod";
import { readToolFileInput, toInlineArtifact } from "../../utils/fileInputs.js";
import { formatValidationReport, safeToolCall, toolDescription, toolFileInputSchema, } from "../helpers.js";
function inferTitle(fileName) {
    return fileName.replace(/\.[^.]+$/u, "");
}
export function createKoboCreateFormFileTool(services) {
    const inputSchema = z.object({
        file: toolFileInputSchema,
        fileType: z.enum(["xlsx", "xls", "docx"]).optional(),
        projectUid: z.string().optional(),
        deployAfterCreate: z.boolean().default(true),
    });
    return {
        name: "kobo_create_form_file",
        description: toolDescription("Convierte un archivo Excel o Word en XLSForm válido, lo valida y lo sube a Kobo.", "Convert an Excel or Word file into a valid XLSForm, validate it, and upload it to Kobo."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const file = await readToolFileInput(input.file);
            const fileType = input.fileType ?? extname(file.fileName).replace(".", "").toLowerCase();
            const structure = fileType === "docx"
                ? await services.formBuilder.wordParser.parse(file.buffer)
                : services.formBuilder.excelParser.parse(file.buffer);
            if (!structure.title) {
                structure.title = inferTitle(file.fileName);
            }
            const build = services.formBuilder.nlFormBuilder.buildFromStructure(structure);
            if (!build.validation.valid) {
                return {
                    success: false,
                    data: build.validation,
                    message: formatValidationReport(build.validation),
                };
            }
            const projectUid = input.projectUid ??
                (await services.apis.projects.createProject({
                    name: inferTitle(file.fileName),
                    description: `Proyecto generado desde archivo ${file.fileName}.`,
                })).uid;
            const xlsxBuffer = services.formBuilder.xlsformSerializer.toXlsx(build.form);
            const project = await services.apis.forms.uploadXlsForm(projectUid, `${build.form.settings.form_id}.xlsx`, xlsxBuffer);
            services.core.contextManager.setActiveProject(context.sessionId, project.uid);
            if (input.deployAfterCreate) {
                await services.apis.forms.deployForm(project.uid);
            }
            return {
                success: true,
                data: {
                    project,
                    summary: build.summary,
                },
                artifacts: [
                    toInlineArtifact(`${build.form.settings.form_id}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", xlsxBuffer),
                ],
                warnings: build.pendingOptions.length
                    ? [`Faltó definir opciones explícitas para: ${build.pendingOptions.join(", ")}`]
                    : undefined,
                message: `Archivo '${file.fileName}' convertido y cargado correctamente en el proyecto '${project.name}'.`,
            };
        }),
    };
}
//# sourceMappingURL=kobo_create_form_file.js.map