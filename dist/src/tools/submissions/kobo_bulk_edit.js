import { z } from "zod";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
export function createKoboBulkEditTool(services) {
    const inputSchema = z.object({
        projectUid: z.string().optional(),
        filter: z.record(z.unknown()),
        changes: z.record(z.unknown()),
        skipConfirmation: z.boolean().default(false),
        confirmationToken: z.string().optional(),
    });
    return {
        name: "kobo_bulk_edit",
        description: toolDescription("Aplica el mismo cambio a múltiples registros Kobo y confirma antes de una modificación masiva.", "Apply the same change to multiple Kobo submissions and confirm before mass updates."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
            const preview = await services.apis.submissions.listSubmissions(projectUid, {
                filters: input.filter,
                limit: 500,
            });
            const affectedCount = preview.results.length;
            const params = {
                projectUid,
                filter: input.filter,
                changes: input.changes,
            };
            if ((!input.skipConfirmation || affectedCount > 5) && !input.confirmationToken) {
                return services.core.confirmationGuard.requireConfirmation(context.sessionId, {
                    toolName: "kobo_bulk_edit",
                    params,
                    summary: `Actualizar ${affectedCount} registros`,
                    destructive: true,
                    affectedCount,
                    message: `Estoy a punto de actualizar ${affectedCount} registros con el mismo cambio masivo.\n\n¿Confirmas este cambio masivo?`,
                });
            }
            if (!input.skipConfirmation || affectedCount > 5) {
                services.core.confirmationGuard.assertConfirmed(context.sessionId, "kobo_bulk_edit", params, input.confirmationToken);
            }
            const result = await services.apis.submissions.bulkEdit(projectUid, input.filter, input.changes);
            return {
                success: result.failed === 0,
                data: result,
                message: services.core.responseFormatter.formatBulkResult("actualizar", result.updated, result.failed, result.failures),
            };
        }),
    };
}
//# sourceMappingURL=kobo_bulk_edit.js.map