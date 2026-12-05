import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboBulkDeleteTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        filter: z.ZodRecord<z.ZodString, z.ZodUnknown>;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        filter: Record<string, unknown>;
        projectUid?: string | undefined;
        confirmationToken?: string | undefined;
    }, {
        filter: Record<string, unknown>;
        projectUid?: string | undefined;
        confirmationToken?: string | undefined;
    }>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        filter: z.ZodRecord<z.ZodString, z.ZodUnknown>;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        filter: Record<string, unknown>;
        projectUid?: string | undefined;
        confirmationToken?: string | undefined;
    }, {
        filter: Record<string, unknown>;
        projectUid?: string | undefined;
        confirmationToken?: string | undefined;
    }>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
