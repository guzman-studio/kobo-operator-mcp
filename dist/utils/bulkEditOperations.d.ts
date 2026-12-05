export type BulkStandardizeStrategy = "trim" | "collapse_spaces" | "lowercase" | "uppercase" | "titlecase" | "normalize_accents" | "map_values";
export type BulkCleanAction = "clear" | "trim_whitespace" | "collapse_spaces" | "mask_email" | "mask_phone";
export declare function applyStandardization(value: unknown, strategy: BulkStandardizeStrategy, valueMap?: Record<string, string>): unknown;
export declare function applyCleaning(value: unknown, action: BulkCleanAction): unknown;
