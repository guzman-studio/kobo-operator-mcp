import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboBulkEditTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        filter: z.ZodRecord<z.ZodString, z.ZodUnknown>;
        changes: z.ZodRecord<z.ZodString, z.ZodUnknown>;
        skipConfirmation: z.ZodDefault<z.ZodBoolean>;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        filter: Record<string, unknown>;
        skipConfirmation: boolean;
        changes: Record<string, unknown>;
        projectUid?: string | undefined;
        confirmationToken?: string | undefined;
    }, {
        filter: Record<string, unknown>;
        changes: Record<string, unknown>;
        projectUid?: string | undefined;
        confirmationToken?: string | undefined;
        skipConfirmation?: boolean | undefined;
    }>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        filter: z.ZodRecord<z.ZodString, z.ZodUnknown>;
        changes: z.ZodRecord<z.ZodString, z.ZodUnknown>;
        skipConfirmation: z.ZodDefault<z.ZodBoolean>;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        filter: Record<string, unknown>;
        skipConfirmation: boolean;
        changes: Record<string, unknown>;
        projectUid?: string | undefined;
        confirmationToken?: string | undefined;
    }, {
        filter: Record<string, unknown>;
        changes: Record<string, unknown>;
        projectUid?: string | undefined;
        confirmationToken?: string | undefined;
        skipConfirmation?: boolean | undefined;
    }>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
