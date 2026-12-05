import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboGetSyncUrlTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        format: z.ZodEnum<["xls", "csv"]>;
        name: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        format: "csv" | "xls";
        name?: string | undefined;
        projectUid?: string | undefined;
    }, {
        format: "csv" | "xls";
        name?: string | undefined;
        projectUid?: string | undefined;
    }>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        format: z.ZodEnum<["xls", "csv"]>;
        name: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        format: "csv" | "xls";
        name?: string | undefined;
        projectUid?: string | undefined;
    }, {
        format: "csv" | "xls";
        name?: string | undefined;
        projectUid?: string | undefined;
    }>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
