import { z } from "zod";
import type { ServerServices } from "../../services.js";
import type { KoboToolResult, ToolRuntimeContext } from "../../types.js";
import type { ProjectFieldSchema } from "../../types.js";
declare const inputSchema: z.ZodObject<{
    projectUid: z.ZodOptional<z.ZodString>;
    filePath: z.ZodString;
    sheet: z.ZodOptional<z.ZodString>;
    matchColumn: z.ZodString;
    matchField: z.ZodDefault<z.ZodString>;
    columnMap: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
    statusColumn: z.ZodOptional<z.ZodString>;
    setStatus: z.ZodOptional<z.ZodEnum<{
        approved: "approved";
        pending: "pending";
        not_approved: "not_approved";
    }>>;
    planId: z.ZodOptional<z.ZodString>;
    autoLabel: z.ZodDefault<z.ZodBoolean>;
    skipEmptyCells: z.ZodDefault<z.ZodBoolean>;
    allowMultiMatch: z.ZodDefault<z.ZodBoolean>;
    confirmationToken: z.ZodOptional<z.ZodString>;
    outputPath: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
type Input = z.infer<typeof inputSchema>;
export declare function coerceCell(field: ProjectFieldSchema | undefined, raw: string): {
    ok: true;
    value: string;
} | {
    ok: false;
    reason: string;
};
export declare function createKoboExcelUpdateTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        filePath: z.ZodString;
        sheet: z.ZodOptional<z.ZodString>;
        matchColumn: z.ZodString;
        matchField: z.ZodDefault<z.ZodString>;
        columnMap: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
        statusColumn: z.ZodOptional<z.ZodString>;
        setStatus: z.ZodOptional<z.ZodEnum<{
            approved: "approved";
            pending: "pending";
            not_approved: "not_approved";
        }>>;
        planId: z.ZodOptional<z.ZodString>;
        autoLabel: z.ZodDefault<z.ZodBoolean>;
        skipEmptyCells: z.ZodDefault<z.ZodBoolean>;
        allowMultiMatch: z.ZodDefault<z.ZodBoolean>;
        confirmationToken: z.ZodOptional<z.ZodString>;
        outputPath: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>;
    handler: (input: Input, context: ToolRuntimeContext) => Promise<KoboToolResult>;
};
export {};
