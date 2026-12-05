import { z } from "zod";
import type { ServerServices } from "../../services.js";
import type { KoboToolResult, ToolRuntimeContext } from "../../types.js";
declare const inputSchema: z.ZodObject<{
    projectUid: z.ZodOptional<z.ZodString>;
    batchId: z.ZodOptional<z.ZodString>;
    limit: z.ZodDefault<z.ZodNumber>;
}, z.core.$strip>;
export declare function createKoboAuditLogTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        batchId: z.ZodOptional<z.ZodString>;
        limit: z.ZodDefault<z.ZodNumber>;
    }, z.core.$strip>;
    handler: (input: z.infer<typeof inputSchema>, context: ToolRuntimeContext) => Promise<KoboToolResult>;
};
export {};
