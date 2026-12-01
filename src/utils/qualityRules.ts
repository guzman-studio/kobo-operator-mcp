import { expandPath, getRecordValue, parsePath, repeatLength } from "./recordPath.js";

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

export type Rule =
  | (RuleBase & { type: "required"; field: string })
  | (RuleBase & { type: "pattern"; field: string; pattern: string; mode?: "must_match" | "must_not_match" })
  | (RuleBase & { type: "placeholder"; field: string; values?: string[]; repeatedDigits?: boolean; minLength?: number })
  | (RuleBase & { type: "date"; field: string; min?: string; max?: string; invalidAs?: string[] })
  | (RuleBase & { type: "duplicate"; fields: string[] })
  | (RuleBase & { type: "count"; parts: string[]; total?: string; repeat?: string });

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

function substituteWildcard(conditionField: string, originalPath: string, concretePath: string): string {
  if (!conditionField.includes("[*]")) {
    return conditionField;
  }
  const original = parsePath(originalPath);
  const concrete = parsePath(concretePath);
  const at = original.findIndex((segment) => segment.all);
  const index = at >= 0 ? concrete[at]?.index : undefined;
  return index ? conditionField.replace("[*]", `[${index}]`) : conditionField;
}

function conditionHolds(record: Row, condition: Condition, originalPath: string, concretePath: string): boolean {
  const path = substituteWildcard(condition.field, originalPath, concretePath);
  const value = (getRecordValue(record, path) ?? "").trim();
  if (condition.notEmpty !== undefined && (value !== "") !== condition.notEmpty) {
    return false;
  }
  if (condition.equals !== undefined && value !== condition.equals) {
    return false;
  }
  if (condition.notEquals !== undefined && value === condition.notEquals) {
    return false;
  }
  if (condition.in !== undefined && !condition.in.includes(value)) {
    return false;
  }
  return true;
}

function whenHolds(record: Row, rule: RuleBase, originalPath: string, concretePath: string): boolean {
  const conditions = rule.when === undefined ? [] : Array.isArray(rule.when) ? rule.when : [rule.when];
  return conditions.every((condition) => conditionHolds(record, condition, originalPath, concretePath));
}

function toNumber(value: string | undefined): number | undefined {
  if (value === undefined || value.trim() === "") {
    return undefined;
  }
  const parsed = Number(value.replace(",", "."));
  return Number.isFinite(parsed) ? parsed : undefined;
}

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}/u.test(value)) {
    return false;
  }
  const time = Date.parse(value.slice(0, 10));
  return !Number.isNaN(time);
}

function ruleId(rule: Rule, index: number): string {
  if (rule.id) {
    return rule.id;
  }
  const target = "field" in rule ? rule.field : "fields" in rule ? rule.fields.join("+") : rule.parts.join("+");
  return `${rule.type}:${target || index}`;
}

export function evaluateRules(records: Row[], rules: Rule[], options: EvaluateOptions = {}): EvaluationResult {
  const today = options.today ?? new Date().toISOString().slice(0, 10);
  const findings: Finding[] = [];
  const summary: Record<string, RuleSummary> = {};
  const touched = new Map<string, Set<string>>();

  const report = (rule: Rule, index: number, record: Row, path: string, value: string, message: string): void => {
    const id = ruleId(rule, index);
    const submissionId = String(record._id ?? "");
    findings.push({
      ruleId: id,
      type: rule.type,
      submissionId,
      label: options.labelField ? getRecordValue(record, options.labelField) : undefined,
      path,
      value,
      message: rule.message ?? message,
    });
    summary[id] ??= { type: rule.type, findings: 0, submissions: 0 };
    summary[id]!.findings += 1;
    if (!touched.has(id)) {
      touched.set(id, new Set());
    }
    touched.get(id)!.add(submissionId);
  };

  rules.forEach((rule, index) => {
    summary[ruleId(rule, index)] ??= { type: rule.type, findings: 0, submissions: 0 };

    if (rule.type === "duplicate") {
      const groups = new Map<string, Row[]>();
      for (const record of records) {
        const values = rule.fields.map((field) => (getRecordValue(record, field) ?? "").trim().toLowerCase());
        if (values.some((value) => value === "")) {
          continue;
        }
        const key = values.join("\u0001");
        groups.set(key, [...(groups.get(key) ?? []), record]);
      }
      for (const [, group] of groups) {
        if (group.length > 1) {
          for (const record of group) {
            const shown = rule.fields.map((field) => getRecordValue(record, field) ?? "").join(" | ");
            report(rule, index, record, rule.fields.join("+"), shown, `Clave repetida en ${group.length} envíos.`);
          }
        }
      }
      return;
    }

    if (rule.type === "count") {
      for (const record of records) {
        if (!whenHolds(record, rule, rule.parts[0] ?? "", rule.parts[0] ?? "")) {
          continue;
        }
        const partValues = rule.parts.map((part) => toNumber(getRecordValue(record, part)));
        if (partValues.some((value) => value === undefined)) {
          continue;
        }
        const expected = partValues.reduce<number>((sum, value) => sum + (value ?? 0), 0);
        const total = rule.total ? toNumber(getRecordValue(record, rule.total)) : undefined;
        const rows = rule.repeat ? repeatLength(record, rule.repeat) : undefined;
        const bad = (total !== undefined && total !== expected) || (rows !== undefined && rows !== expected);
        if (bad) {
          report(
            rule,
            index,
            record,
            rule.repeat ?? rule.total ?? rule.parts.join("+"),
            `suma=${expected}${total !== undefined ? `, total=${total}` : ""}${rows !== undefined ? `, repeticiones=${rows}` : ""}`,
            "Los conteos no cuadran.",
          );
        }
      }
      return;
    }

    for (const record of records) {
      for (const { path, value } of expandPath(record, rule.field)) {
        if (!whenHolds(record, rule, rule.field, path)) {
          continue;
        }
        const text = (value ?? "").trim();
        if (rule.type === "required") {
          if (text === "") {
            report(rule, index, record, path, "", "El campo está vacío.");
          }
        } else if (rule.type === "pattern") {
          if (text === "") {
            continue;
          }
          const matches = new RegExp(rule.pattern, "u").test(text);
          if ((rule.mode ?? "must_match") === "must_match" ? !matches : matches) {
            report(rule, index, record, path, text, "El valor no cumple el patrón.");
          }
        } else if (rule.type === "placeholder") {
          if (text === "") {
            continue;
          }
          const minLength = rule.minLength ?? 4;
          const repeated = rule.repeatedDigits !== false && text.length >= minLength && /^(.)\1+$/u.test(text);
          if (rule.values?.includes(text) || repeated) {
            report(rule, index, record, path, text, "Valor de relleno.");
          }
        } else if (rule.type === "date") {
          if (text === "") {
            continue;
          }
          const iso = text.slice(0, 10);
          const max = rule.max === "today" ? today : rule.max;
          if (!isIsoDate(text)) {
            report(rule, index, record, path, text, "Fecha inválida.");
          } else if (rule.invalidAs?.includes(iso)) {
            report(rule, index, record, path, iso, "Fecha marcador (sin dato).");
          } else if (max && iso > max) {
            report(rule, index, record, path, iso, `Fecha posterior a ${max}.`);
          } else if (rule.min && iso < rule.min) {
            report(rule, index, record, path, iso, `Fecha anterior a ${rule.min}.`);
          }
        }
      }
    }
  });

  for (const [id, submissions] of touched) {
    summary[id]!.submissions = submissions.size;
  }
  return { evaluated: records.length, findings, summary };
}
