import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboBulkStandardizeTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        filter: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
        filters: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
        field: z.ZodString;
        strategy: z.ZodEnum<{
            trim: "trim";
            collapse_spaces: "collapse_spaces";
            lowercase: "lowercase";
            uppercase: "uppercase";
            titlecase: "titlecase";
            normalize_accents: "normalize_accents";
            map_values: "map_values";
        }>;
        valueMap: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
        skipConfirmation: z.ZodDefault<z.ZodBoolean>;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        filter: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
        filters: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
        field: z.ZodString;
        strategy: z.ZodEnum<{
            trim: "trim";
            collapse_spaces: "collapse_spaces";
            lowercase: "lowercase";
            uppercase: "uppercase";
            titlecase: "titlecase";
            normalize_accents: "normalize_accents";
            map_values: "map_values";
        }>;
        valueMap: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
        skipConfirmation: z.ZodDefault<z.ZodBoolean>;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
