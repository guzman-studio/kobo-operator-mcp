import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboCreateFormFileTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        file: z.ZodUnion<readonly [z.ZodObject<{
            filePath: z.ZodString;
        }, z.core.$strip>, z.ZodObject<{
            inlineBase64: z.ZodString;
            fileName: z.ZodString;
            mimeType: z.ZodString;
        }, z.core.$strip>]>;
        fileType: z.ZodOptional<z.ZodEnum<{
            xlsx: "xlsx";
            xls: "xls";
            docx: "docx";
        }>>;
        projectUid: z.ZodOptional<z.ZodString>;
        deployAfterCreate: z.ZodDefault<z.ZodBoolean>;
    }, z.core.$strip>;
    handler: (input: z.infer<z.ZodObject<{
        file: z.ZodUnion<readonly [z.ZodObject<{
            filePath: z.ZodString;
        }, z.core.$strip>, z.ZodObject<{
            inlineBase64: z.ZodString;
            fileName: z.ZodString;
            mimeType: z.ZodString;
        }, z.core.$strip>]>;
        fileType: z.ZodOptional<z.ZodEnum<{
            xlsx: "xlsx";
            xls: "xls";
            docx: "docx";
        }>>;
        projectUid: z.ZodOptional<z.ZodString>;
        deployAfterCreate: z.ZodDefault<z.ZodBoolean>;
    }, z.core.$strip>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
