import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboGetProjectLogsTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        filterAction: z.ZodOptional<z.ZodEnum<["project", "form", "data", "permissions"]>>;
        limit: z.ZodDefault<z.ZodNumber>;
    }, "strip", z.ZodTypeAny, {
        limit: number;
        projectUid?: string | undefined;
        filterAction?: "data" | "project" | "form" | "permissions" | undefined;
    }, {
        projectUid?: string | undefined;
        limit?: number | undefined;
        filterAction?: "data" | "project" | "form" | "permissions" | undefined;
    }>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        filterAction: z.ZodOptional<z.ZodEnum<["project", "form", "data", "permissions"]>>;
        limit: z.ZodDefault<z.ZodNumber>;
    }, "strip", z.ZodTypeAny, {
        limit: number;
        projectUid?: string | undefined;
        filterAction?: "data" | "project" | "form" | "permissions" | undefined;
    }, {
        projectUid?: string | undefined;
        limit?: number | undefined;
        filterAction?: "data" | "project" | "form" | "permissions" | undefined;
    }>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
