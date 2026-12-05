import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboTransferOwnershipTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodString;
        newOwnerUsername: z.ZodString;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        projectUid: string;
        newOwnerUsername: string;
        confirmationToken?: string | undefined;
    }, {
        projectUid: string;
        newOwnerUsername: string;
        confirmationToken?: string | undefined;
    }>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodString;
        newOwnerUsername: z.ZodString;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        projectUid: string;
        newOwnerUsername: string;
        confirmationToken?: string | undefined;
    }, {
        projectUid: string;
        newOwnerUsername: string;
        confirmationToken?: string | undefined;
    }>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
