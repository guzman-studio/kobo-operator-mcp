import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboResolveProjectTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        query: z.ZodString;
        status: z.ZodDefault<z.ZodEnum<{
            all: "all";
            active: "active";
            archived: "archived";
        }>>;
    }, z.core.$strip>;
    handler: (input: z.infer<z.ZodObject<{
        query: z.ZodString;
        status: z.ZodDefault<z.ZodEnum<{
            all: "all";
            active: "active";
            archived: "archived";
        }>>;
    }, z.core.$strip>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
