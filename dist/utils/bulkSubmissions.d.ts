import type { BulkFileAnalysis, ProjectSchema } from "../types.js";
interface ParsedRepeatSheet {
    sheetName: string;
    columns: string[];
    rows: Array<Record<string, unknown>>;
}
interface ParsedTabularFile {
    columns: string[];
    rows: Array<Record<string, unknown>>;
    sourceFormat: "xlsx" | "csv" | "json";
    repeatSheets?: ParsedRepeatSheet[];
}
export declare function parseTabularRecords(buffer: Buffer, fileName: string, mimeType: string): ParsedTabularFile;
export declare function analyzeBulkRecords(schema: ProjectSchema, parsedFile: ParsedTabularFile, fileName: string, buffer: Buffer): BulkFileAnalysis;
export declare function createTemplateWorkbook(schema: ProjectSchema): Buffer;
export declare function createTemplateCsv(schema: ProjectSchema): Buffer;
export declare function describeLocalizedText(value: unknown): {
    text: string;
    byLanguage?: Record<string, string>;
};
export {};
