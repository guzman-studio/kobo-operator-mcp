import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboListSubmissionMediaTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        submissionId: z.ZodUnion<[z.ZodString, z.ZodNumber]>;
    }, "strip", z.ZodTypeAny, {
        submissionId: string | number;
        projectUid?: string | undefined;
    }, {
        submissionId: string | number;
        projectUid?: string | undefined;
    }>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        submissionId: z.ZodUnion<[z.ZodString, z.ZodNumber]>;
    }, "strip", z.ZodTypeAny, {
        submissionId: string | number;
        projectUid?: string | undefined;
    }, {
        submissionId: string | number;
        projectUid?: string | undefined;
    }>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
