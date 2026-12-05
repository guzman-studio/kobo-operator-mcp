import { z } from "zod";
import type { ServerServices } from "../../services.js";
declare const inputSchema: z.ZodObject<{
    groupBy: z.ZodOptional<z.ZodArray<z.ZodString>>;
    field: z.ZodOptional<z.ZodString>;
    topN: z.ZodDefault<z.ZodNumber>;
    query: z.ZodOptional<z.ZodString>;
    filters: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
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
    projectUid: z.ZodOptional<z.ZodString>;
    mode: z.ZodEnum<{
        count: "count";
        group_count: "group_count";
        distribution: "distribution";
        validation_summary: "validation_summary";
    }>;
}, z.core.$strip>;
export declare function createKoboAnalyzeSubmissionsTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        groupBy: z.ZodOptional<z.ZodArray<z.ZodString>>;
        field: z.ZodOptional<z.ZodString>;
        topN: z.ZodDefault<z.ZodNumber>;
        query: z.ZodOptional<z.ZodString>;
        filters: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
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
        projectUid: z.ZodOptional<z.ZodString>;
        mode: z.ZodEnum<{
            count: "count";
            group_count: "group_count";
            distribution: "distribution";
            validation_summary: "validation_summary";
        }>;
    }, z.core.$strip>;
    handler: (input: z.infer<typeof inputSchema>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
export {};
