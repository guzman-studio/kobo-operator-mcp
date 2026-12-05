import { z } from "zod";
import type { ServerServices } from "../../services.js";
import type { ProjectSchema, ValidationReport, XLSFormJSON } from "../../types.js";
export declare const formSourceSchema: z.ZodObject<{
    file: z.ZodOptional<z.ZodUnion<readonly [z.ZodObject<{
        filePath: z.ZodString;
    }, z.core.$strip>, z.ZodObject<{
        inlineBase64: z.ZodString;
        fileName: z.ZodString;
        mimeType: z.ZodString;
    }, z.core.$strip>]>>;
    description: z.ZodOptional<z.ZodString>;
    fileType: z.ZodOptional<z.ZodEnum<{
        xlsx: "xlsx";
        xls: "xls";
        docx: "docx";
    }>>;
    language: z.ZodDefault<z.ZodString>;
}, z.core.$strip>;
export interface CandidateFormSpec {
    form: XLSFormJSON;
    validation: ValidationReport;
    xlsxBuffer: Buffer;
    schema: ProjectSchema;
    sourceLabel: string;
}
export declare function assertValidFormSource(input: z.infer<typeof formSourceSchema>): void;
export declare function loadCandidateFormSpec(services: ServerServices, input: z.infer<typeof formSourceSchema>): Promise<CandidateFormSpec>;
export declare function diffSchemas(current: ProjectSchema, candidate: ProjectSchema): {
    addedFields: string[];
    removedFields: string[];
    changedFields: Array<{
        field: string;
        changes: string[];
    }>;
    titleChanged: boolean;
};
