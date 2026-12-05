import type { DataDictionaryEntry, ProjectSchema } from "../types.js";
export declare function buildDataDictionaryEntries(schema: ProjectSchema): DataDictionaryEntry[];
export declare function dataDictionaryToMarkdown(schema: ProjectSchema, entries: DataDictionaryEntry[]): string;
export declare function dataDictionaryToCsv(entries: DataDictionaryEntry[]): Buffer;
