import { z } from "zod";
import { formatValidationReport, resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
import { assertValidFormSource, diffSchemas, formSourceSchema, loadCandidateFormSpec, } from "./formSpecHelpers.js";
const inputSchema = formSourceSchema.extend({
    projectUid: z.string().optional(),
    deployAfterReplace: z.boolean().default(true),
    confirmationToken: z.string().optional(),
});
export function createKoboReplaceFormTool(services) {
    return {
        name: "kobo_replace_form",
        description: toolDescription("Reemplaza el formulario actual del proyecto con una nueva versión desde archivo o descripción, mostrando diff y pidiendo confirmación.", "Replace the current project form with a new version from file or description, showing a diff and requiring confirmation."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            assertValidFormSource(input);
            const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
            const current = await services.apis.forms.getProjectSchema(projectUid);
            const candidate = await loadCandidateFormSpec(services, input);
            if (!candidate.validation.valid) {
                return {
                    success: false,
                    data: candidate.validation,
                    message: formatValidationReport(candidate.validation),
                };
            }
            const diff = diffSchemas(current, candidate.schema);
            const params = {
                projectUid,
                sourceLabel: candidate.sourceLabel,
                diff,
                deployAfterReplace: input.deployAfterReplace,
            };
            if (!input.confirmationToken) {
                return services.core.confirmationGuard.requireConfirmation(context.sessionId, {
                    toolName: "kobo_replace_form",
                    params,
                    summary: `Reemplazar el formulario del proyecto ${projectUid}`,
                    destructive: true,
                    message: `${services.core.responseFormatter.formatFormDiff(diff)}\n\nVoy a reemplazar el formulario actual usando '${candidate.sourceLabel}'. ¿Confirmas el reemplazo?`,
                });
            }
            services.core.confirmationGuard.assertConfirmed(context.sessionId, "kobo_replace_form", params, input.confirmationToken);
            const uploaded = await services.apis.forms.uploadXlsForm(projectUid, `${candidate.form.settings.form_id}.xlsx`, candidate.xlsxBuffer);
            if (input.deployAfterReplace) {
                await services.apis.forms.redeployForm(projectUid);
            }
            return {
                success: true,
                data: {
                    project: uploaded,
                    diff,
                },
                message: `Formulario reemplazado correctamente.\n\n${services.core.responseFormatter.formatFormDiff(diff)}`,
            };
        }),
    };
}
//# sourceMappingURL=kobo_replace_form.js.map