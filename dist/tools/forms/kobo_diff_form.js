import { z } from "zod";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
import { assertValidFormSource, diffSchemas, formSourceSchema, loadCandidateFormSpec, } from "./formSpecHelpers.js";
const inputSchema = formSourceSchema.extend({
    projectUid: z.string().optional(),
});
export function createKoboDiffFormTool(services) {
    return {
        name: "kobo_diff_form",
        description: toolDescription("Compara el formulario actual del proyecto con una nueva versión desde archivo o descripción y resume el impacto antes de reemplazarlo.", "Compare the current project form with a new version from file or description and summarize impact before replacement."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            assertValidFormSource(input);
            const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
            const current = await services.apis.forms.getProjectSchema(projectUid);
            const candidate = await loadCandidateFormSpec(services, input);
            const diff = diffSchemas(current, candidate.schema);
            return {
                success: candidate.validation.valid,
                data: {
                    current,
                    candidate: candidate.schema,
                    diff,
                    validation: candidate.validation,
                },
                ...(candidate.validation.valid
                    ? {}
                    : {
                        warnings: [
                            "La nueva versión del formulario tiene errores o advertencias de validación. Revísala antes de reemplazar.",
                        ],
                    }),
                message: `${services.core.responseFormatter.formatFormDiff(diff)}${candidate.validation.valid ? "" : "\n\nLa validación del formulario candidato encontró problemas."}`,
            };
        }),
    };
}
//# sourceMappingURL=kobo_diff_form.js.map