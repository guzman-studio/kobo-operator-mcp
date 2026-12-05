export declare const MAX_BULK_RECORDS = 500;
export declare function ensureBulkWithinLimit(affectedCount: number): void;
export declare function ensureRequiredString(value: unknown, label: string): string;
export declare function isCriticalField(fieldName: string): boolean;
