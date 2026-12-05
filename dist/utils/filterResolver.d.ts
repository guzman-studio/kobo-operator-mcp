import type { ProjectFieldSchema } from "../types.js";
/** Ruta completa de un campo tal como aparece en los envíos (grupo/subgrupo/nombre). */
export declare function fieldXpath(field: ProjectFieldSchema): string;
export interface NameResolution {
    /** Nombre corto o ruta tal como lo escribió quien llama → ruta completa usada en la consulta. */
    resolved: Record<string, string>;
    /** Nombres cortos que existen en varios grupos: hay que indicar la ruta completa. */
    ambiguous: Record<string, string[]>;
}
/**
 * Traduce nombres cortos de pregunta ("idficha") a su ruta completa ("g_ident/idficha").
 * Las rutas con "/", los campos de sistema (_id, _submission_time…) y los nombres que no existen se dejan igual.
 */
export declare function resolveFieldNames(names: string[], fields: ProjectFieldSchema[]): NameResolution;
/**
 * Convierte el valor de un filtro a una condición de consulta:
 * - texto → igualdad exacta; número → igualdad como número o como texto
 * - lista → cualquiera de los valores
 * - objeto con contains/startsWith/in/ne/gt/gte/lt/lte/exists/regex → operador equivalente
 * - objeto que ya trae operadores ($regex, $in…) → se deja tal cual
 */
export declare function expandFilterValue(value: unknown): unknown;
export interface ExpandedFilters {
    filters?: Record<string, unknown>;
    resolution: NameResolution;
}
export declare function expandFilters(filters: Record<string, unknown> | undefined, fields: ProjectFieldSchema[]): ExpandedFilters;
/** Texto para avisar de nombres ambiguos; vacío si no hay ninguno. */
export declare function describeAmbiguity(ambiguous: Record<string, string[]>): string;
