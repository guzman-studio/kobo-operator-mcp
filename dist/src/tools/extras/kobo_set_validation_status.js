import { z } from "zod";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
export function createKoboSetValidationStatusTool(services) {
    const inputSchema = z.object({
        projectUid: z.string().optional(),
        submissionId: z.union([z.string().min(1), z.number().int().positive()]),
        status: z.enum(["approved", "rejected", "pending", "not_approved"]),
    });
    return {
        name: "kobo_set_validation_status",
        description: toolDescription("Actualiza el estado de validación de un registro Kobo.", "Update the validation status of a Kobo submission."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
            const submission = await services.apis.submissions.setValidationStatus(projectUid, String(input.submissionId), input.status);
            return {
                success: true,
                data: submission,
                message: `Estado de validación actualizado a '${input.status}' para el registro ${input.submissionId}.`,
            };
        }),
    };
}
//# sourceMappingURL=kobo_set_validation_status.js.map