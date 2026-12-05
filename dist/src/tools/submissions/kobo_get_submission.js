import { z } from "zod";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
export function createKoboGetSubmissionTool(services) {
    const inputSchema = z.object({
        projectUid: z.string().optional(),
        submissionId: z.union([z.string().min(1), z.number().int().positive()]),
    });
    return {
        name: "kobo_get_submission",
        description: toolDescription("Obtiene todos los detalles visibles de un registro Kobo por ID.", "Fetch all visible details of a Kobo submission by ID."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
            const submission = await services.apis.submissions.getSubmission(projectUid, String(input.submissionId));
            return {
                success: true,
                data: submission,
                message: services.core.responseFormatter.formatSubmission(submission),
            };
        }),
    };
}
//# sourceMappingURL=kobo_get_submission.js.map