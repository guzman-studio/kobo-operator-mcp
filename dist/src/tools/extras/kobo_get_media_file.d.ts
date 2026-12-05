import { z } from "zod";
import type { ServerServices } from "../../services.js";
export declare function createKoboGetMediaFileTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        referenceUrl: z.ZodString;
        responseMode: z.ZodDefault<z.ZodEnum<["url", "inlineBase64"]>>;
        fileName: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        referenceUrl: string;
        responseMode: "url" | "inlineBase64";
        fileName?: string | undefined;
    }, {
        referenceUrl: string;
        fileName?: string | undefined;
        responseMode?: "url" | "inlineBase64" | undefined;
    }>;
    handler: (input: z.infer<z.ZodObject<{
        referenceUrl: z.ZodString;
        responseMode: z.ZodDefault<z.ZodEnum<["url", "inlineBase64"]>>;
        fileName: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        referenceUrl: string;
        responseMode: "url" | "inlineBase64";
        fileName?: string | undefined;
    }, {
        referenceUrl: string;
        fileName?: string | undefined;
        responseMode?: "url" | "inlineBase64" | undefined;
    }>>) => Promise<import("../../types.js").KoboToolResult>;
};
