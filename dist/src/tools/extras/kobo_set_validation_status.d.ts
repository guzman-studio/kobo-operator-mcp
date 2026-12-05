import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboSetValidationStatusTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        submissionId: z.ZodUnion<[z.ZodString, z.ZodNumber]>;
        status: z.ZodEnum<["approved", "rejected", "pending", "not_approved"]>;
    }, "strip", z.ZodTypeAny, {
        status: "approved" | "not_approved" | "rejected" | "pending";
        submissionId: string | number;
        projectUid?: string | undefined;
    }, {
        status: "approved" | "not_approved" | "rejected" | "pending";
        submissionId: string | number;
        projectUid?: string | undefined;
    }>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        submissionId: z.ZodUnion<[z.ZodString, z.ZodNumber]>;
        status: z.ZodEnum<["approved", "rejected", "pending", "not_approved"]>;
    }, "strip", z.ZodTypeAny, {
        status: "approved" | "not_approved" | "rejected" | "pending";
        submissionId: string | number;
        projectUid?: string | undefined;
    }, {
        status: "approved" | "not_approved" | "rejected" | "pending";
        submissionId: string | number;
        projectUid?: string | undefined;
    }>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
