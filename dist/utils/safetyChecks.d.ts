export declare const MAX_BULK_RECORDS = 500;
/** Tope de registros por operación masiva: 500 por defecto; configurable con KOBO_MAX_BULK_RECORDS. */
export declare function getMaxBulkRecords(): number;
export declare function ensureBulkWithinLimit(affectedCount: number): void;
export declare function ensureRequiredString(value: unknown, label: string): string;
export declare function isCriticalField(fieldName: string): boolean;
