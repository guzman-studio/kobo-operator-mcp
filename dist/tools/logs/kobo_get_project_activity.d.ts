import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboGetProjectActivityTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        limit: z.ZodDefault<z.ZodNumber>;
        action: z.ZodOptional<z.ZodString>;
        actor: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        limit: z.ZodDefault<z.ZodNumber>;
        action: z.ZodOptional<z.ZodString>;
        actor: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
