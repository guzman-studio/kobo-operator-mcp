import { z } from "zod";
import type { ServerServices } from "../../services.js";
import type { KoboToolResult, ToolRuntimeContext } from "../../types.js";
export declare const bulkStandardizeStrategySchema: z.ZodEnum<{
    trim: "trim";
    collapse_spaces: "collapse_spaces";
    lowercase: "lowercase";
    uppercase: "uppercase";
    titlecase: "titlecase";
    normalize_accents: "normalize_accents";
    map_values: "map_values";
}>;
export declare const bulkCleanActionSchema: z.ZodEnum<{
    collapse_spaces: "collapse_spaces";
    clear: "clear";
    trim_whitespace: "trim_whitespace";
    mask_email: "mask_email";
    mask_phone: "mask_phone";
}>;
export declare const bulkEditInputSchema: z.ZodObject<{
    projectUid: z.ZodOptional<z.ZodString>;
    operation: z.ZodDefault<z.ZodEnum<{
        patch: "patch";
        map_values: "map_values";
        standardize: "standardize";
        clean: "clean";
        undo: "undo";
    }>>;
    filter: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
    filters: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
    query: z.ZodOptional<z.ZodString>;
    dateRange: z.ZodOptional<z.ZodObject<{
        gte: z.ZodOptional<z.ZodString>;
        lte: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>;
    validationStatus: z.ZodOptional<z.ZodPreprocess<z.ZodEnum<{
        approved: "approved";
        rejected: "rejected";
        pending: "pending";
        not_approved: "not_approved";
        all: "all";
    }>, unknown>>;
    changes: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
    field: z.ZodOptional<z.ZodString>;
    strategy: z.ZodOptional<z.ZodEnum<{
        trim: "trim";
        collapse_spaces: "collapse_spaces";
        lowercase: "lowercase";
        uppercase: "uppercase";
        titlecase: "titlecase";
        normalize_accents: "normalize_accents";
        map_values: "map_values";
    }>>;
    action: z.ZodOptional<z.ZodEnum<{
        collapse_spaces: "collapse_spaces";
        clear: "clear";
        trim_whitespace: "trim_whitespace";
        mask_email: "mask_email";
        mask_phone: "mask_phone";
    }>>;
    valueMap: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
    snapshotBatchId: z.ZodOptional<z.ZodString>;
    skipConfirmation: z.ZodDefault<z.ZodBoolean>;
    confirmationToken: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
type BulkEditInput = z.infer<typeof bulkEditInputSchema>;
export declare function executeBulkEdit(services: ServerServices, input: BulkEditInput, context: ToolRuntimeContext): Promise<KoboToolResult>;
export declare function createKoboBulkEditTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        operation: z.ZodDefault<z.ZodEnum<{
            patch: "patch";
            map_values: "map_values";
            standardize: "standardize";
            clean: "clean";
            undo: "undo";
        }>>;
        filter: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
        filters: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
        query: z.ZodOptional<z.ZodString>;
        dateRange: z.ZodOptional<z.ZodObject<{
            gte: z.ZodOptional<z.ZodString>;
            lte: z.ZodOptional<z.ZodString>;
        }, z.core.$strip>>;
        validationStatus: z.ZodOptional<z.ZodPreprocess<z.ZodEnum<{
            approved: "approved";
            rejected: "rejected";
            pending: "pending";
            not_approved: "not_approved";
            all: "all";
        }>, unknown>>;
        changes: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
        field: z.ZodOptional<z.ZodString>;
        strategy: z.ZodOptional<z.ZodEnum<{
            trim: "trim";
            collapse_spaces: "collapse_spaces";
            lowercase: "lowercase";
            uppercase: "uppercase";
            titlecase: "titlecase";
            normalize_accents: "normalize_accents";
            map_values: "map_values";
        }>>;
        action: z.ZodOptional<z.ZodEnum<{
            collapse_spaces: "collapse_spaces";
            clear: "clear";
            trim_whitespace: "trim_whitespace";
            mask_email: "mask_email";
            mask_phone: "mask_phone";
        }>>;
        valueMap: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
        snapshotBatchId: z.ZodOptional<z.ZodString>;
        skipConfirmation: z.ZodDefault<z.ZodBoolean>;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>;
    handler: (input: BulkEditInput, context: ToolRuntimeContext) => Promise<KoboToolResult>;
};
export {};
