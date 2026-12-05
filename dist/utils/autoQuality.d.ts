import type { KoboSubmission, ProjectSchema } from "../types.js";
import { type AutoReport, type FieldResolver, type QualityAnalysis, type QualityPlan, type WorkingRecord } from "./qualityEngine.js";
export declare function mode<T>(items: T[]): {
    value: T;
    share: number;
} | undefined;
interface IdentifierShape {
    length: number;
    template?: string;
    distinctRatio: number;
}
/**
 * Un campo es identificador por la FORMA de sus datos, no por su nombre: casi todos los valores
 * distintos, sin espacios, longitud y mezcla de dígitos/letras homogéneas. Sirve igual para un
 * DNI, un código de registro, un folio alfanumérico o un número de beneficiario.
 */
export declare function detectIdentifier(values: string[]): IdentifierShape | undefined;
export declare function runAutoChecks(working: WorkingRecord[], resolver: FieldResolver, schema?: ProjectSchema, auditOptions?: {
    ignore?: Set<string>;
    explicitKeys?: Set<string>;
    report?: AutoReport;
}): Map<string, {
    duplicateOf: string;
    confirmed: boolean;
}>;
/**
 * Análisis completo guiado por los datos. Las reglas, la identidad y las tablas maestras del plan son
 * opcionales y, cuando existen, mandan sobre lo inferido.
 */
export declare function analyzeWithAuto(records: KoboSubmission[], plan: QualityPlan, schema?: ProjectSchema): QualityAnalysis;
export {};
