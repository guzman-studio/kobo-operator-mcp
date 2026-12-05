import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboBulkResultReportTool(services: ServerServices): {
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
        matchBy: z.ZodOptional<z.ZodArray<z.ZodString>>;
        format: z.ZodDefault<z.ZodEnum<{
            csv: "csv";
            json: "json";
        }>>;
    }, z.core.$strip>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        file: z.ZodUnion<readonly [z.ZodObject<{
            filePath: z.ZodString;
        }, z.core.$strip>, z.ZodObject<{
            inlineBase64: z.ZodString;
            fileName: z.ZodString;
            mimeType: z.ZodString;
        }, z.core.$strip>]>;
        matchBy: z.ZodOptional<z.ZodArray<z.ZodString>>;
        format: z.ZodDefault<z.ZodEnum<{
            csv: "csv";
            json: "json";
        }>>;
    }, z.core.$strip>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
