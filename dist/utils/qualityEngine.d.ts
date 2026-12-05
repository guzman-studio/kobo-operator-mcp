import type { KoboSubmission } from "../types.js";
/**
 * Motor de calidad guiado por reglas del usuario.
 *
 * No asume nombres de campo, palabras clave ni umbrales: todo lo que se evalúa llega en el
 * `QualityPlan`. El resultado separa cada registro en un único bucket:
 *   aprobar          → 100% correcto, se aprueba tal cual
 *   corregir         → todos sus problemas tienen corrección segura; se edita y se re-evalúa
 *   revision_manual  → hay problemas sin corrección segura (queda "En espera")
 *   no_aprobar       → falla una regla marcada como bloqueante (queda "No aprobado")
 *   duplicado        → duplicado confirmado de otro registro (queda No aprobado; nunca se borra)
 */
export type Bucket = "aprobar" | "corregir" | "revision_manual" | "no_aprobar" | "duplicado";
export type Confidence = "alta" | "media" | "baja";
export type OnFail = "hold" | "not_approved";
export type Normalizer = "trim" | "collapse_spaces" | "digits_only" | "remove_separators" | "uppercase" | "lowercase" | "strip_accents" | "title_case";
export type QualityRule = {
    kind: "required";
    field: string;
    onFail?: OnFail;
    note?: string;
} | {
    kind: "format";
    field: string;
    /** Se aplican en orden; si cambian el valor se propone una corrección de confianza alta. */
    normalize?: Normalizer[];
    /** Expresión regular que debe cumplir el valor ya normalizado. */
    pattern?: string;
    length?: {
        min?: number;
        max?: number;
    };
    onFail?: OnFail;
    note?: string;
} | {
    kind: "allowed";
    field: string;
    values: string[];
    /** Valores equivalentes (alias → valor canónico) para corregir con confianza alta. */
    aliases?: Record<string, string>;
    onFail?: OnFail;
} | {
    kind: "range";
    field: string;
    min?: number | string;
    max?: number | string;
    onFail?: OnFail;
} | {
    kind: "date_order";
    before: string;
    after: string;
    onFail?: OnFail;
} | {
    kind: "regex_replace";
    field: string;
    /** Corrección explícita pedida por el usuario: reemplaza `pattern` por `replacement`. */
    pattern: string;
    replacement: string;
    flags?: string;
} | {
    kind: "set_value";
    field: string;
    /** Corrección explícita pedida por el usuario: fija el valor cuando `when` se cumple. */
    value: string | number | boolean;
    when?: {
        field: string;
        equals?: string;
        isEmpty?: boolean;
    };
};
export interface IdentityConfig {
    /** Campos que forman el identificador único (p. ej. documento de identidad). */
    keyFields: string[];
    /** Campos que deben coincidir para considerar que dos registros son la misma persona. */
    confirmFields?: string[];
    /** Si dos registros repiten la clave, cuál conservar. */
    keep?: "most_complete" | "earliest" | "latest";
    /** Similitud mínima (0-1) para dar por iguales los campos de confirmación. */
    sameThreshold?: number;
    /** Detecta registros con los mismos `confirmFields` pero clave distinta (clave mal digitada). */
    flagSameConfirmDifferentKey?: boolean;
}
export interface ReferenceConfig {
    /** Tabla maestra (p. ej. la lista oficial de seleccionados) ya cargada en memoria. */
    rows: Array<Record<string, unknown>>;
    name?: string;
    /** Columna de la tabla maestra que identifica a la persona/hogar. */
    keyColumn: string;
    /** Campo del formulario que debe coincidir con `keyColumn`. */
    recordKeyField: string;
    /** Campos a contrastar contra la maestra. */
    compare: Array<{
        recordField: string;
        referenceColumn: string;
        /** `name` usa similitud tolerante a tildes/orden; `exact` exige igualdad normalizada. */
        mode?: "name" | "exact";
        /** Si true, ante discrepancia leve se propone corregir al valor de la maestra. */
        fixFromReference?: boolean;
    }>;
    /** Si la clave no existe en la maestra, exigir que exista (bloquea aprobación). */
    requireKeyInReference?: boolean;
}
export interface QualityPlan {
    /** Análisis automático (atípicos, claves inferidas, duplicados...). Por defecto activo. */
    auto?: boolean;
    /** Campos que el análisis automático debe ignorar (p. ej. un teléfono compartido por familia). */
    ignoreFields?: string[];
    rules?: QualityRule[];
    identity?: IdentityConfig;
    references?: ReferenceConfig[];
    /** Mínima confianza para aplicar una corrección sin revisión humana. Por defecto "alta". */
    minFixConfidence?: Confidence;
    /** Estados actuales que quedan fuera del análisis (se listan aparte). */
    excludeStatuses?: Array<"approved" | "pending" | "not_approved" | "unset">;
    /** Umbral de similitud por defecto (0-1) para considerar un nombre "igual". */
    sameThreshold?: number;
    /** Umbral para considerar un nombre "parecido" (revisión humana). */
    probableThreshold?: number;
}
export interface Issue {
    rule: string;
    field?: string;
    severity: "error" | "warning";
    message: string;
    current?: string;
    suggested?: string;
    confidence?: Confidence;
    fixable: boolean;
    onFail: OnFail;
}
export type CurrentStatus = "approved" | "pending" | "not_approved" | "unset";
export interface RecordResult {
    id: string;
    uuid?: string;
    currentStatus: CurrentStatus;
    bucket: Bucket;
    /** Estado de validación que corresponde si se ejecuta el plan completo. */
    targetStatus: "approved" | "pending" | "not_approved";
    issues: Issue[];
    /** Parche (clave real del campo → nuevo valor) listo para enviar a Kobo. */
    patch: Record<string, unknown>;
    before: Record<string, unknown>;
    duplicateOf?: string;
    reasons: string[];
    excluded: boolean;
}
export interface AutoReport {
    /** Campos que el análisis infirió como identificadores (por forma de los datos, no por su nombre). */
    identifiers: Array<{
        field: string;
        length: number;
        template?: string;
        distinctRatio: number;
    }>;
    /** Cosas que no se pudieron evaluar y por qué. */
    notes: string[];
}
export interface QualityAnalysis {
    auto?: AutoReport;
    results: RecordResult[];
    counts: Record<Bucket, number> & {
        excluded: number;
        total: number;
    };
    unresolvedFields: string[];
}
export declare function text(value: unknown): string;
export declare function applyNormalizers(value: string, normalizers: Normalizer[]): string;
/**
 * Similitud 0-1 entre dos textos, insensible a tildes, mayúsculas, puntuación y orden de palabras
 * ("PEREZ LOPEZ JUAN" ≈ "Juan Pérez López"). Tolera errores de digitación por palabra.
 */
export declare function similarity(left: string, right: string): number;
export declare class FieldResolver {
    private readonly exact;
    private readonly byTail;
    private readonly byNormalized;
    readonly unresolved: Set<string>;
    constructor(records: KoboSubmission[]);
    /** Devuelve la clave real del registro para el nombre pedido (ruta completa, último tramo o etiqueta). */
    resolve(name: string): string | undefined;
}
export declare function currentStatusOf(record: KoboSubmission): CurrentStatus;
export interface WorkingRecord {
    record: KoboSubmission;
    id: string;
    /** Vista con las correcciones propuestas ya aplicadas (clave real → valor). */
    view: Record<string, unknown>;
    patch: Record<string, unknown>;
    issues: Issue[];
}
export declare function setFix(working: WorkingRecord, key: string, value: string, issue: Omit<Issue, "fixable" | "suggested" | "current" | "field">, current: string): void;
export type ExtraChecks = (working: WorkingRecord[], resolver: FieldResolver) => Map<string, {
    duplicateOf: string;
    confirmed: boolean;
}> | void;
export declare function analyzeQuality(records: KoboSubmission[], plan: QualityPlan, extraChecks?: ExtraChecks): QualityAnalysis;
/** Aplica parches en memoria para re-evaluar sin volver a consultar Kobo (modo simulación). */
export declare function applyPatchesInMemory(records: KoboSubmission[], results: RecordResult[]): KoboSubmission[];
