import { z } from "zod";
import type { ServerServices } from "../../services.js";
import type { KoboToolResult, ToolRuntimeContext } from "../../types.js";
declare const inputSchema: z.ZodObject<{
    a: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        filePath: z.ZodOptional<z.ZodString>;
        sheet: z.ZodOptional<z.ZodString>;
        label: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>;
    b: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        filePath: z.ZodOptional<z.ZodString>;
        sheet: z.ZodOptional<z.ZodString>;
        label: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>;
    keyA: z.ZodOptional<z.ZodArray<z.ZodString>>;
    keyB: z.ZodOptional<z.ZodArray<z.ZodString>>;
    confirm: z.ZodOptional<z.ZodArray<z.ZodObject<{
        a: z.ZodString;
        b: z.ZodString;
    }, z.core.$strip>>>;
    sameThreshold: z.ZodDefault<z.ZodNumber>;
    outputPath: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
type Input = z.infer<typeof inputSchema>;
export declare function createKoboCompareDatasetsTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        a: z.ZodObject<{
            projectUid: z.ZodOptional<z.ZodString>;
            filePath: z.ZodOptional<z.ZodString>;
            sheet: z.ZodOptional<z.ZodString>;
            label: z.ZodOptional<z.ZodString>;
        }, z.core.$strip>;
        b: z.ZodObject<{
            projectUid: z.ZodOptional<z.ZodString>;
            filePath: z.ZodOptional<z.ZodString>;
            sheet: z.ZodOptional<z.ZodString>;
            label: z.ZodOptional<z.ZodString>;
        }, z.core.$strip>;
        keyA: z.ZodOptional<z.ZodArray<z.ZodString>>;
        keyB: z.ZodOptional<z.ZodArray<z.ZodString>>;
        confirm: z.ZodOptional<z.ZodArray<z.ZodObject<{
            a: z.ZodString;
            b: z.ZodString;
        }, z.core.$strip>>>;
        sameThreshold: z.ZodDefault<z.ZodNumber>;
        outputPath: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>;
    handler: (input: Input, context: ToolRuntimeContext) => Promise<KoboToolResult>;
};
export {};
