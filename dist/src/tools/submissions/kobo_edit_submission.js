import { z } from "zod";
import { isCriticalField } from "../../utils/safetyChecks.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
function buildEditSummary(submissionId, changes) {
    const diff = Object.entries(changes)
        .map(([field, value]) => `- ${field}: ${String(value)}`)
        .join("\n");
    return `Estoy a punto de actualizar el registro ${submissionId} con estos cambios:\n${diff}\n\n¿Confirmas la edición?`;
}
export function createKoboEditSubmissionTool(services) {
    const inputSchema = z.object({
        projectUid: z.string().optional(),
        submissionId: z.union([z.string().min(1), z.number().int().positive()]),
        changes: z.record(z.unknown()).default({}),
        skipConfirmation: z.boolean().default(false),
        confirmationToken: z.string().optional(),
    });
    return {
        name: "kobo_edit_submission",
        description: toolDescription("Edita uno o más campos de un registro Kobo; si faltan cambios concretos, inicia una edición guiada.", "Edit one or more Kobo submission fields; if changes are missing, start a guided edit session."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
            const submissionId = String(input.submissionId);
            const submission = await services.apis.submissions.getSubmission(projectUid, submissionId);
            const changeKeys = Object.keys(input.changes);
            if (changeKeys.length === 0) {
                return services.core.guidedEditWizard.start(context.sessionId, projectUid, submissionId, submission);
            }
            const requiresConfirmation = !input.skipConfirmation &&
                (changeKeys.length > 3 || changeKeys.some((field) => isCriticalField(field)));
            const params = {
                projectUid,
                submissionId,
                changes: input.changes,
            };
            if (requiresConfirmation && !input.confirmationToken) {
                return services.core.confirmationGuard.requireConfirmation(context.sessionId, {
                    toolName: "kobo_edit_submission",
                    params,
                    summary: `Editar el registro ${submissionId}`,
                    destructive: true,
                    message: buildEditSummary(submissionId, input.changes),
                });
            }
            if (requiresConfirmation) {
                services.core.confirmationGuard.assertConfirmed(context.sessionId, "kobo_edit_submission", params, input.confirmationToken);
            }
            const updated = await services.apis.submissions.editSubmission(projectUid, submissionId, input.changes);
            return {
                success: true,
                data: updated,
                message: services.core.responseFormatter.formatSubmission(updated),
            };
        }),
    };
}
//# sourceMappingURL=kobo_edit_submission.js.map