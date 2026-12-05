import { z } from "zod";
export declare const submissionValidationStatusSchema: z.ZodPreprocess<z.ZodEnum<{
    approved: "approved";
    rejected: "rejected";
    pending: "pending";
    not_approved: "not_approved";
    all: "all";
}>, unknown>;
export declare const submissionDateRangeSchema: z.ZodObject<{
    gte: z.ZodOptional<z.ZodString>;
    lte: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export declare const submissionQueryShape: {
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
};
export declare const submissionQuerySchema: z.ZodObject<{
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
}, z.core.$strip>;
