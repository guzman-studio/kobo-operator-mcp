import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboListProjectsTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        status: z.ZodDefault<z.ZodEnum<{
            all: "all";
            active: "active";
            archived: "archived";
        }>>;
        search: z.ZodOptional<z.ZodString>;
        limit: z.ZodDefault<z.ZodNumber>;
    }, z.core.$strip>;
    handler: (input: z.infer<z.ZodObject<{
        status: z.ZodDefault<z.ZodEnum<{
            all: "all";
            active: "active";
            archived: "archived";
        }>>;
        search: z.ZodOptional<z.ZodString>;
        limit: z.ZodDefault<z.ZodNumber>;
    }, z.core.$strip>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
