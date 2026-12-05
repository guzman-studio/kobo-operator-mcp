import { z } from "zod";
import { isMetadataField } from "../../utils/fieldNormalizer.js";
import { ensureBulkWithinLimit } from "../../utils/safetyChecks.js";
import { stableJsonStringify } from "../../utils/stableJson.js";
import { applyCleaning, applyStandardization, } from "../../utils/bulkEditOperations.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
import { submissionDateRangeSchema, submissionValidationStatusSchema, } from "./submissionQuerySchemas.js";
const bulkStandardizeStrategyValues = [
    "trim",
    "collapse_spaces",
    "lowercase",
    "uppercase",
    "titlecase",
    "normalize_accents",
    "map_values",
];
const bulkCleanActionValues = [
    "clear",
    "trim_whitespace",
    "collapse_spaces",
    "mask_email",
    "mask_phone",
];
export const bulkStandardizeStrategySchema = z.enum(bulkStandardizeStrategyValues);
export const bulkCleanActionSchema = z.enum(bulkCleanActionValues);
export const bulkEditInputSchema = z.object({
    projectUid: z.string().optional(),
    operation: z
        .enum(["patch", "map_values", "standardize", "clean", "undo"])
        .default("patch"),
    filter: z.record(z.string(), z.unknown()).optional(),
    filters: z.record(z.string(), z.unknown()).optional(),
    query: z.string().optional(),
    dateRange: submissionDateRangeSchema.optional(),
    validationStatus: submissionValidationStatusSchema.optional(),
    changes: z.record(z.string(), z.unknown()).optional(),
    field: z.string().min(1).optional(),
    strategy: bulkStandardizeStrategySchema.optional(),
    action: bulkCleanActionSchema.optional(),
    valueMap: z.record(z.string(), z.string()).optional(),
    snapshotBatchId: z.string().optional(),
    skipConfirmation: z.boolean().default(false),
    confirmationToken: z.string().optional(),
});
function cloneRecord(value) {
    return JSON.parse(JSON.stringify(value));
}
function normalizeFilters(input) {
    if (input.filters && input.filter) {
        return {
            ...input.filter,
            ...input.filters,
        };
    }
    return input.filters ?? input.filter;
}
function toMutableFields(record) {
    if (!record) {
        return {};
    }
    return Object.fromEntries(Object.entries(record).filter(([key]) => !isMetadataField(key)));
}
function buildAfterRecord(submission, patch) {
    return {
        ...submission,
        ...patch,
    };
}
function summarizeOperation(input, affectedCount) {
    switch (input.operation) {
        case "map_values":
            return `Mapear valores en ${affectedCount} registro(s)`;
        case "standardize":
            return `Estandarizar ${affectedCount} registro(s)`;
        case "clean":
            return `Limpiar ${affectedCount} registro(s)`;
        case "undo":
            return `Deshacer ${affectedCount} cambio(s) de un batch`;
        default:
            return `Actualizar ${affectedCount} registro(s)`;
    }
}
function buildOperationPreview(input, changes, batchId) {
    if (input.operation === "undo") {
        return [
            `Estoy a punto de deshacer ${changes.length} cambio(s) del batch '${batchId ?? input.snapshotBatchId ?? "desconocido"}'.`,
            "",
            ...changes.slice(0, 5).map((change) => {
                const before = Object.entries(change.before)
                    .filter(([key]) => !isMetadataField(key))
                    .slice(0, 3)
                    .map(([key, value]) => `${key}=${String(value ?? "")}`)
                    .join(", ");
                return `- ${change.submissionId}: restaurar -> ${before}`;
            }),
            "",
            "¿Confirmas la reversión?",
        ].join("\n");
    }
    const lead = input.operation === "patch"
        ? `Estoy a punto de aplicar el mismo patch a ${changes.length} registro(s).`
        : input.operation === "map_values"
            ? `Estoy a punto de remapear valores del campo '${input.field}' en ${changes.length} registro(s).`
            : input.operation === "standardize"
                ? `Estoy a punto de estandarizar el campo '${input.field}' en ${changes.length} registro(s).`
                : `Estoy a punto de limpiar el campo '${input.field}' en ${changes.length} registro(s).`;
    return [
        lead,
        "",
        ...changes.slice(0, 5).map((change) => {
            const preview = Object.entries(change.patch)
                .map(([field, afterValue]) => {
                const beforeValue = change.before[field];
                return `${field}: '${String(beforeValue ?? "")}' -> '${String(afterValue ?? "")}'`;
            })
                .join(", ");
            return `- ${change.submissionId}: ${preview}`;
        }),
        "",
        "¿Confirmas el cambio masivo?",
    ].join("\n");
}
function isDestructiveOperation(input) {
    if (input.operation === "patch" || input.operation === "undo") {
        return true;
    }
    if (input.operation === "clean") {
        return input.action === "clear" || Boolean(input.action?.startsWith("mask_"));
    }
    return false;
}
function validateMutationInput(input) {
    if (input.operation === "patch") {
        if (!input.changes || Object.keys(input.changes).length === 0) {
            throw new Error("Debes indicar al menos un cambio en 'changes' para usar operation='patch'.");
        }
        return;
    }
    if (input.operation === "map_values") {
        if (!input.field) {
            throw new Error("Debes indicar 'field' para usar operation='map_values'.");
        }
        if (!input.valueMap || Object.keys(input.valueMap).length === 0) {
            throw new Error("Debes enviar un 'valueMap' no vacío para usar operation='map_values'.");
        }
        return;
    }
    if (input.operation === "standardize") {
        if (!input.field || !input.strategy) {
            throw new Error("Debes indicar 'field' y 'strategy' para usar operation='standardize'.");
        }
        if (input.strategy === "map_values" && (!input.valueMap || Object.keys(input.valueMap).length === 0)) {
            throw new Error("Cuando strategy='map_values', debes enviar un 'valueMap' no vacío.");
        }
        return;
    }
    if (input.operation === "clean") {
        if (!input.field || !input.action) {
            throw new Error("Debes indicar 'field' y 'action' para usar operation='clean'.");
        }
        return;
    }
    if (input.operation === "undo" && !input.snapshotBatchId) {
        throw new Error("Debes indicar 'snapshotBatchId' para usar operation='undo'.");
    }
}
function buildPatchForSubmission(submission, input) {
    if (input.operation === "patch") {
        return Object.fromEntries(Object.entries(input.changes ?? {}).filter(([field, value]) => stableJsonStringify(submission[field]) !== stableJsonStringify(value)));
    }
    if (input.operation === "map_values") {
        const after = applyStandardization(submission[input.field], "map_values", input.valueMap);
        return stableJsonStringify(submission[input.field]) === stableJsonStringify(after)
            ? {}
            : { [input.field]: after };
    }
    if (input.operation === "standardize") {
        const after = applyStandardization(submission[input.field], input.strategy, input.valueMap);
        return stableJsonStringify(submission[input.field]) === stableJsonStringify(after)
            ? {}
            : { [input.field]: after };
    }
    if (input.operation === "clean") {
        const after = applyCleaning(submission[input.field], input.action);
        return stableJsonStringify(submission[input.field]) === stableJsonStringify(after)
            ? {}
            : { [input.field]: after };
    }
    return {};
}
async function prepareMutationChanges(services, projectUid, input) {
    const filters = normalizeFilters(input);
    const preview = await services.apis.submissions.listSubmissions(projectUid, {
        query: input.query,
        filters,
        dateRange: input.dateRange,
        validationStatus: input.validationStatus && input.validationStatus !== "all"
            ? input.validationStatus
            : undefined,
        limit: 500,
    });
    ensureBulkWithinLimit(preview.count);
    return preview.results
        .map((submission) => {
        const patch = buildPatchForSubmission(submission, input);
        if (Object.keys(patch).length === 0) {
            return undefined;
        }
        return {
            submissionId: String(submission._id),
            before: cloneRecord(submission),
            after: cloneRecord(buildAfterRecord(submission, patch)),
            patch: cloneRecord(patch),
        };
    })
        .filter((item) => Boolean(item));
}
async function prepareUndoChanges(services, projectUid, input) {
    const targetBatch = await services.core.auditStore.getBatch(input.snapshotBatchId);
    if (!targetBatch) {
        throw new Error(`No encontré el batch '${input.snapshotBatchId}'.`);
    }
    if (targetBatch.projectUid !== projectUid) {
        throw new Error("El batch indicado pertenece a otro proyecto.");
    }
    const unsupportedActions = [];
    const changes = [];
    for (const entry of targetBatch.entries) {
        if ((entry.action === "update" || entry.action === "merge") && entry.before) {
            const current = await services.apis.submissions.getSubmission(projectUid, entry.submissionId);
            const patch = toMutableFields(entry.before);
            changes.push({
                submissionId: entry.submissionId,
                before: cloneRecord(current),
                after: {
                    ...current,
                    ...patch,
                },
                patch: cloneRecord(patch),
            });
            continue;
        }
        if (entry.action === "delete" && entry.before) {
            const recreated = toMutableFields(entry.before);
            changes.push({
                submissionId: entry.submissionId,
                before: {
                    _id: Number(entry.submissionId),
                },
                after: cloneRecord(recreated),
                patch: cloneRecord(recreated),
            });
            continue;
        }
        if (entry.action === "create") {
            const current = await services.apis.submissions.getSubmission(projectUid, entry.submissionId).catch(() => undefined);
            if (!current) {
                continue;
            }
            changes.push({
                submissionId: entry.submissionId,
                before: current,
                after: {},
                patch: {},
            });
            continue;
        }
        unsupportedActions.push(entry.action);
    }
    return {
        targetBatch,
        changes,
        unsupportedActions,
    };
}
function buildAuditEntries(changes, action) {
    return changes.map((change) => ({
        submissionId: change.submissionId,
        action,
        before: cloneRecord(change.before),
        after: cloneRecord(change.after),
        details: {
            patch: cloneRecord(change.patch),
        },
    }));
}
async function saveAuditBatch(services, batch) {
    return services.core.auditStore.saveBatch(batch);
}
async function applyUndoBatch(services, projectUid, targetBatch) {
    let reverted = 0;
    let recreated = 0;
    let deleted = 0;
    let failed = 0;
    const failures = [];
    const auditEntries = [];
    for (const entry of targetBatch.entries) {
        try {
            if ((entry.action === "update" || entry.action === "merge") && entry.before) {
                const current = await services.apis.submissions.getSubmission(projectUid, entry.submissionId);
                const restored = await services.apis.submissions.editSubmission(projectUid, entry.submissionId, toMutableFields(entry.before));
                auditEntries.push({
                    submissionId: entry.submissionId,
                    action: "update",
                    before: current,
                    after: restored,
                    details: {
                        undoOf: targetBatch.batchId,
                    },
                });
                reverted += 1;
                continue;
            }
            if (entry.action === "delete" && entry.before) {
                const recreatedSubmission = await services.apis.submissions.createSubmission(projectUid, toMutableFields(entry.before));
                const recreatedId = recreatedSubmission && typeof recreatedSubmission === "object" && "_id" in recreatedSubmission
                    ? String(recreatedSubmission._id)
                    : entry.submissionId;
                auditEntries.push({
                    submissionId: recreatedId,
                    action: "create",
                    before: undefined,
                    after: recreatedSubmission,
                    details: {
                        undoOf: targetBatch.batchId,
                        restoredOriginalSubmissionId: entry.submissionId,
                    },
                });
                recreated += 1;
                continue;
            }
            if (entry.action === "create") {
                const current = await services.apis.submissions.getSubmission(projectUid, entry.submissionId).catch(() => undefined);
                if (!current) {
                    continue;
                }
                await services.apis.submissions.deleteSubmission(projectUid, entry.submissionId);
                auditEntries.push({
                    submissionId: entry.submissionId,
                    action: "delete",
                    before: current,
                    after: undefined,
                    details: {
                        undoOf: targetBatch.batchId,
                    },
                });
                deleted += 1;
            }
        }
        catch (error) {
            failed += 1;
            failures.push(`No se pudo revertir la entrada ${entry.submissionId}: ${error instanceof Error ? error.message : "error desconocido"}`);
        }
    }
    const batchId = services.core.auditStore.createBatchId();
    await saveAuditBatch(services, {
        batchId,
        toolName: "kobo_bulk_edit",
        projectUid,
        summary: `Undo del batch ${targetBatch.batchId}`,
        createdAt: new Date().toISOString(),
        metadata: {
            operation: "undo",
            targetBatchId: targetBatch.batchId,
        },
        entries: auditEntries,
    });
    return {
        reverted,
        recreated,
        deleted,
        failed,
        failures,
        batchId,
    };
}
export async function executeBulkEdit(services, input, context) {
    validateMutationInput(input);
    const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
    if (input.operation === "undo") {
        const { targetBatch, changes, unsupportedActions } = await prepareUndoChanges(services, projectUid, input);
        const params = {
            projectUid,
            operation: input.operation,
            snapshotBatchId: input.snapshotBatchId,
            affectedCount: changes.length,
        };
        if (changes.length === 0) {
            return {
                success: true,
                data: {
                    targetBatchId: targetBatch.batchId,
                    reverted: 0,
                },
                ...(unsupportedActions.length > 0
                    ? {
                        warnings: [
                            `No encontré cambios reversibles. Acciones no soportadas en este batch: ${[
                                ...new Set(unsupportedActions),
                            ].join(", ")}.`,
                        ],
                    }
                    : {}),
                message: `No encontré cambios reversibles en el batch '${targetBatch.batchId}'.`,
            };
        }
        if ((!input.skipConfirmation || changes.length > 5) && !input.confirmationToken) {
            return services.core.confirmationGuard.requireConfirmation(context.sessionId, {
                toolName: "kobo_bulk_edit",
                params,
                summary: summarizeOperation(input, changes.length),
                destructive: true,
                affectedCount: changes.length,
                message: buildOperationPreview(input, changes, targetBatch.batchId),
            });
        }
        if (!input.skipConfirmation || changes.length > 5) {
            services.core.confirmationGuard.assertConfirmed(context.sessionId, "kobo_bulk_edit", params, input.confirmationToken);
        }
        const result = await applyUndoBatch(services, projectUid, targetBatch);
        return {
            success: result.failed === 0,
            data: {
                ...result,
                targetBatchId: targetBatch.batchId,
            },
            ...(unsupportedActions.length > 0
                ? {
                    warnings: [
                        `Estas acciones del batch original no se pudieron revertir automáticamente: ${[
                            ...new Set(unsupportedActions),
                        ].join(", ")}.`,
                    ],
                }
                : {}),
            message: `Undo aplicado sobre el batch '${targetBatch.batchId}'. Se revirtieron ${result.reverted} cambio(s), se recrearon ${result.recreated} registro(s) y se eliminaron ${result.deleted} registro(s).`,
        };
    }
    const changes = await prepareMutationChanges(services, projectUid, input);
    const filters = normalizeFilters(input);
    const params = {
        projectUid,
        operation: input.operation,
        filters,
        query: input.query,
        dateRange: input.dateRange,
        validationStatus: input.validationStatus,
        field: input.field,
        strategy: input.strategy,
        action: input.action,
        valueMap: input.valueMap,
        changes: input.changes,
        affectedCount: changes.length,
    };
    if (changes.length === 0) {
        return {
            success: true,
            data: {
                updated: 0,
                failed: 0,
                failures: [],
                batchId: undefined,
            },
            message: "No encontré cambios efectivos para aplicar con este criterio.",
        };
    }
    if ((!input.skipConfirmation || changes.length > 5) && !input.confirmationToken) {
        return services.core.confirmationGuard.requireConfirmation(context.sessionId, {
            toolName: "kobo_bulk_edit",
            params,
            summary: summarizeOperation(input, changes.length),
            destructive: isDestructiveOperation(input),
            affectedCount: changes.length,
            message: buildOperationPreview(input, changes),
        });
    }
    if (!input.skipConfirmation || changes.length > 5) {
        services.core.confirmationGuard.assertConfirmed(context.sessionId, "kobo_bulk_edit", params, input.confirmationToken);
    }
    let updated = 0;
    let failed = 0;
    const failures = [];
    const appliedChanges = [];
    for (const change of changes) {
        try {
            const updatedSubmission = await services.apis.submissions.editSubmission(projectUid, change.submissionId, change.patch);
            appliedChanges.push({
                ...change,
                after: updatedSubmission,
            });
            updated += 1;
        }
        catch (error) {
            failed += 1;
            failures.push(`No se pudo actualizar el registro ${change.submissionId}: ${error instanceof Error ? error.message : "error desconocido"}`);
        }
    }
    const batchId = services.core.auditStore.createBatchId();
    await saveAuditBatch(services, {
        batchId,
        toolName: "kobo_bulk_edit",
        projectUid,
        summary: summarizeOperation(input, updated),
        createdAt: new Date().toISOString(),
        confirmationToken: input.confirmationToken,
        metadata: {
            operation: input.operation,
            field: input.field,
            strategy: input.strategy,
            action: input.action,
            query: input.query,
            filters,
            dateRange: input.dateRange,
            validationStatus: input.validationStatus,
        },
        entries: buildAuditEntries(appliedChanges, "update"),
    });
    return {
        success: failed === 0,
        data: {
            updated,
            failed,
            failures,
            batchId,
            operation: input.operation,
        },
        message: `${services.core.responseFormatter.formatBulkResult("actualizar", updated, failed, failures)}\n- Batch MCP: ${batchId}`,
    };
}
export function createKoboBulkEditTool(services) {
    return {
        name: "kobo_bulk_edit",
        description: toolDescription("Aplica cambios masivos sobre registros Kobo: patch, mapeo de valores, estandarización, limpieza y undo con snapshots MCP.", "Apply bulk changes to Kobo submissions: patch, value mapping, standardization, cleaning, and MCP snapshot-based undo."),
        inputSchema: bulkEditInputSchema,
        handler: async (input, context) => safeToolCall(services, async () => executeBulkEdit(services, input, context)),
    };
}
//# sourceMappingURL=kobo_bulk_edit.js.map