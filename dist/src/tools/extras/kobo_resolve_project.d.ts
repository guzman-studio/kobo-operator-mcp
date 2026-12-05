import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboResolveProjectTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        query: z.ZodString;
        status: z.ZodDefault<z.ZodEnum<["active", "archived", "all"]>>;
    }, "strip", z.ZodTypeAny, {
        status: "all" | "active" | "archived";
        query: string;
    }, {
        query: string;
        status?: "all" | "active" | "archived" | undefined;
    }>;
    handler: (input: z.infer<z.ZodObject<{
        query: z.ZodString;
        status: z.ZodDefault<z.ZodEnum<["active", "archived", "all"]>>;
    }, "strip", z.ZodTypeAny, {
        status: "all" | "active" | "archived";
        query: string;
    }, {
        query: string;
        status?: "all" | "active" | "archived" | undefined;
    }>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
