import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboBulkDeleteTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        filter: z.ZodRecord<z.ZodString, z.ZodUnknown>;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        filter: z.ZodRecord<z.ZodString, z.ZodUnknown>;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
