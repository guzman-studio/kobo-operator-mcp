import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboSearchSubmissionsTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        query: z.ZodOptional<z.ZodString>;
        filters: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
        dateRange: z.ZodOptional<z.ZodObject<{
            gte: z.ZodOptional<z.ZodString>;
            lte: z.ZodOptional<z.ZodString>;
        }, "strip", z.ZodTypeAny, {
            gte?: string | undefined;
            lte?: string | undefined;
        }, {
            gte?: string | undefined;
            lte?: string | undefined;
        }>>;
        validationStatus: z.ZodOptional<z.ZodEnum<["approved", "rejected", "pending", "not_approved"]>>;
        limit: z.ZodDefault<z.ZodNumber>;
        offset: z.ZodDefault<z.ZodNumber>;
    }, "strip", z.ZodTypeAny, {
        limit: number;
        offset: number;
        projectUid?: string | undefined;
        query?: string | undefined;
        filters?: Record<string, unknown> | undefined;
        dateRange?: {
            gte?: string | undefined;
            lte?: string | undefined;
        } | undefined;
        validationStatus?: "approved" | "not_approved" | "rejected" | "pending" | undefined;
    }, {
        projectUid?: string | undefined;
        query?: string | undefined;
        limit?: number | undefined;
        filters?: Record<string, unknown> | undefined;
        dateRange?: {
            gte?: string | undefined;
            lte?: string | undefined;
        } | undefined;
        validationStatus?: "approved" | "not_approved" | "rejected" | "pending" | undefined;
        offset?: number | undefined;
    }>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        query: z.ZodOptional<z.ZodString>;
        filters: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
        dateRange: z.ZodOptional<z.ZodObject<{
            gte: z.ZodOptional<z.ZodString>;
            lte: z.ZodOptional<z.ZodString>;
        }, "strip", z.ZodTypeAny, {
            gte?: string | undefined;
            lte?: string | undefined;
        }, {
            gte?: string | undefined;
            lte?: string | undefined;
        }>>;
        validationStatus: z.ZodOptional<z.ZodEnum<["approved", "rejected", "pending", "not_approved"]>>;
        limit: z.ZodDefault<z.ZodNumber>;
        offset: z.ZodDefault<z.ZodNumber>;
    }, "strip", z.ZodTypeAny, {
        limit: number;
        offset: number;
        projectUid?: string | undefined;
        query?: string | undefined;
        filters?: Record<string, unknown> | undefined;
        dateRange?: {
            gte?: string | undefined;
            lte?: string | undefined;
        } | undefined;
        validationStatus?: "approved" | "not_approved" | "rejected" | "pending" | undefined;
    }, {
        projectUid?: string | undefined;
        query?: string | undefined;
        limit?: number | undefined;
        filters?: Record<string, unknown> | undefined;
        dateRange?: {
            gte?: string | undefined;
            lte?: string | undefined;
        } | undefined;
        validationStatus?: "approved" | "not_approved" | "rejected" | "pending" | undefined;
        offset?: number | undefined;
    }>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
