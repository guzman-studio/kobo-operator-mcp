import type { KoboSubmission } from "../types.js";
import { type FieldResolver } from "./qualityEngine.js";
export type FilterOp = "eq" | "neq" | "in" | "not_in" | "empty" | "not_empty" | "gt" | "gte" | "lt" | "lte" | "between" | "contains" | "regex";
export interface FilterSpec {
    field: string;
    op: FilterOp;
    value?: unknown;
    /** Nombre legible del criterio en la cascada (por defecto se construye solo). */
    label?: string;
}
export declare function describeFilter(spec: FilterSpec): string;
export declare function recordValue(record: KoboSubmission, key: string): string;
export declare function matchesFilter(record: KoboSubmission, key: string, spec: FilterSpec): boolean;
export interface FilterStep {
    label: string;
    before: number;
    after: number;
    excludedIds: string[];
}
/** Aplica filtros en cascada registrando exactamente qué registros sale en cada criterio. */
export declare function applyFiltersWithTrace(records: KoboSubmission[], filters: FilterSpec[], resolver: FieldResolver): {
    kept: KoboSubmission[];
    steps: FilterStep[];
    unresolved: string[];
};
