import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboCreateFormFileTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        file: z.ZodUnion<[z.ZodObject<{
            filePath: z.ZodString;
        }, "strip", z.ZodTypeAny, {
            filePath: string;
        }, {
            filePath: string;
        }>, z.ZodObject<{
            inlineBase64: z.ZodString;
            fileName: z.ZodString;
            mimeType: z.ZodString;
        }, "strip", z.ZodTypeAny, {
            fileName: string;
            mimeType: string;
            inlineBase64: string;
        }, {
            fileName: string;
            mimeType: string;
            inlineBase64: string;
        }>]>;
        fileType: z.ZodOptional<z.ZodEnum<["xlsx", "xls", "docx"]>>;
        projectUid: z.ZodOptional<z.ZodString>;
        deployAfterCreate: z.ZodDefault<z.ZodBoolean>;
    }, "strip", z.ZodTypeAny, {
        file: {
            filePath: string;
        } | {
            fileName: string;
            mimeType: string;
            inlineBase64: string;
        };
        deployAfterCreate: boolean;
        projectUid?: string | undefined;
        fileType?: "xlsx" | "xls" | "docx" | undefined;
    }, {
        file: {
            filePath: string;
        } | {
            fileName: string;
            mimeType: string;
            inlineBase64: string;
        };
        projectUid?: string | undefined;
        fileType?: "xlsx" | "xls" | "docx" | undefined;
        deployAfterCreate?: boolean | undefined;
    }>;
    handler: (input: z.infer<z.ZodObject<{
        file: z.ZodUnion<[z.ZodObject<{
            filePath: z.ZodString;
        }, "strip", z.ZodTypeAny, {
            filePath: string;
        }, {
            filePath: string;
        }>, z.ZodObject<{
            inlineBase64: z.ZodString;
            fileName: z.ZodString;
            mimeType: z.ZodString;
        }, "strip", z.ZodTypeAny, {
            fileName: string;
            mimeType: string;
            inlineBase64: string;
        }, {
            fileName: string;
            mimeType: string;
            inlineBase64: string;
        }>]>;
        fileType: z.ZodOptional<z.ZodEnum<["xlsx", "xls", "docx"]>>;
        projectUid: z.ZodOptional<z.ZodString>;
        deployAfterCreate: z.ZodDefault<z.ZodBoolean>;
    }, "strip", z.ZodTypeAny, {
        file: {
            filePath: string;
        } | {
            fileName: string;
            mimeType: string;
            inlineBase64: string;
        };
        deployAfterCreate: boolean;
        projectUid?: string | undefined;
        fileType?: "xlsx" | "xls" | "docx" | undefined;
    }, {
        file: {
            filePath: string;
        } | {
            fileName: string;
            mimeType: string;
            inlineBase64: string;
        };
        projectUid?: string | undefined;
        fileType?: "xlsx" | "xls" | "docx" | undefined;
        deployAfterCreate?: boolean | undefined;
    }>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
