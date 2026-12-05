import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboGetMediaFileTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        referenceUrl: z.ZodString;
        responseMode: z.ZodDefault<z.ZodEnum<{
            url: "url";
            inlineBase64: "inlineBase64";
        }>>;
        fileName: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>;
    handler: (input: z.infer<z.ZodObject<{
        referenceUrl: z.ZodString;
        responseMode: z.ZodDefault<z.ZodEnum<{
            url: "url";
            inlineBase64: "inlineBase64";
        }>>;
        fileName: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>) => Promise<import("../../types.js").KoboToolResult>;
};
