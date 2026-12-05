import type { ServerServices } from "../../services.js";
export declare function createKoboBulkPreviewFileTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: import("zod").ZodObject<{
        projectUid: import("zod").ZodOptional<import("zod").ZodString>;
        file: import("zod").ZodUnion<readonly [import("zod").ZodObject<{
            filePath: import("zod").ZodString;
        }, import("zod/v4/core").$strip>, import("zod").ZodObject<{
            inlineBase64: import("zod").ZodString;
            fileName: import("zod").ZodString;
            mimeType: import("zod").ZodString;
        }, import("zod/v4/core").$strip>]>;
    }, import("zod/v4/core").$strip>;
    handler: (input: any, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
