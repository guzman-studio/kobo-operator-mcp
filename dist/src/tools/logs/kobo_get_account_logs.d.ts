import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboGetAccountLogsTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        limit: z.ZodDefault<z.ZodNumber>;
    }, "strip", z.ZodTypeAny, {
        limit: number;
    }, {
        limit?: number | undefined;
    }>;
    handler: (input: z.infer<z.ZodObject<{
        limit: z.ZodDefault<z.ZodNumber>;
    }, "strip", z.ZodTypeAny, {
        limit: number;
    }, {
        limit?: number | undefined;
    }>>) => Promise<import("../../types.js").KoboToolResult>;
};
