import { z } from "zod";
import { validationStatusInput } from "../../utils/validationLabels.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
export function createKoboSetValidationStatusTool(services) {
    const inputSchema = z
        .object({
        projectUid: z.string().optional(),
        submissionId: z.union([z.string().min(1), z.number().int().positive()]).optional(),
        submissionIds: z
            .array(z.union([z.string().min(1), z.number().int().positive()]))
            .optional()
            .describe("Varios registros a la vez (cientos o miles): se envían en lotes masivos"),
        status: validationStatusInput.describe("Etiqueta de Kobo: Aprobado / En espera / No aprobado (o approved / pending / not_approved)"),
    })
        .refine((value) => value.submissionId !== undefined || (value.submissionIds?.length ?? 0) > 0, {
        message: "Indica submissionId o submissionIds.",
    });
    return {
        name: "kobo_set_validation_status",
        description: toolDescription("Cambia el estado de validación de uno o miles de registros usando las etiquetas nativas de Kobo: Aprobado, En espera, No aprobado. Nunca elimina.", "Set the validation status of one or thousands of submissions using Kobo's native labels (Approved, On hold, Not approved)."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
            const ids = [
                ...new Set([
                    ...(input.submissionId !== undefined ? [String(input.submissionId)] : []),
                    ...(input.submissionIds ?? []).map(String),
                ]),
            ];
            if (ids.length === 1) {
                const submission = await services.apis.submissions.setValidationStatus(projectUid, ids[0], input.status);
                return {
                    success: true,
                    data: submission,
                    message: `Estado de validación actualizado a '${input.status}' para el registro ${ids[0]}.`,
                };
            }
            const outcome = await services.apis.submissions.bulkSetValidationStatus(projectUid, ids, input.status);
            return {
                success: outcome.failed.length === 0,
                data: { updated: outcome.succeeded.length, failed: outcome.failed },
                message: `Estado '${input.status}' aplicado a ${outcome.succeeded.length} de ${ids.length} registros${outcome.failed.length ? `; fallaron ${outcome.failed.length}` : ""}.`,
            };
        }),
    };
}
//# sourceMappingURL=kobo_set_validation_status.js.map