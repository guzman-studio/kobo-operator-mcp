export type CaseMode = "title" | "upper" | "lower" | "keep";
export interface ValueGroup {
    canonical: string;
    variants: Array<{
        value: string;
        count: number;
    }>;
    total: number;
}
export declare function similarity(a: string, b: string): number;
export declare function applyCase(value: string, mode: CaseMode): string;
/**
 * Agrupa variantes de un mismo valor: mayúsculas/espacios/tildes distintos, errores de tecla (similitud >=
 * `threshold`) y, si `allowSubset`, nombres incompletos (todas las palabras de uno están en el otro).
 * La forma canónica es la variante más usada. No une valores con distinta cantidad de palabras salvo por
 * subconjunto, y no mezcla textos muy cortos por similitud.
 */
export declare function clusterValues(counts: Map<string, number>, options?: {
    threshold?: number;
    allowSubset?: boolean;
    caseMode?: CaseMode;
}): ValueGroup[];
