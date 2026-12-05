import { z } from "zod";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
function buildSearchPreview(submissions) {
    return submissions
        .map((submission) => `- ${submission._id}: ${String(submission._submission_time ?? "sin fecha")} · ${submission._submitted_by ?? "sin usuario"}`)
        .join("\n");
}
function inferFuseKeys(submission) {
    if (!submission) {
        return ["_submission_time", "_submitted_by"];
    }
    return Object.entries(submission)
        .filter(([, value]) => typeof value === "string")
        .map(([key]) => key);
}
export function createKoboSearchSubmissionsTool(services) {
    const inputSchema = z.object({
        projectUid: z.string().optional(),
        query: z.string().optional(),
        filters: z.record(z.unknown()).optional(),
        dateRange: z
            .object({
            gte: z.string().optional(),
            lte: z.string().optional(),
        })
            .optional(),
        validationStatus: z
            .enum(["approved", "rejected", "pending", "not_approved"])
            .optional(),
        limit: z.number().int().positive().max(100).default(20),
        offset: z.number().int().min(0).default(0),
    });
    return {
        name: "kobo_search_submissions",
        description: toolDescription("Busca registros en un proyecto Kobo con filtros y desambiguación cuando hay múltiples candidatos.", "Search submissions in a Kobo project with filters and disambiguation when multiple candidates exist."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
            const response = await services.apis.submissions.listSubmissions(projectUid, input);
            const submissions = response.results;
            if (submissions.length === 0) {
                return {
                    success: true,
                    data: response,
                    message: "No encontré registros que coincidan con tu búsqueda.",
                };
            }
            if (input.query && submissions.length > 1) {
                const resolved = services.core.disambiguationEngine.resolve({
                    query: input.query,
                    candidates: submissions,
                    fuseKeys: inferFuseKeys(submissions[0]),
                    previewKeys: ["_submission_time", "_submitted_by"],
                });
                if (resolved.resolved && resolved.uniqueMatch) {
                    return {
                        success: true,
                        data: resolved.uniqueMatch,
                        message: services.core.responseFormatter.formatSubmission(resolved.uniqueMatch),
                    };
                }
                if (resolved.candidates) {
                    services.core.contextManager.setLastSearchResults(context.sessionId, resolved.candidates);
                    return {
                        success: true,
                        data: response,
                        candidates: resolved.candidates,
                        message: `${resolved.message}\n\n${services.core.responseFormatter.formatCandidates(resolved.candidates)}`,
                    };
                }
            }
            if (submissions.length === 1) {
                return {
                    success: true,
                    data: submissions[0],
                    message: services.core.responseFormatter.formatSubmission(submissions[0]),
                };
            }
            return {
                success: true,
                data: response,
                message: `Encontré ${response.count} registros.\n\n${buildSearchPreview(submissions)}`,
            };
        }),
    };
}
//# sourceMappingURL=kobo_search_submissions.js.map