import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboListProjectsTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        status: z.ZodDefault<z.ZodEnum<["active", "archived", "all"]>>;
        search: z.ZodOptional<z.ZodString>;
        limit: z.ZodDefault<z.ZodNumber>;
    }, "strip", z.ZodTypeAny, {
        status: "all" | "active" | "archived";
        limit: number;
        search?: string | undefined;
    }, {
        status?: "all" | "active" | "archived" | undefined;
        limit?: number | undefined;
        search?: string | undefined;
    }>;
    handler: (input: z.infer<z.ZodObject<{
        status: z.ZodDefault<z.ZodEnum<["active", "archived", "all"]>>;
        search: z.ZodOptional<z.ZodString>;
        limit: z.ZodDefault<z.ZodNumber>;
    }, "strip", z.ZodTypeAny, {
        status: "all" | "active" | "archived";
        limit: number;
        search?: string | undefined;
    }, {
        status?: "all" | "active" | "archived" | undefined;
        limit?: number | undefined;
        search?: string | undefined;
    }>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
