import { z } from "zod";
import type { ServerServices } from "../../services.js";
import type { KoboToolResult, ToolRuntimeContext } from "../../types.js";
declare const inputSchema: z.ZodObject<{
    projectUid: z.ZodOptional<z.ZodString>;
    pairs: z.ZodOptional<z.ZodArray<z.ZodObject<{
        source: z.ZodString;
        target: z.ZodString;
        fields: z.ZodOptional<z.ZodArray<z.ZodString>>;
    }, z.core.$strip>>>;
    matchField: z.ZodDefault<z.ZodString>;
    instructions: z.ZodOptional<z.ZodObject<{
        filePath: z.ZodString;
        sheet: z.ZodOptional<z.ZodString>;
        sourceColumn: z.ZodString;
        targetColumn: z.ZodString;
        fieldColumn: z.ZodOptional<z.ZodString>;
        targetFieldColumn: z.ZodOptional<z.ZodString>;
        overwriteColumn: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>;
    autoPair: z.ZodOptional<z.ZodObject<{
        keyFields: z.ZodOptional<z.ZodArray<z.ZodString>>;
        keep: z.ZodDefault<z.ZodEnum<{
            most_complete: "most_complete";
            oldest: "oldest";
            newest: "newest";
        }>>;
    }, z.core.$strip>>;
    fields: z.ZodOptional<z.ZodArray<z.ZodString>>;
    exclude: z.ZodOptional<z.ZodArray<z.ZodString>>;
    fieldMap: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
    overwrite: z.ZodDefault<z.ZodBoolean>;
    includeMedia: z.ZodDefault<z.ZodBoolean>;
    targetStatus: z.ZodOptional<z.ZodEnum<{
        approved: "approved";
        pending: "pending";
        not_approved: "not_approved";
    }>>;
    sourceStatus: z.ZodOptional<z.ZodEnum<{
        approved: "approved";
        pending: "pending";
        not_approved: "not_approved";
    }>>;
    autoLabel: z.ZodDefault<z.ZodBoolean>;
    confirmationToken: z.ZodOptional<z.ZodString>;
    outputPath: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
type Input = z.infer<typeof inputSchema>;
export declare function createKoboCopyBetweenSubmissionsTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        pairs: z.ZodOptional<z.ZodArray<z.ZodObject<{
            source: z.ZodString;
            target: z.ZodString;
            fields: z.ZodOptional<z.ZodArray<z.ZodString>>;
        }, z.core.$strip>>>;
        matchField: z.ZodDefault<z.ZodString>;
        instructions: z.ZodOptional<z.ZodObject<{
            filePath: z.ZodString;
            sheet: z.ZodOptional<z.ZodString>;
            sourceColumn: z.ZodString;
            targetColumn: z.ZodString;
            fieldColumn: z.ZodOptional<z.ZodString>;
            targetFieldColumn: z.ZodOptional<z.ZodString>;
            overwriteColumn: z.ZodOptional<z.ZodString>;
        }, z.core.$strip>>;
        autoPair: z.ZodOptional<z.ZodObject<{
            keyFields: z.ZodOptional<z.ZodArray<z.ZodString>>;
            keep: z.ZodDefault<z.ZodEnum<{
                most_complete: "most_complete";
                oldest: "oldest";
                newest: "newest";
            }>>;
        }, z.core.$strip>>;
        fields: z.ZodOptional<z.ZodArray<z.ZodString>>;
        exclude: z.ZodOptional<z.ZodArray<z.ZodString>>;
        fieldMap: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
        overwrite: z.ZodDefault<z.ZodBoolean>;
        includeMedia: z.ZodDefault<z.ZodBoolean>;
        targetStatus: z.ZodOptional<z.ZodEnum<{
            approved: "approved";
            pending: "pending";
            not_approved: "not_approved";
        }>>;
        sourceStatus: z.ZodOptional<z.ZodEnum<{
            approved: "approved";
            pending: "pending";
            not_approved: "not_approved";
        }>>;
        autoLabel: z.ZodDefault<z.ZodBoolean>;
        confirmationToken: z.ZodOptional<z.ZodString>;
        outputPath: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>;
    handler: (input: Input, context: ToolRuntimeContext) => Promise<KoboToolResult>;
};
export {};
