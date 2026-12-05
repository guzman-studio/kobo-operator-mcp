import { z } from "zod";
import { buildDistribution, buildGroupCounts, buildValidationSummary, } from "../../utils/submissionReview.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
import { submissionQueryShape } from "./submissionQuerySchemas.js";
const inputSchema = z.object({
    projectUid: z.string().optional(),
    mode: z.enum(["count", "group_count", "distribution", "validation_summary"]),
    ...submissionQueryShape,
    groupBy: z.array(z.string().min(1)).optional(),
    field: z.string().optional(),
    topN: z.number().int().positive().max(100).default(10),
});
export function createKoboAnalyzeSubmissionsTool(services) {
    return {
        name: "kobo_analyze_submissions",
        description: toolDescription("Cuenta y analiza registros Kobo con una sola tool: total, conteos agrupados, distribución de un campo y resumen de validación.", "Count and analyze Kobo submissions with one tool: total count, grouped counts, field distribution, and validation summary."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
            const submissions = await services.apis.submissions.listAllSubmissions(projectUid, {
                query: input.query,
                filters: input.filters,
                dateRange: input.dateRange,
                validationStatus: input.validationStatus && input.validationStatus !== "all"
                    ? input.validationStatus
                    : undefined,
            });
            if (input.mode === "count") {
                return {
                    success: true,
                    data: {
                        mode: input.mode,
                        count: submissions.length,
                        totalMatched: submissions.length,
                    },
                    message: services.core.responseFormatter.formatAnalysisResult(input.mode, {
                        totalMatched: submissions.length,
                        count: submissions.length,
                    }),
                };
            }
            if (input.mode === "group_count") {
                if (!input.groupBy?.length) {
                    throw new Error("Debes indicar 'groupBy' para usar mode='group_count'.");
                }
                const groupBy = input.groupBy;
                const rows = buildGroupCounts(submissions, groupBy).map((row) => ({
                    ...row,
                    group: groupBy.map((field) => `${field}=${row.values[field] ?? "vacío"}`).join(" | "),
                }));
                return {
                    success: true,
                    data: {
                        mode: input.mode,
                        totalMatched: submissions.length,
                        rows,
                    },
                    message: services.core.responseFormatter.formatAnalysisResult(input.mode, {
                        totalMatched: submissions.length,
                        rows,
                    }),
                };
            }
            if (input.mode === "distribution") {
                if (!input.field) {
                    throw new Error("Debes indicar 'field' para usar mode='distribution'.");
                }
                const rows = buildDistribution(submissions, input.field, input.topN);
                return {
                    success: true,
                    data: {
                        mode: input.mode,
                        field: input.field,
                        totalMatched: submissions.length,
                        rows,
                    },
                    message: services.core.responseFormatter.formatAnalysisResult(input.mode, {
                        totalMatched: submissions.length,
                        rows,
                    }),
                };
            }
            const rows = buildValidationSummary(submissions);
            return {
                success: true,
                data: {
                    mode: input.mode,
                    totalMatched: submissions.length,
                    rows,
                },
                message: services.core.responseFormatter.formatAnalysisResult(input.mode, {
                    totalMatched: submissions.length,
                    rows,
                }),
            };
        }),
    };
}
//# sourceMappingURL=kobo_analyze_submissions.js.map