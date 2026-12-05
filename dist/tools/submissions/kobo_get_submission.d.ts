import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboGetSubmissionTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        submissionId: z.ZodUnion<readonly [z.ZodString, z.ZodNumber]>;
        fields: z.ZodOptional<z.ZodArray<z.ZodString>>;
    }, z.core.$strip>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        submissionId: z.ZodUnion<readonly [z.ZodString, z.ZodNumber]>;
        fields: z.ZodOptional<z.ZodArray<z.ZodString>>;
    }, z.core.$strip>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
