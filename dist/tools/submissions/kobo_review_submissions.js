import { z } from "zod";
import { buildLineage, buildReviewQueue, } from "../../utils/submissionReview.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
import { submissionQueryShape } from "./submissionQuerySchemas.js";
const qualityRuleSchema = z.object({
    kind: z.enum([
        "required_fields",
        "key_fields_not_empty",
        "missing_media",
        "missing_gps",
        "duplicates",
        "numeric_range",
    ]),
    fields: z.array(z.string()).optional(),
    field: z.string().optional(),
    min: z.number().optional(),
    max: z.number().optional(),
    matchBy: z.array(z.string()).optional(),
});
const inputSchema = z.object({
    projectUid: z.string().optional(),
    mode: z.enum(["queue", "quality_checks", "duplicates", "merge", "lineage"]),
    ...submissionQueryShape,
    rules: z.array(qualityRuleSchema).optional(),
    matchBy: z.array(z.string().min(1)).optional(),
    primarySubmissionId: z.string().optional(),
    secondarySubmissionIds: z.array(z.string().min(1)).optional(),
    mergeStrategy: z.enum(["fill_blanks_only", "source_wins"]).default("fill_blanks_only"),
    submissionId: z.string().optional(),
    confirmationToken: z.string().optional(),
});
function normalizeRules(rules, matchBy) {
    const normalized = rules && rules.length > 0 ? [...rules] : [{ kind: "required_fields" }];
    if (matchBy?.length && !normalized.some((rule) => rule.kind === "duplicates")) {
        normalized.push({
            kind: "duplicates",
            matchBy,
        });
    }
    return normalized;
}
function flattenQueue(queue) {
    return queue.map((item) => ({
        submissionId: item.submissionId,
        issueCount: item.issueCount,
        highestSeverity: item.highestSeverity,
        issues: item.issues,
        preview: item.preview,
    }));
}
export function createKoboReviewSubmissionsTool(services) {
    return {
        name: "kobo_review_submissions",
        description: toolDescription("Centraliza revisión y auditoría de registros Kobo: cola de revisión, checks de calidad, duplicados, merge y lineage.", "Centralize Kobo submission review and audit work: review queue, quality checks, duplicates, merge, and lineage."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
            if (input.mode === "duplicates") {
                if (!input.matchBy?.length) {
                    throw new Error("Debes indicar 'matchBy' para usar mode='duplicates'.");
                }
                const groups = await services.apis.submissions.detectDuplicateGroups(projectUid, {
                    query: input.query,
                    filters: input.filters,
                    dateRange: input.dateRange,
                    validationStatus: input.validationStatus && input.validationStatus !== "all"
                        ? input.validationStatus
                        : undefined,
                }, input.matchBy);
                return {
                    success: true,
                    data: {
                        mode: input.mode,
                        totalGroups: groups.length,
                        groups,
                    },
                    message: services.core.responseFormatter.formatDuplicateGroups(groups),
                };
            }
            if (input.mode === "merge") {
                if (!input.primarySubmissionId || !input.secondarySubmissionIds?.length) {
                    throw new Error("Debes indicar 'primarySubmissionId' y 'secondarySubmissionIds' para usar mode='merge'.");
                }
                const params = {
                    projectUid,
                    mode: input.mode,
                    primarySubmissionId: input.primarySubmissionId,
                    secondarySubmissionIds: input.secondarySubmissionIds,
                    mergeStrategy: input.mergeStrategy,
                };
                if (!input.confirmationToken) {
                    return services.core.confirmationGuard.requireConfirmation(context.sessionId, {
                        toolName: "kobo_review_submissions",
                        params,
                        summary: `Fusionar ${input.secondarySubmissionIds.length + 1} registros duplicados`,
                        destructive: true,
                        affectedCount: input.secondarySubmissionIds.length + 1,
                        message: `Voy a fusionar el registro principal ${input.primarySubmissionId} con ${input.secondarySubmissionIds.length} registro(s) secundario(s) usando la estrategia '${input.mergeStrategy}'.\n\n¿Confirmas la fusión?`,
                    });
                }
                services.core.confirmationGuard.assertConfirmed(context.sessionId, "kobo_review_submissions", params, input.confirmationToken);
                const result = await services.apis.submissions.mergeDuplicateSubmissions(projectUid, input.primarySubmissionId, input.secondarySubmissionIds, input.mergeStrategy);
                const batchId = services.core.auditStore.createBatchId();
                const entries = [
                    {
                        submissionId: input.primarySubmissionId,
                        action: "merge",
                        before: result.primaryBefore,
                        after: result.primaryAfter,
                        details: {
                            mergeStrategy: input.mergeStrategy,
                            secondarySubmissionIds: input.secondarySubmissionIds,
                            appliedChanges: result.appliedChanges,
                        },
                    },
                    ...result.deletedSubmissions.map((submission) => ({
                        submissionId: String(submission._id),
                        action: "delete",
                        before: submission,
                        details: {
                            mergedInto: input.primarySubmissionId,
                        },
                    })),
                ];
                await services.core.auditStore.saveBatch({
                    batchId,
                    toolName: "kobo_review_submissions",
                    projectUid,
                    summary: `Merge de duplicados hacia ${input.primarySubmissionId}`,
                    createdAt: new Date().toISOString(),
                    confirmationToken: input.confirmationToken,
                    metadata: {
                        mode: input.mode,
                        mergeStrategy: input.mergeStrategy,
                    },
                    entries,
                });
                return {
                    success: true,
                    data: {
                        ...result,
                        batchId,
                    },
                    message: `Fusión completada. El registro principal ${input.primarySubmissionId} quedó actualizado y se eliminaron ${result.deletedSubmissions.length} duplicado(s).\n- Batch MCP: ${batchId}`,
                };
            }
            if (input.mode === "lineage") {
                if (!input.submissionId) {
                    throw new Error("Debes indicar 'submissionId' para usar mode='lineage'.");
                }
                const [auditBatches, logs] = await Promise.all([
                    services.core.auditStore.listBatchesForSubmission(projectUid, input.submissionId),
                    services.apis.logs.getProjectActivity(projectUid, { limit: 100 }),
                ]);
                const events = buildLineage(input.submissionId, auditBatches, logs);
                return {
                    success: true,
                    data: {
                        mode: input.mode,
                        submissionId: input.submissionId,
                        events,
                    },
                    message: services.core.responseFormatter.formatLineage(events),
                };
            }
            const [schema, submissions] = await Promise.all([
                services.apis.forms.getProjectSchema(projectUid),
                services.apis.submissions.listAllSubmissions(projectUid, {
                    query: input.query,
                    filters: input.filters,
                    dateRange: input.dateRange,
                    validationStatus: input.validationStatus && input.validationStatus !== "all"
                        ? input.validationStatus
                        : undefined,
                }),
            ]);
            const rules = normalizeRules(input.rules, input.matchBy);
            const queue = buildReviewQueue(submissions, schema, rules);
            if (input.mode === "queue") {
                return {
                    success: true,
                    data: {
                        mode: input.mode,
                        totalMatched: submissions.length,
                        flaggedCount: queue.length,
                        queue,
                    },
                    message: services.core.responseFormatter.formatReviewQueue(queue),
                };
            }
            return {
                success: true,
                data: {
                    mode: input.mode,
                    totalMatched: submissions.length,
                    flaggedCount: queue.length,
                    results: flattenQueue(queue),
                    rules,
                },
                message: queue.length
                    ? services.core.responseFormatter.formatReviewQueue(queue)
                    : "No encontré issues de calidad con las reglas indicadas.",
            };
        }),
    };
}
//# sourceMappingURL=kobo_review_submissions.js.map