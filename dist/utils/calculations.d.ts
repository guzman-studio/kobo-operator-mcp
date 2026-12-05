/**
 * Al reenviar un envío por OpenRosa, Kobo NO recalcula los campos `calculate` del formulario.
 * Esta utilidad indica cuáles dependen de los campos editados para avisar al usuario.
 */
export interface CalculationRow {
    name?: string;
    type?: string;
    calculation?: string;
}
/** Nombre de la pregunta a partir de una ruta como `grupo/repeticion[3]/campo`. */
export declare function fieldNameFromPath(path: string): string;
export declare function findDependentCalculations(rows: CalculationRow[], editedPaths: string[]): string[];
