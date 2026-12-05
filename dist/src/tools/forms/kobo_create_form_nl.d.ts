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
    }, "strip", z.ZodTypeAny, {
        description: string;
        deployAfterCreate: boolean;
        language: string;
        projectUid?: string | undefined;
    }, {
        description: string;
        projectUid?: string | undefined;
        deployAfterCreate?: boolean | undefined;
        language?: string | undefined;
    }>;
    handler: (input: z.infer<z.ZodObject<{
        description: z.ZodString;
        projectUid: z.ZodOptional<z.ZodString>;
        deployAfterCreate: z.ZodDefault<z.ZodBoolean>;
        language: z.ZodDefault<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        description: string;
        deployAfterCreate: boolean;
        language: string;
        projectUid?: string | undefined;
    }, {
        description: string;
        projectUid?: string | undefined;
        deployAfterCreate?: boolean | undefined;
        language?: string | undefined;
    }>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
