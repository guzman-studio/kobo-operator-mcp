import { z } from "zod";
import type { ServerServices } from "../../services.js";
declare const inputSchema: z.ZodObject<{
    rules: z.ZodOptional<z.ZodArray<z.ZodObject<{
        kind: z.ZodEnum<{
            required_fields: "required_fields";
            key_fields_not_empty: "key_fields_not_empty";
            missing_media: "missing_media";
            missing_gps: "missing_gps";
            duplicates: "duplicates";
            numeric_range: "numeric_range";
        }>;
        fields: z.ZodOptional<z.ZodArray<z.ZodString>>;
        field: z.ZodOptional<z.ZodString>;
        min: z.ZodOptional<z.ZodNumber>;
        max: z.ZodOptional<z.ZodNumber>;
        matchBy: z.ZodOptional<z.ZodArray<z.ZodString>>;
    }, z.core.$strip>>>;
    matchBy: z.ZodOptional<z.ZodArray<z.ZodString>>;
    primarySubmissionId: z.ZodOptional<z.ZodString>;
    secondarySubmissionIds: z.ZodOptional<z.ZodArray<z.ZodString>>;
    mergeStrategy: z.ZodDefault<z.ZodEnum<{
        fill_blanks_only: "fill_blanks_only";
        source_wins: "source_wins";
    }>>;
    submissionId: z.ZodOptional<z.ZodString>;
    confirmationToken: z.ZodOptional<z.ZodString>;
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
        merge: "merge";
        duplicates: "duplicates";
        queue: "queue";
        quality_checks: "quality_checks";
        lineage: "lineage";
    }>;
}, z.core.$strip>;
export declare function createKoboReviewSubmissionsTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        rules: z.ZodOptional<z.ZodArray<z.ZodObject<{
            kind: z.ZodEnum<{
                required_fields: "required_fields";
                key_fields_not_empty: "key_fields_not_empty";
                missing_media: "missing_media";
                missing_gps: "missing_gps";
                duplicates: "duplicates";
                numeric_range: "numeric_range";
            }>;
            fields: z.ZodOptional<z.ZodArray<z.ZodString>>;
            field: z.ZodOptional<z.ZodString>;
            min: z.ZodOptional<z.ZodNumber>;
            max: z.ZodOptional<z.ZodNumber>;
            matchBy: z.ZodOptional<z.ZodArray<z.ZodString>>;
        }, z.core.$strip>>>;
        matchBy: z.ZodOptional<z.ZodArray<z.ZodString>>;
        primarySubmissionId: z.ZodOptional<z.ZodString>;
        secondarySubmissionIds: z.ZodOptional<z.ZodArray<z.ZodString>>;
        mergeStrategy: z.ZodDefault<z.ZodEnum<{
            fill_blanks_only: "fill_blanks_only";
            source_wins: "source_wins";
        }>>;
        submissionId: z.ZodOptional<z.ZodString>;
        confirmationToken: z.ZodOptional<z.ZodString>;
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
            merge: "merge";
            duplicates: "duplicates";
            queue: "queue";
            quality_checks: "quality_checks";
            lineage: "lineage";
        }>;
    }, z.core.$strip>;
    handler: (input: z.infer<typeof inputSchema>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
export {};
