/**
 * Motor de reglas de calidad de datos, independiente del formulario: las reglas se describen con datos
 * (campo, tipo, opciones) y se evalúan sobre los envíos. Las rutas admiten repeticiones con `[*]`.
 */
export interface Condition {
    field: string;
    equals?: string;
    notEquals?: string;
    in?: string[];
    notEmpty?: boolean;
}
interface RuleBase {
    /** Identificador de la regla en el informe (por defecto, tipo + campo). */
    id?: string;
    message?: string;
    /** Solo se evalúa cuando todas las condiciones se cumplen (en repeticiones, sobre la misma fila). */
    when?: Condition | Condition[];
}
export type Rule = (RuleBase & {
    type: "required";
    field: string;
}) | (RuleBase & {
    type: "pattern";
    field: string;
    pattern: string;
    mode?: "must_match" | "must_not_match";
}) | (RuleBase & {
    type: "placeholder";
    field: string;
    values?: string[];
    repeatedDigits?: boolean;
    minLength?: number;
}) | (RuleBase & {
    type: "date";
    field: string;
    min?: string;
    max?: string;
    invalidAs?: string[];
}) | (RuleBase & {
    type: "duplicate";
    fields: string[];
}) | (RuleBase & {
    type: "count";
    parts: string[];
    total?: string;
    repeat?: string;
});
export interface Finding {
    ruleId: string;
    type: Rule["type"];
    submissionId: string;
    label?: string;
    path: string;
    value: string;
    message: string;
}
export interface RuleSummary {
    type: Rule["type"];
    findings: number;
    submissions: number;
}
export interface EvaluationResult {
    evaluated: number;
    findings: Finding[];
    summary: Record<string, RuleSummary>;
}
export interface EvaluateOptions {
    /** Fecha de hoy (YYYY-MM-DD) para `max: "today"`; por defecto la del sistema. */
    today?: string;
    /** Campo cuyo valor se muestra como etiqueta del envío (p. ej. un identificador de unidad). */
    labelField?: string;
}
type Row = Record<string, unknown>;
export declare function evaluateRules(records: Row[], rules: Rule[], options?: EvaluateOptions): EvaluationResult;
export {};
