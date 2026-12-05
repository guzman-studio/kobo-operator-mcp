import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboDeleteSubmissionTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        submissionId: z.ZodUnion<[z.ZodString, z.ZodNumber]>;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        submissionId: string | number;
        projectUid?: string | undefined;
        confirmationToken?: string | undefined;
    }, {
        submissionId: string | number;
        projectUid?: string | undefined;
        confirmationToken?: string | undefined;
    }>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        submissionId: z.ZodUnion<[z.ZodString, z.ZodNumber]>;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        submissionId: string | number;
        projectUid?: string | undefined;
        confirmationToken?: string | undefined;
    }, {
        submissionId: string | number;
        projectUid?: string | undefined;
        confirmationToken?: string | undefined;
    }>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
