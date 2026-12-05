import { z } from "zod";
import type { ServerServices } from "../../services.js";
declare const inputSchema: z.ZodObject<{
    action: z.ZodEnum<{
        refresh: "refresh";
        link: "link";
        inspect: "inspect";
    }>;
    childProjectUid: z.ZodString;
    parentProjectUid: z.ZodOptional<z.ZodString>;
    externalName: z.ZodOptional<z.ZodString>;
    sharedFields: z.ZodOptional<z.ZodArray<z.ZodString>>;
    deployAfterRefresh: z.ZodDefault<z.ZodBoolean>;
    confirmationToken: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export declare function createKoboConnectProjectTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        action: z.ZodEnum<{
            refresh: "refresh";
            link: "link";
            inspect: "inspect";
        }>;
        childProjectUid: z.ZodString;
        parentProjectUid: z.ZodOptional<z.ZodString>;
        externalName: z.ZodOptional<z.ZodString>;
        sharedFields: z.ZodOptional<z.ZodArray<z.ZodString>>;
        deployAfterRefresh: z.ZodDefault<z.ZodBoolean>;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>;
    handler: (input: z.infer<typeof inputSchema>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
export {};
