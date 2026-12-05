import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboReplaceFormTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        file: z.ZodOptional<z.ZodUnion<readonly [z.ZodObject<{
            filePath: z.ZodString;
        }, z.core.$strip>, z.ZodObject<{
            inlineBase64: z.ZodString;
            fileName: z.ZodString;
            mimeType: z.ZodString;
        }, z.core.$strip>]>>;
        description: z.ZodOptional<z.ZodString>;
        fileType: z.ZodOptional<z.ZodEnum<{
            xlsx: "xlsx";
            xls: "xls";
            docx: "docx";
        }>>;
        language: z.ZodDefault<z.ZodString>;
        projectUid: z.ZodOptional<z.ZodString>;
        deployAfterReplace: z.ZodDefault<z.ZodBoolean>;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>;
    handler: (input: any, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
