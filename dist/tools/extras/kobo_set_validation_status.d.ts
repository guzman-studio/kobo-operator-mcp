import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboSetValidationStatusTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        submissionId: z.ZodOptional<z.ZodUnion<readonly [z.ZodString, z.ZodNumber]>>;
        submissionIds: z.ZodOptional<z.ZodArray<z.ZodUnion<readonly [z.ZodString, z.ZodNumber]>>>;
        status: z.ZodPreprocess<z.ZodEnum<{
            approved: "approved";
            pending: "pending";
            not_approved: "not_approved";
        }>, unknown>;
    }, z.core.$strip>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        submissionId: z.ZodOptional<z.ZodUnion<readonly [z.ZodString, z.ZodNumber]>>;
        submissionIds: z.ZodOptional<z.ZodArray<z.ZodUnion<readonly [z.ZodString, z.ZodNumber]>>>;
        status: z.ZodPreprocess<z.ZodEnum<{
            approved: "approved";
            pending: "pending";
            not_approved: "not_approved";
        }>, unknown>;
    }, z.core.$strip>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
