import type { KoboSubmission } from "../types.js";
import { normalizeText } from "./fieldNormalizer.js";
import { currentStatusOf, text, type FieldResolver } from "./qualityEngine.js";
import { normalizeValidationLabel } from "./validationLabels.js";

export type FilterOp =
  | "eq"
  | "neq"
  | "in"
  | "not_in"
  | "empty"
  | "not_empty"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "between"
  | "contains"
  | "regex";

export interface FilterSpec {
  field: string;
  op: FilterOp;
  value?: unknown;
  /** Nombre legible del criterio en la cascada (por defecto se construye solo). */
  label?: string;
}

export function describeFilter(spec: FilterSpec): string {
  if (spec.label) {
    return spec.label;
  }
  const value = Array.isArray(spec.value) ? `[${spec.value.join(", ")}]` : String(spec.value ?? "");
  return `${spec.field} ${spec.op}${["empty", "not_empty"].includes(spec.op) ? "" : ` ${value}`}`;
}

function toNumber(value: unknown): number | undefined {
  const raw = text(value).replace(",", ".");
  if (raw === "") {
    return undefined;
  }
  if (/^-?\d+(\.\d+)?$/u.test(raw)) {
    return Number(raw);
  }
  const time = Date.parse(raw);
  return Number.isNaN(time) ? undefined : time;
}

export function recordValue(record: KoboSubmission, key: string): string {
  if (key === "_validation_status") {
    return currentStatusOf(record);
  }
  return text(record[key]);
}

export function matchesFilter(record: KoboSubmission, key: string, spec: FilterSpec): boolean {
  const raw = recordValue(record, key);
  const norm = normalizeText(raw);
  const isStatus = key === "_validation_status";
  const wanted = (value: unknown): string =>
    isStatus ? String(normalizeValidationLabel(String(value))) : normalizeText(String(value));
  const current = isStatus ? raw : norm;
  const tokens = new Set(norm.split(" ").filter(Boolean));

  switch (spec.op) {
    case "eq":
      return current === wanted(spec.value) || (!isStatus && tokens.has(wanted(spec.value)) && tokens.size > 1);
    case "neq":
      return !matchesFilter(record, key, { ...spec, op: "eq" });
    case "in":
      return (Array.isArray(spec.value) ? spec.value : [spec.value]).some((value) => current === wanted(value));
    case "not_in":
      return !matchesFilter(record, key, { ...spec, op: "in" });
    case "empty":
      return raw === "";
    case "not_empty":
      return raw !== "";
    case "contains":
      return norm.includes(normalizeText(String(spec.value ?? "")));
    case "regex":
      return new RegExp(String(spec.value ?? ""), "iu").test(raw);
    case "between": {
      const [low, high] = Array.isArray(spec.value) ? spec.value : [];
      const value = toNumber(raw);
      const lo = toNumber(low);
      const hi = toNumber(high);
      return value !== undefined && (lo === undefined || value >= lo) && (hi === undefined || value <= hi);
    }
    default: {
      const value = toNumber(raw);
      const target = toNumber(spec.value);
      if (value === undefined || target === undefined) {
        return false;
      }
      return spec.op === "gt" ? value > target : spec.op === "gte" ? value >= target : spec.op === "lt" ? value < target : value <= target;
    }
  }
}

export interface FilterStep {
  label: string;
  before: number;
  after: number;
  excludedIds: string[];
}

/** Aplica filtros en cascada registrando exactamente qué registros sale en cada criterio. */
export function applyFiltersWithTrace(
  records: KoboSubmission[],
  filters: FilterSpec[],
  resolver: FieldResolver,
): { kept: KoboSubmission[]; steps: FilterStep[]; unresolved: string[] } {
  let kept = records;
  const steps: FilterStep[] = [];
  const unresolved: string[] = [];
  for (const spec of filters) {
    const key = spec.field === "_validation_status" ? spec.field : resolver.resolve(spec.field);
    if (!key) {
      unresolved.push(spec.field);
      continue;
    }
    const next = kept.filter((record) => matchesFilter(record, key, spec));
    const nextIds = new Set(next.map((record) => String(record._id)));
    steps.push({
      label: describeFilter(spec),
      before: kept.length,
      after: next.length,
      excludedIds: kept.map((record) => String(record._id)).filter((id) => !nextIds.has(id)),
    });
    kept = next;
  }
  return { kept, steps, unresolved };
}
