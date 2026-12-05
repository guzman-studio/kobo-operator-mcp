import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboRevokePermissionTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        username: z.ZodString;
        permissions: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
        skipConfirmation: z.ZodDefault<z.ZodBoolean>;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        username: string;
        skipConfirmation: boolean;
        projectUid?: string | undefined;
        permissions?: string[] | undefined;
        confirmationToken?: string | undefined;
    }, {
        username: string;
        projectUid?: string | undefined;
        permissions?: string[] | undefined;
        confirmationToken?: string | undefined;
        skipConfirmation?: boolean | undefined;
    }>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        username: z.ZodString;
        permissions: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
        skipConfirmation: z.ZodDefault<z.ZodBoolean>;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        username: string;
        skipConfirmation: boolean;
        projectUid?: string | undefined;
        permissions?: string[] | undefined;
        confirmationToken?: string | undefined;
    }, {
        username: string;
        projectUid?: string | undefined;
        permissions?: string[] | undefined;
        confirmationToken?: string | undefined;
        skipConfirmation?: boolean | undefined;
    }>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
