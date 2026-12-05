import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboValidateXlsformTool(services: ServerServices): {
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
    }, "strip", z.ZodTypeAny, {
        file: {
            filePath: string;
        } | {
            fileName: string;
            mimeType: string;
            inlineBase64: string;
        };
    }, {
        file: {
            filePath: string;
        } | {
            fileName: string;
            mimeType: string;
            inlineBase64: string;
        };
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
    }, "strip", z.ZodTypeAny, {
        file: {
            filePath: string;
        } | {
            fileName: string;
            mimeType: string;
            inlineBase64: string;
        };
    }, {
        file: {
            filePath: string;
        } | {
            fileName: string;
            mimeType: string;
            inlineBase64: string;
        };
    }>>) => Promise<import("../../types.js").KoboToolResult>;
};
