import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboGetAccountLogsTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        limit: z.ZodDefault<z.ZodNumber>;
    }, z.core.$strip>;
    handler: (input: z.infer<z.ZodObject<{
        limit: z.ZodDefault<z.ZodNumber>;
    }, z.core.$strip>>) => Promise<import("../../types.js").KoboToolResult>;
};
