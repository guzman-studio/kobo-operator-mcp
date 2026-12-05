import { z } from "zod";
import type { ServerServices } from "../../services.js";
declare const inputSchema: z.ZodObject<{
    projectUid: z.ZodOptional<z.ZodString>;
    file: z.ZodUnion<readonly [z.ZodObject<{
        filePath: z.ZodString;
    }, z.core.$strip>, z.ZodObject<{
        inlineBase64: z.ZodString;
        fileName: z.ZodString;
        mimeType: z.ZodString;
    }, z.core.$strip>]>;
    matchBy: z.ZodArray<z.ZodString>;
    confirmationToken: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export declare function createKoboBulkUpsertTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        file: z.ZodUnion<readonly [z.ZodObject<{
            filePath: z.ZodString;
        }, z.core.$strip>, z.ZodObject<{
            inlineBase64: z.ZodString;
            fileName: z.ZodString;
            mimeType: z.ZodString;
        }, z.core.$strip>]>;
        matchBy: z.ZodArray<z.ZodString>;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>;
    handler: (input: z.infer<typeof inputSchema>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
export {};
