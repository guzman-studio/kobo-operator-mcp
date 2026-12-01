import type { ProjectFieldSchema } from "../types.js";

/** Ruta completa de un campo tal como aparece en los envíos (grupo/subgrupo/nombre). */
export function fieldXpath(field: ProjectFieldSchema): string {
  if (field.xpath) {
    return field.xpath;
  }
  return [...(field.groupPath ?? []), ...(field.repeatPath ?? []), field.name].join("/");
}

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
export function resolveFieldNames(names: string[], fields: ProjectFieldSchema[]): NameResolution {
  const byName = new Map<string, Set<string>>();
  for (const field of fields) {
    const set = byName.get(field.name) ?? new Set<string>();
    set.add(fieldXpath(field));
    byName.set(field.name, set);
  }

  const resolved: Record<string, string> = {};
  const ambiguous: Record<string, string[]> = {};
  for (const name of names) {
    if (name.includes("/") || name.startsWith("_") || name.startsWith("$")) {
      resolved[name] = name;
      continue;
    }
    const matches = byName.get(name);
    if (!matches || matches.size === 0) {
      resolved[name] = name;
    } else if (matches.size === 1) {
      resolved[name] = [...matches][0]!;
    } else {
      resolved[name] = name;
      ambiguous[name] = [...matches].sort();
    }
  }
  return { resolved, ambiguous };
}

const FRIENDLY_OPERATORS: Record<string, (value: unknown) => Record<string, unknown>> = {
  contains: (value) => ({ $regex: escapeRegex(String(value)), $options: "i" }),
  startsWith: (value) => ({ $regex: `^${escapeRegex(String(value))}`, $options: "i" }),
  endsWith: (value) => ({ $regex: `${escapeRegex(String(value))}$`, $options: "i" }),
  regex: (value) => ({ $regex: String(value), $options: "i" }),
  in: (value) => ({ $in: expandScalars(Array.isArray(value) ? value : [value]) }),
  notIn: (value) => ({ $nin: expandScalars(Array.isArray(value) ? value : [value]) }),
  ne: (value) => ({ $ne: value }),
  gt: (value) => ({ $gt: value }),
  gte: (value) => ({ $gte: value }),
  lt: (value) => ({ $lt: value }),
  lte: (value) => ({ $lte: value }),
  exists: (value) => ({ $exists: Boolean(value) }),
};

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}

/** Kobo guarda casi todo como texto: un número se busca como número y como texto. */
function expandScalars(values: unknown[]): unknown[] {
  const out: unknown[] = [];
  for (const value of values) {
    out.push(value);
    if (typeof value === "number") {
      out.push(String(value));
    }
  }
  return out;
}

/**
 * Convierte el valor de un filtro a una condición de consulta:
 * - texto → igualdad exacta; número → igualdad como número o como texto
 * - lista → cualquiera de los valores
 * - objeto con contains/startsWith/in/ne/gt/gte/lt/lte/exists/regex → operador equivalente
 * - objeto que ya trae operadores ($regex, $in…) → se deja tal cual
 */
export function expandFilterValue(value: unknown): unknown {
  if (typeof value === "number") {
    return { $in: [value, String(value)] };
  }
  if (Array.isArray(value)) {
    return { $in: expandScalars(value) };
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record);
    if (keys.length > 0 && keys.every((key) => key.startsWith("$"))) {
      return value;
    }
    if (keys.length > 0 && keys.every((key) => key in FRIENDLY_OPERATORS)) {
      return Object.assign({}, ...keys.map((key) => FRIENDLY_OPERATORS[key]!(record[key])));
    }
  }
  return value;
}

export interface ExpandedFilters {
  filters?: Record<string, unknown>;
  resolution: NameResolution;
}

export function expandFilters(
  filters: Record<string, unknown> | undefined,
  fields: ProjectFieldSchema[],
): ExpandedFilters {
  if (!filters || Object.keys(filters).length === 0) {
    return { filters, resolution: { resolved: {}, ambiguous: {} } };
  }
  const resolution = resolveFieldNames(Object.keys(filters), fields);
  const expanded: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(filters)) {
    expanded[resolution.resolved[key] ?? key] = expandFilterValue(value);
  }
  return { filters: expanded, resolution };
}

/** Texto para avisar de nombres ambiguos; vacío si no hay ninguno. */
export function describeAmbiguity(ambiguous: Record<string, string[]>): string {
  const entries = Object.entries(ambiguous);
  if (entries.length === 0) {
    return "";
  }
  return entries
    .map(([name, paths]) => `"${name}" existe en varios grupos (${paths.join(", ")}): indica la ruta completa.`)
    .join(" ");
}
