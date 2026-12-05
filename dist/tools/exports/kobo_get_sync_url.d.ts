import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboGetSyncUrlTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        format: z.ZodEnum<{
            csv: "csv";
            xls: "xls";
        }>;
        name: z.ZodOptional<z.ZodString>;
        includeMedia: z.ZodDefault<z.ZodBoolean>;
        includeAllVersions: z.ZodDefault<z.ZodBoolean>;
        useLabels: z.ZodDefault<z.ZodBoolean>;
        lang: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        format: z.ZodEnum<{
            csv: "csv";
            xls: "xls";
        }>;
        name: z.ZodOptional<z.ZodString>;
        includeMedia: z.ZodDefault<z.ZodBoolean>;
        includeAllVersions: z.ZodDefault<z.ZodBoolean>;
        useLabels: z.ZodDefault<z.ZodBoolean>;
        lang: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
