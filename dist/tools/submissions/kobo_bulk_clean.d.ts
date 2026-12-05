import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboBulkCleanTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        filter: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
        filters: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
        field: z.ZodString;
        action: z.ZodEnum<{
            collapse_spaces: "collapse_spaces";
            clear: "clear";
            trim_whitespace: "trim_whitespace";
            mask_email: "mask_email";
            mask_phone: "mask_phone";
        }>;
        skipConfirmation: z.ZodDefault<z.ZodBoolean>;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        filter: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
        filters: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
        field: z.ZodString;
        action: z.ZodEnum<{
            collapse_spaces: "collapse_spaces";
            clear: "clear";
            trim_whitespace: "trim_whitespace";
            mask_email: "mask_email";
            mask_phone: "mask_phone";
        }>;
        skipConfirmation: z.ZodDefault<z.ZodBoolean>;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
