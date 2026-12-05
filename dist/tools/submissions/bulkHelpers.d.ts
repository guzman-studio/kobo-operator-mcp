import { z } from "zod";
import type { ServerServices } from "../../services.js";
import type { BulkFileAnalysis } from "../../types.js";
export declare const bulkFileInputSchema: z.ZodObject<{
    projectUid: z.ZodOptional<z.ZodString>;
    file: z.ZodUnion<readonly [z.ZodObject<{
        filePath: z.ZodString;
    }, z.core.$strip>, z.ZodObject<{
        inlineBase64: z.ZodString;
        fileName: z.ZodString;
        mimeType: z.ZodString;
    }, z.core.$strip>]>;
}, z.core.$strip>;
export declare function loadBulkAnalysis(services: ServerServices, sessionId: string, input: z.infer<typeof bulkFileInputSchema>): Promise<{
    projectUid: string;
    analysis: BulkFileAnalysis;
}>;
export declare function ensureMatchByPresent(analysis: BulkFileAnalysis, matchBy: string[]): void;
