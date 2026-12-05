import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboGetFormTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        includeXls: z.ZodDefault<z.ZodBoolean>;
        view: z.ZodDefault<z.ZodEnum<{
            summary: "summary";
            full: "full";
        }>>;
    }, z.core.$strip>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        includeXls: z.ZodDefault<z.ZodBoolean>;
        view: z.ZodDefault<z.ZodEnum<{
            summary: "summary";
            full: "full";
        }>>;
    }, z.core.$strip>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
