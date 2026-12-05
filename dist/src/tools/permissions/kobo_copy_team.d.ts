import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboCopyTeamTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        sourceProjectUid: z.ZodString;
        targetProjectUid: z.ZodString;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        sourceProjectUid: string;
        targetProjectUid: string;
        confirmationToken?: string | undefined;
    }, {
        sourceProjectUid: string;
        targetProjectUid: string;
        confirmationToken?: string | undefined;
    }>;
    handler: (input: z.infer<z.ZodObject<{
        sourceProjectUid: z.ZodString;
        targetProjectUid: z.ZodString;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        sourceProjectUid: string;
        targetProjectUid: string;
        confirmationToken?: string | undefined;
    }, {
        sourceProjectUid: string;
        targetProjectUid: string;
        confirmationToken?: string | undefined;
    }>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
