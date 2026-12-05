import { z } from "zod";
import { readToolFileInput } from "../../utils/fileInputs.js";
import { formatValidationReport, safeToolCall, toolDescription, toolFileInputSchema, } from "../helpers.js";
export function createKoboValidateXlsformTool(services) {
    const inputSchema = z.object({
        file: toolFileInputSchema,
    });
    return {
        name: "kobo_validate_xlsform",
        description: toolDescription("Valida un XLSForm antes de subirlo a Kobo, aceptando archivo local o contenido inline.", "Validate an XLSForm before uploading it to Kobo, accepting local or inline file input."),
        inputSchema,
        handler: async (input) => safeToolCall(services, async () => {
            const file = await readToolFileInput(input.file);
            const structure = services.formBuilder.excelParser.parse(file.buffer);
            const build = services.formBuilder.nlFormBuilder.buildFromStructure(structure);
            return {
                success: build.validation.valid,
                data: build.validation,
                warnings: build.pendingOptions.length
                    ? [`Faltó definir opciones explícitas para: ${build.pendingOptions.join(", ")}`]
                    : undefined,
                message: formatValidationReport(build.validation),
            };
        }),
    };
}
//# sourceMappingURL=kobo_validate_xlsform.js.map