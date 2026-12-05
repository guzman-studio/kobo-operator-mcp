import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboGetProjectLogsTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        filterAction: z.ZodOptional<z.ZodEnum<{
            permissions: "permissions";
            data: "data";
            project: "project";
            form: "form";
        }>>;
        limit: z.ZodDefault<z.ZodNumber>;
    }, z.core.$strip>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        filterAction: z.ZodOptional<z.ZodEnum<{
            permissions: "permissions";
            data: "data";
            project: "project";
            form: "form";
        }>>;
        limit: z.ZodDefault<z.ZodNumber>;
    }, z.core.$strip>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
