import { z } from "zod";
import type { KoboToolResult, ValidationReport } from "../types.js";
import type { ServerServices } from "../services.js";
export declare const toolFileInputSchema: z.ZodUnion<[z.ZodObject<{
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
export declare function toolDescription(spanish: string, english: string): string;
export declare function safeToolCall(services: ServerServices, execute: () => Promise<KoboToolResult>): Promise<KoboToolResult>;
export declare function resolveProjectUid(services: ServerServices, sessionId: string, providedProjectUid?: string): Promise<string>;
export declare function formatValidationReport(validation: ValidationReport): string;
