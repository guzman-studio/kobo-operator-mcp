import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboCreateFormNlTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        description: z.ZodString;
        projectUid: z.ZodOptional<z.ZodString>;
        deployAfterCreate: z.ZodDefault<z.ZodBoolean>;
        language: z.ZodDefault<z.ZodString>;
    }, z.core.$strip>;
    handler: (input: z.infer<z.ZodObject<{
        description: z.ZodString;
        projectUid: z.ZodOptional<z.ZodString>;
        deployAfterCreate: z.ZodDefault<z.ZodBoolean>;
        language: z.ZodDefault<z.ZodString>;
    }, z.core.$strip>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
