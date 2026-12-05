import type { KoboSubmission } from "../types.js";
import { type QualityAnalysis } from "./qualityEngine.js";
type Row = Record<string, string | number>;
export interface WorkbookOptions {
    projectLabel: string;
    /** Campos del formulario que se muestran como columnas de identificación en cada hoja. */
    displayFields?: string[];
    /** Resultado de la ejecución (si ya se aplicó) para anexar una hoja de auditoría. */
    executionLog?: Row[];
    /** Hojas adicionales (p. ej. hallazgos por regla, cambios desde la corrida anterior). */
    extraSheets?: Array<[string, Row[]]>;
}
export declare function buildQualityWorkbook(analysis: QualityAnalysis, records: KoboSubmission[], options: WorkbookOptions): Buffer;
export declare function readTabularFile(buffer: Buffer, sheetName?: string): {
    rows: Array<Record<string, unknown>>;
    columns: string[];
    sheet: string;
};
/** Libro simple: una hoja por clave, con anchos y filtros; hojas vacías conservan su encabezado. */
export declare function sheetsToBuffer(sheets: Array<[string, Array<Record<string, unknown>>, string[]?]>): Buffer;
export {};
