import { z } from "zod";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
export function createKoboDuplicateSubmissionTool(services) {
    const inputSchema = z.object({
        projectUid: z.string().optional(),
        submissionId: z.union([z.string().min(1), z.number().int().positive()]),
        overrides: z.record(z.string(), z.unknown()).optional(),
    });
    return {
        name: "kobo_duplicate_submission",
        description: toolDescription("Duplica un registro existente y permite sobrescribir campos antes de guardarlo como nuevo envío.", "Duplicate an existing submission and optionally override fields before saving it as a new record."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
            const duplicated = await services.apis.submissions.duplicateSubmission(projectUid, String(input.submissionId), input.overrides ?? {});
            return {
                success: true,
                data: duplicated,
                message: typeof duplicated === "object" && duplicated !== null && "_id" in duplicated
                    ? `Registro duplicado correctamente.\n\n${services.core.responseFormatter.formatSubmission(duplicated)}`
                    : "El registro fue duplicado correctamente en Kobo.",
            };
        }),
    };
}
//# sourceMappingURL=kobo_duplicate_submission.js.map