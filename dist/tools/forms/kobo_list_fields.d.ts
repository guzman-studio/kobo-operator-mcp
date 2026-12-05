import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboListFieldsTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        search: z.ZodOptional<z.ZodString>;
        group: z.ZodOptional<z.ZodString>;
        type: z.ZodOptional<z.ZodString>;
        limit: z.ZodDefault<z.ZodNumber>;
        offset: z.ZodDefault<z.ZodNumber>;
        detail: z.ZodDefault<z.ZodBoolean>;
    }, z.core.$strip>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        search: z.ZodOptional<z.ZodString>;
        group: z.ZodOptional<z.ZodString>;
        type: z.ZodOptional<z.ZodString>;
        limit: z.ZodDefault<z.ZodNumber>;
        offset: z.ZodDefault<z.ZodNumber>;
        detail: z.ZodDefault<z.ZodBoolean>;
    }, z.core.$strip>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
