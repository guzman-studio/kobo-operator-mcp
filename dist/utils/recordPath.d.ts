/**
 * Acceso a valores de un envío de Kobo (JSON plano con rutas `grupo/subgrupo/campo`; las repeticiones son
 * arreglos bajo la ruta de la repetición y sus filas usan rutas completas).
 *
 * Sintaxis de ruta:
 *   grupo/campo                       valor simple
 *   grupo/rep[3]/campo                tercera repetición (posición)
 *   grupo/rep[@clave=ABC]/campo       repetición cuyo hijo `clave` vale `ABC` (no cambia si se retiran filas)
 *   grupo/rep[*]/campo                (solo para reglas/expansión) todas las repeticiones
 */
export interface PathSegment {
    name: string;
    index?: number;
    key?: {
        field: string;
        value: string;
    };
    all?: boolean;
}
export declare function parsePath(path: string): PathSegment[];
type Row = Record<string, unknown>;
/** Valor (texto) de una ruta con posición o clave; undefined si no existe. */
export declare function getRecordValue(record: Row, path: string): string | undefined;
/**
 * Expande una ruta con `[*]` en todas las rutas concretas con posición (`rep[1]`, `rep[2]`…)
 * junto con su valor. Sin `[*]` devuelve la propia ruta.
 */
export declare function expandPath(record: Row, path: string): Array<{
    path: string;
    value: string | undefined;
}>;
/** Cantidad de filas de una repetición (0 si no existe). */
export declare function repeatLength(record: Row, repeatPath: string): number;
/** ¿Existen todas las repeticiones que la ruta nombra por posición o por clave? (sin mirar el campo final) */
export declare function hasRepeatRows(record: Row, path: string): boolean;
export {};
