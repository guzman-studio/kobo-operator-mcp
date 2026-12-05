import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboEditSubmissionTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        submissionId: z.ZodUnion<[z.ZodString, z.ZodNumber]>;
        changes: z.ZodDefault<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
        skipConfirmation: z.ZodDefault<z.ZodBoolean>;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        submissionId: string | number;
        skipConfirmation: boolean;
        changes: Record<string, unknown>;
        projectUid?: string | undefined;
        confirmationToken?: string | undefined;
    }, {
        submissionId: string | number;
        projectUid?: string | undefined;
        confirmationToken?: string | undefined;
        skipConfirmation?: boolean | undefined;
        changes?: Record<string, unknown> | undefined;
    }>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        submissionId: z.ZodUnion<[z.ZodString, z.ZodNumber]>;
        changes: z.ZodDefault<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
        skipConfirmation: z.ZodDefault<z.ZodBoolean>;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        submissionId: string | number;
        skipConfirmation: boolean;
        changes: Record<string, unknown>;
        projectUid?: string | undefined;
        confirmationToken?: string | undefined;
    }, {
        submissionId: string | number;
        projectUid?: string | undefined;
        confirmationToken?: string | undefined;
        skipConfirmation?: boolean | undefined;
        changes?: Record<string, unknown> | undefined;
    }>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
