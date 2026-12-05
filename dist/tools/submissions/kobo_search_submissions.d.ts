import { z } from "zod";
import type { ServerServices } from "../../services.js";
import type { KoboSubmission } from "../../types.js";
/** Deja solo los campos pedidos (más el _id) de un envío; admite prefijos de grupo ("g_capital" trae todo el grupo). */
export declare function pickFields(submission: KoboSubmission, fields: string[]): KoboSubmission;
export declare function createKoboSearchSubmissionsTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        fields: z.ZodOptional<z.ZodArray<z.ZodString>>;
        limit: z.ZodDefault<z.ZodNumber>;
        offset: z.ZodDefault<z.ZodNumber>;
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
    }, z.core.$strip>;
    handler: (input: z.infer<z.ZodObject<{
        fields: z.ZodOptional<z.ZodArray<z.ZodString>>;
        limit: z.ZodDefault<z.ZodNumber>;
        offset: z.ZodDefault<z.ZodNumber>;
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
    }, z.core.$strip>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
