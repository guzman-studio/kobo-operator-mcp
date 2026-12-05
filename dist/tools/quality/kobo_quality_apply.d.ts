import { z } from "zod";
import type { ServerServices } from "../../services.js";
import type { KoboToolResult, ToolRuntimeContext } from "../../types.js";
declare const inputSchema: z.ZodObject<{
    planId: z.ZodString;
    actions: z.ZodOptional<z.ZodArray<z.ZodEnum<{
        hold: "hold";
        fix: "fix";
        approve: "approve";
        not_approve: "not_approve";
    }>>>;
    allowDowngrade: z.ZodDefault<z.ZodBoolean>;
    confirmationToken: z.ZodOptional<z.ZodString>;
    outputPath: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export declare function createKoboQualityApplyTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        planId: z.ZodString;
        actions: z.ZodOptional<z.ZodArray<z.ZodEnum<{
            hold: "hold";
            fix: "fix";
            approve: "approve";
            not_approve: "not_approve";
        }>>>;
        allowDowngrade: z.ZodDefault<z.ZodBoolean>;
        confirmationToken: z.ZodOptional<z.ZodString>;
        outputPath: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>;
    handler: (input: z.infer<typeof inputSchema>, context: ToolRuntimeContext) => Promise<KoboToolResult>;
};
export {};
