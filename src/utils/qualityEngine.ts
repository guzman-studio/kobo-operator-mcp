import type { KoboSubmission } from "../types.js";
import { normalizeText } from "./fieldNormalizer.js";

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
export type Normalizer =
  | "trim"
  | "collapse_spaces"
  | "digits_only"
  | "remove_separators"
  | "uppercase"
  | "lowercase"
  | "strip_accents"
  | "title_case";

export type QualityRule =
  | { kind: "required"; field: string; onFail?: OnFail; note?: string }
  | {
      kind: "format";
      field: string;
      /** Se aplican en orden; si cambian el valor se propone una corrección de confianza alta. */
      normalize?: Normalizer[];
      /** Expresión regular que debe cumplir el valor ya normalizado. */
      pattern?: string;
      length?: { min?: number; max?: number };
      onFail?: OnFail;
      note?: string;
    }
  | {
      kind: "allowed";
      field: string;
      values: string[];
      /** Valores equivalentes (alias → valor canónico) para corregir con confianza alta. */
      aliases?: Record<string, string>;
      onFail?: OnFail;
    }
  | { kind: "range"; field: string; min?: number | string; max?: number | string; onFail?: OnFail }
  | { kind: "date_order"; before: string; after: string; onFail?: OnFail }
  | {
      kind: "regex_replace";
      field: string;
      /** Corrección explícita pedida por el usuario: reemplaza `pattern` por `replacement`. */
      pattern: string;
      replacement: string;
      flags?: string;
    }
  | {
      kind: "set_value";
      field: string;
      /** Corrección explícita pedida por el usuario: fija el valor cuando `when` se cumple. */
      value: string | number | boolean;
      when?: { field: string; equals?: string; isEmpty?: boolean };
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
  identifiers: Array<{ field: string; length: number; template?: string; distinctRatio: number }>;
  /** Cosas que no se pudieron evaluar y por qué. */
  notes: string[];
}

export interface QualityAnalysis {
  auto?: AutoReport;
  results: RecordResult[];
  counts: Record<Bucket, number> & { excluded: number; total: number };
  unresolvedFields: string[];
}

const CONFIDENCE_RANK: Record<Confidence, number> = { baja: 0, media: 1, alta: 2 };

// ───────────────────────────── helpers de texto ─────────────────────────────

export function text(value: unknown): string {
  if (value == null) {
    return "";
  }
  if (Array.isArray(value)) {
    return value.map(text).filter(Boolean).join(" ").trim();
  }
  if (typeof value === "object") {
    return "";
  }
  return String(value).trim();
}

function stripAccents(value: string): string {
  return value.normalize("NFD").replace(/[̀-ͯ]/gu, "");
}

export function applyNormalizers(value: string, normalizers: Normalizer[]): string {
  let out = value;
  for (const normalizer of normalizers) {
    switch (normalizer) {
      case "trim":
        out = out.trim();
        break;
      case "collapse_spaces":
        out = out.replace(/\s+/gu, " ").trim();
        break;
      case "digits_only":
        out = out.replace(/\D+/gu, "");
        break;
      case "remove_separators":
        out = out.replace(/[\s\-_.\/]+/gu, "");
        break;
      case "uppercase":
        out = out.toUpperCase();
        break;
      case "lowercase":
        out = out.toLowerCase();
        break;
      case "strip_accents":
        out = stripAccents(out);
        break;
      case "title_case":
        out = out
          .toLowerCase()
          .replace(/(^|\s)(\p{L})/gu, (_m, space: string, letter: string) => space + letter.toUpperCase());
        break;
    }
  }
  return out;
}

function levenshtein(a: string, b: string): number {
  if (a === b) {
    return 0;
  }
  if (a.length === 0) {
    return b.length;
  }
  if (b.length === 0) {
    return a.length;
  }
  let previous = Array.from({ length: b.length + 1 }, (_v, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(current[j - 1]! + 1, previous[j]! + 1, previous[j - 1]! + cost);
    }
    previous = current;
  }
  return previous[b.length]!;
}

function ratio(a: string, b: string): number {
  const longest = Math.max(a.length, b.length);
  return longest === 0 ? 1 : 1 - levenshtein(a, b) / longest;
}

/**
 * Similitud 0-1 entre dos textos, insensible a tildes, mayúsculas, puntuación y orden de palabras
 * ("PEREZ LOPEZ JUAN" ≈ "Juan Pérez López"). Tolera errores de digitación por palabra.
 */
export function similarity(left: string, right: string): number {
  const a = normalizeText(left);
  const b = normalizeText(right);
  if (!a && !b) {
    return 1;
  }
  if (!a || !b) {
    return 0;
  }
  if (a === b) {
    return 1;
  }
  const sortedA = a.split(" ").sort().join(" ");
  const sortedB = b.split(" ").sort().join(" ");
  const wholeScore = Math.max(ratio(a, b), ratio(sortedA, sortedB));

  const tokensA = a.split(" ");
  const tokensB = b.split(" ");
  const [short, long] = tokensA.length <= tokensB.length ? [tokensA, tokensB] : [tokensB, tokensA];
  const pool = [...long];
  let matched = 0;
  for (const token of short) {
    let bestIndex = -1;
    let best = 0;
    pool.forEach((candidate, index) => {
      const score = ratio(token, candidate);
      if (score > best) {
        best = score;
        bestIndex = index;
      }
    });
    if (bestIndex >= 0 && best >= 0.8) {
      matched += best;
      pool.splice(bestIndex, 1);
    }
  }
  // Penaliza palabras sobrantes de ambos lados (un apellido de más no es "igual").
  const tokenScore = matched / Math.max(short.length, long.length);
  return Math.max(wholeScore, tokenScore);
}

// ───────────────────────────── acceso a campos ─────────────────────────────

export class FieldResolver {
  private readonly exact = new Set<string>();
  private readonly byTail = new Map<string, string[]>();
  private readonly byNormalized = new Map<string, string[]>();
  public readonly unresolved = new Set<string>();

  public constructor(records: KoboSubmission[]) {
    for (const record of records) {
      for (const key of Object.keys(record)) {
        if (this.exact.has(key)) {
          continue;
        }
        this.exact.add(key);
        const tail = key.split("/").pop() ?? key;
        this.byTail.set(tail, [...(this.byTail.get(tail) ?? []), key]);
        const normalized = normalizeText(tail);
        this.byNormalized.set(normalized, [...(this.byNormalized.get(normalized) ?? []), key]);
      }
    }
  }

  /** Devuelve la clave real del registro para el nombre pedido (ruta completa, último tramo o etiqueta). */
  public resolve(name: string): string | undefined {
    if (this.exact.has(name)) {
      return name;
    }
    const tail = this.byTail.get(name);
    if (tail?.length === 1) {
      return tail[0];
    }
    const normalized = this.byNormalized.get(normalizeText(name.split("/").pop() ?? name));
    if (normalized?.length === 1) {
      return normalized[0];
    }
    this.unresolved.add(name);
    return undefined;
  }
}

export function currentStatusOf(record: KoboSubmission): CurrentStatus {
  const raw = record._validation_status as unknown;
  const uid =
    raw && typeof raw === "object"
      ? String((raw as Record<string, unknown>).uid ?? (raw as Record<string, unknown>).label ?? "")
      : String(raw ?? "");
  const value = uid.toLowerCase();
  if (!value || value === "null" || value === "{}") {
    return "unset";
  }
  if (value.includes("not_approved") || value.includes("no aprobado") || value.includes("rejected")) {
    return "not_approved";
  }
  if (value.includes("approved") || value.includes("aprobado")) {
    return "approved";
  }
  if (value.includes("on_hold") || value.includes("en espera") || value.includes("pending")) {
    return "pending";
  }
  return "unset";
}

// ───────────────────────────── evaluación ─────────────────────────────

export interface WorkingRecord {
  record: KoboSubmission;
  id: string;
  /** Vista con las correcciones propuestas ya aplicadas (clave real → valor). */
  view: Record<string, unknown>;
  patch: Record<string, unknown>;
  issues: Issue[];
}

export function setFix(
  working: WorkingRecord,
  key: string,
  value: string,
  issue: Omit<Issue, "fixable" | "suggested" | "current" | "field">,
  current: string,
): void {
  working.view[key] = value;
  working.patch[key] = value;
  working.issues.push({ ...issue, field: key, current, suggested: value, fixable: true });
}

function comparable(value: unknown): number | undefined {
  const raw = text(value);
  if (!raw) {
    return undefined;
  }
  const asNumber = Number(raw.replace(",", "."));
  if (Number.isFinite(asNumber) && /^-?\d+([.,]\d+)?$/u.test(raw)) {
    return asNumber;
  }
  const asDate = Date.parse(raw);
  return Number.isNaN(asDate) ? undefined : asDate;
}

function applyFieldRules(
  working: WorkingRecord,
  rules: QualityRule[],
  resolver: FieldResolver,
): void {
  rules.forEach((rule, index) => {
    const ruleId = `${rule.kind}#${index + 1}`;
    const onFail: OnFail = "onFail" in rule && rule.onFail ? rule.onFail : "hold";

    if (rule.kind === "date_order") {
      const beforeKey = resolver.resolve(rule.before);
      const afterKey = resolver.resolve(rule.after);
      if (!beforeKey || !afterKey) {
        return;
      }
      const before = comparable(working.view[beforeKey]);
      const after = comparable(working.view[afterKey]);
      if (before !== undefined && after !== undefined && before > after) {
        working.issues.push({
          rule: ruleId,
          field: beforeKey,
          severity: "error",
          message: `'${beforeKey}' (${text(working.view[beforeKey])}) es posterior a '${afterKey}' (${text(working.view[afterKey])}).`,
          fixable: false,
          onFail,
        });
      }
      return;
    }

    const key = resolver.resolve(rule.field);
    if (!key) {
      return;
    }
    const raw = text(working.view[key]);

    switch (rule.kind) {
      case "required":
        if (!raw) {
          working.issues.push({
            rule: ruleId,
            field: key,
            severity: "error",
            message: rule.note ?? `Falta el valor obligatorio de '${key}'.`,
            fixable: false,
            onFail,
          });
        }
        break;

      case "format": {
        if (!raw) {
          break;
        }
        let value = raw;
        if (rule.normalize?.length) {
          value = applyNormalizers(raw, rule.normalize);
        }
        const lengthOk =
          (rule.length?.min === undefined || value.length >= rule.length.min) &&
          (rule.length?.max === undefined || value.length <= rule.length.max);
        const patternOk = !rule.pattern || new RegExp(rule.pattern, "u").test(value);
        if (lengthOk && patternOk) {
          if (value !== raw) {
            setFix(
              working,
              key,
              value,
              {
                rule: ruleId,
                severity: "warning",
                message: `Formato normalizado en '${key}'.`,
                confidence: "alta",
                onFail,
              },
              raw,
            );
          }
        } else {
          working.issues.push({
            rule: ruleId,
            field: key,
            severity: "error",
            message:
              rule.note ??
              `'${key}' no cumple el formato esperado${rule.pattern ? ` (${rule.pattern})` : ""}${
                rule.length ? ` longitud ${rule.length.min ?? 0}-${rule.length.max ?? "∞"}` : ""
              }.`,
            current: raw,
            fixable: false,
            onFail,
          });
        }
        break;
      }

      case "allowed": {
        if (!raw) {
          break;
        }
        if (rule.values.includes(raw)) {
          break;
        }
        const aliasHit = Object.entries(rule.aliases ?? {}).find(
          ([alias]) => normalizeText(alias) === normalizeText(raw),
        );
        const ciHits = rule.values.filter((value) => normalizeText(value) === normalizeText(raw));
        const target = aliasHit?.[1] ?? (ciHits.length === 1 ? ciHits[0] : undefined);
        if (target && rule.values.includes(target)) {
          setFix(
            working,
            key,
            target,
            {
              rule: ruleId,
              severity: "warning",
              message: `Valor equivalente homologado en '${key}'.`,
              confidence: "alta",
              onFail,
            },
            raw,
          );
          break;
        }
        const close = rule.values
          .map((value) => ({ value, score: similarity(value, raw) }))
          .sort((a, b) => b.score - a.score)[0];
        working.issues.push({
          rule: ruleId,
          field: key,
          severity: "error",
          message: `'${raw}' no está entre los valores permitidos de '${key}'.`,
          current: raw,
          suggested: close && close.score >= 0.7 ? close.value : undefined,
          confidence: close && close.score >= 0.7 ? "media" : undefined,
          fixable: Boolean(close && close.score >= 0.7),
          onFail,
        });
        break;
      }

      case "range": {
        if (!raw) {
          break;
        }
        const value = comparable(raw);
        const min = rule.min === undefined ? undefined : comparable(rule.min);
        const max = rule.max === undefined ? undefined : comparable(rule.max);
        if (value === undefined || (min !== undefined && value < min) || (max !== undefined && value > max)) {
          working.issues.push({
            rule: ruleId,
            field: key,
            severity: "error",
            message: `'${key}' = ${raw} está fuera del rango permitido [${rule.min ?? "-∞"}, ${rule.max ?? "∞"}].`,
            current: raw,
            fixable: false,
            onFail,
          });
        }
        break;
      }

      case "regex_replace": {
        if (!raw) {
          break;
        }
        const replaced = raw.replace(new RegExp(rule.pattern, rule.flags ?? "gu"), rule.replacement);
        if (replaced !== raw) {
          setFix(
            working,
            key,
            replaced,
            {
              rule: ruleId,
              severity: "warning",
              message: `Reemplazo solicitado aplicado en '${key}'.`,
              confidence: "alta",
              onFail,
            },
            raw,
          );
        }
        break;
      }

      case "set_value": {
        if (rule.when) {
          const whenKey = resolver.resolve(rule.when.field);
          if (!whenKey) {
            break;
          }
          const whenValue = text(working.view[whenKey]);
          const matches =
            rule.when.isEmpty !== undefined
              ? (whenValue === "") === rule.when.isEmpty
              : rule.when.equals !== undefined &&
                normalizeText(whenValue) === normalizeText(rule.when.equals);
          if (!matches) {
            break;
          }
        }
        const target = String(rule.value);
        if (raw !== target) {
          setFix(
            working,
            key,
            target,
            {
              rule: ruleId,
              severity: "warning",
              message: `Valor fijado por instrucción del usuario en '${key}'.`,
              confidence: "alta",
              onFail,
            },
            raw,
          );
        }
        break;
      }
    }
  });
}

function completeness(working: WorkingRecord): number {
  return Object.entries(working.view).filter(
    ([key, value]) => !key.startsWith("_") && text(value) !== "",
  ).length;
}

function applyIdentity(
  all: WorkingRecord[],
  identity: IdentityConfig,
  resolver: FieldResolver,
  plan: QualityPlan,
): Map<string, { duplicateOf: string; confirmed: boolean }> {
  const same = identity.sameThreshold ?? plan.sameThreshold ?? 0.9;
  const keyKeys = identity.keyFields.map((field) => resolver.resolve(field));
  const confirmKeys = (identity.confirmFields ?? []).map((field) => resolver.resolve(field));
  const verdicts = new Map<string, { duplicateOf: string; confirmed: boolean }>();
  if (keyKeys.some((key) => !key)) {
    return verdicts;
  }

  const keyOf = (working: WorkingRecord): string =>
    keyKeys.map((key) => normalizeText(text(working.view[key!]))).join("|");

  const groups = new Map<string, WorkingRecord[]>();
  for (const working of all) {
    const key = keyOf(working);
    if (!key.replace(/\|/gu, "")) {
      continue;
    }
    groups.set(key, [...(groups.get(key) ?? []), working]);
  }

  const timeOf = (working: WorkingRecord): string => text(working.record._submission_time);

  for (const [key, members] of groups) {
    if (members.length < 2) {
      continue;
    }
    const sorted = [...members].sort((a, b) => {
      if (identity.keep === "latest") {
        return timeOf(b).localeCompare(timeOf(a));
      }
      if (identity.keep === "earliest") {
        return timeOf(a).localeCompare(timeOf(b));
      }
      return completeness(b) - completeness(a) || timeOf(a).localeCompare(timeOf(b));
    });
    const keeper = sorted[0]!;

    for (const other of sorted.slice(1)) {
      const mismatches: string[] = [];
      let minScore = 1;
      confirmKeys.forEach((confirmKey, index) => {
        if (!confirmKey) {
          return;
        }
        const left = text(keeper.view[confirmKey]);
        const right = text(other.view[confirmKey]);
        if (!left || !right) {
          return;
        }
        const score = similarity(left, right);
        minScore = Math.min(minScore, score);
        if (score < same) {
          mismatches.push(`${identity.confirmFields![index]}: '${left}' vs '${right}'`);
        }
      });

      const label = identity.keyFields.join("+");
      if (mismatches.length === 0 && confirmKeys.some(Boolean)) {
        verdicts.set(other.id, { duplicateOf: keeper.id, confirmed: true });
        other.issues.push({
          rule: "identity.duplicate",
          severity: "error",
          message: `Duplicado confirmado de ${keeper.id}: misma clave (${label}=${key}) y datos de confirmación coinciden (similitud mínima ${(minScore * 100).toFixed(0)}%).`,
          fixable: false,
          onFail: "not_approved",
        });
      } else if (mismatches.length === 0) {
        // Sin campos de confirmación no se puede afirmar que sea la misma persona.
        other.issues.push({
          rule: "identity.duplicate_unconfirmed",
          severity: "error",
          message: `Clave repetida (${label}=${key}) con ${keeper.id}; no hay campos de confirmación para decidir si es la misma persona.`,
          fixable: false,
          onFail: "hold",
        });
      } else {
        const conflict: Issue = {
          rule: "identity.key_conflict",
          severity: "error",
          message: `Misma clave (${label}=${key}) que ${keeper.id} pero datos distintos → posible clave mal digitada. ${mismatches.join("; ")}`,
          fixable: false,
          onFail: "hold",
        };
        other.issues.push(conflict);
        keeper.issues.push({
          ...conflict,
          message: `Misma clave (${label}=${key}) que ${other.id} pero datos distintos → posible clave mal digitada. ${mismatches.join("; ")}`,
        });
      }
    }
  }

  if (identity.flagSameConfirmDifferentKey && confirmKeys.every(Boolean) && confirmKeys.length > 0) {
    const bySignature = new Map<string, WorkingRecord[]>();
    for (const working of all) {
      const signature = confirmKeys.map((key) => normalizeText(text(working.view[key!]))).join("|");
      if (!signature.replace(/\|/gu, "")) {
        continue;
      }
      bySignature.set(signature, [...(bySignature.get(signature) ?? []), working]);
    }
    for (const members of bySignature.values()) {
      const distinctKeys = new Set(members.map(keyOf));
      if (members.length > 1 && distinctKeys.size > 1) {
        for (const working of members) {
          working.issues.push({
            rule: "identity.same_person_different_key",
            severity: "error",
            message: `Mismos datos de confirmación que ${members
              .filter((item) => item !== working)
              .map((item) => item.id)
              .join(", ")} pero con clave distinta (${identity.keyFields.join("+")}).`,
            fixable: false,
            onFail: "hold",
          });
        }
      }
    }
  }

  return verdicts;
}

function applyReference(
  all: WorkingRecord[],
  reference: ReferenceConfig,
  resolver: FieldResolver,
  plan: QualityPlan,
): void {
  const same = plan.sameThreshold ?? 0.9;
  const probable = plan.probableThreshold ?? 0.75;
  const refName = reference.name ?? "tabla maestra";
  const recordKey = resolver.resolve(reference.recordKeyField);
  if (!recordKey) {
    return;
  }

  const index = new Map<string, Array<Record<string, unknown>>>();
  for (const row of reference.rows) {
    const key = normalizeText(text(row[reference.keyColumn]));
    if (key) {
      index.set(key, [...(index.get(key) ?? []), row]);
    }
  }

  for (const working of all) {
    const keyValue = normalizeText(text(working.view[recordKey]));
    if (!keyValue) {
      continue;
    }
    const matches = index.get(keyValue) ?? [];
    if (matches.length === 0) {
      if (reference.requireKeyInReference) {
        working.issues.push({
          rule: "reference.key_missing",
          field: recordKey,
          severity: "error",
          message: `'${text(working.view[recordKey])}' no existe en ${refName}.`,
          current: text(working.view[recordKey]),
          fixable: false,
          onFail: "hold",
        });
      }
      continue;
    }
    if (matches.length > 1) {
      working.issues.push({
        rule: "reference.key_ambiguous",
        field: recordKey,
        severity: "error",
        message: `La clave '${text(working.view[recordKey])}' aparece ${matches.length} veces en ${refName}; no se puede contrastar sin ambigüedad.`,
        fixable: false,
        onFail: "hold",
      });
      continue;
    }

    const row = matches[0]!;
    for (const compare of reference.compare) {
      const fieldKey = resolver.resolve(compare.recordField);
      if (!fieldKey) {
        continue;
      }
      const have = text(working.view[fieldKey]);
      const want = text(row[compare.referenceColumn]);
      if (!want) {
        continue;
      }
      const score =
        compare.mode === "exact"
          ? normalizeText(have) === normalizeText(want)
            ? 1
            : 0
          : similarity(have, want);
      if (have && score >= 1 - 1e-9) {
        continue;
      }
      if (have && score >= same && compare.fixFromReference) {
        setFix(
          working,
          fieldKey,
          want,
          {
            rule: "reference.align",
            severity: "warning",
            message: `'${fieldKey}' difiere levemente de ${refName} (similitud ${(score * 100).toFixed(0)}%); se alinea al valor oficial.`,
            confidence: "alta",
            onFail: "hold",
          },
          have,
        );
      } else if (!have && compare.fixFromReference) {
        // Rellenar desde la maestra solo se propone (confianza media): exige revisión humana.
        working.issues.push({
          rule: "reference.fill",
          field: fieldKey,
          severity: "error",
          message: `'${fieldKey}' vacío; ${refName} lo tiene para la clave ${text(working.view[recordKey])}.`,
          current: "",
          suggested: want,
          confidence: "media",
          fixable: true,
          onFail: "hold",
        });
      } else {
        const level = score >= probable ? "parecido" : "distinto";
        working.issues.push({
          rule: "reference.mismatch",
          field: fieldKey,
          severity: "error",
          message: `'${fieldKey}' es ${level} a ${refName} para la clave ${text(working.view[recordKey])}: '${have}' vs '${want}' (similitud ${(score * 100).toFixed(0)}%).`,
          current: have,
          suggested: want,
          confidence: score >= probable ? "media" : "baja",
          fixable: false,
          onFail: "hold",
        });
      }
    }
  }
}

// ───────────────────────────── API pública ─────────────────────────────

export type ExtraChecks = (
  working: WorkingRecord[],
  resolver: FieldResolver,
) => Map<string, { duplicateOf: string; confirmed: boolean }> | void;

export function analyzeQuality(
  records: KoboSubmission[],
  plan: QualityPlan,
  extraChecks?: ExtraChecks,
): QualityAnalysis {
  const resolver = new FieldResolver(records);
  const excluded = new Set(plan.excludeStatuses ?? []);
  const minConfidence = CONFIDENCE_RANK[plan.minFixConfidence ?? "alta"];

  const working: WorkingRecord[] = records.map((record) => ({
    record,
    id: String(record._id),
    view: { ...record },
    patch: {},
    issues: [],
  }));

  const analyzable = working.filter((item) => !excluded.has(currentStatusOf(item.record)));

  for (const item of analyzable) {
    applyFieldRules(item, plan.rules ?? [], resolver);
  }
  const verdicts: Map<string, { duplicateOf: string; confirmed: boolean }> = plan.identity
    ? applyIdentity(analyzable, plan.identity, resolver, plan)
    : new Map<string, { duplicateOf: string; confirmed: boolean }>();
  for (const reference of plan.references ?? []) {
    applyReference(analyzable, reference, resolver, plan);
  }
  for (const [id, verdict] of extraChecks?.(analyzable, resolver) ?? []) {
    if (!verdicts.has(id)) {
      verdicts.set(id, verdict);
    }
  }

  const analyzableIds = new Set(analyzable.map((item) => item.id));
  const results: RecordResult[] = working.map((item) => {
    const currentStatus = currentStatusOf(item.record);
    const before: Record<string, unknown> = {};
    for (const key of Object.keys(item.patch)) {
      before[key] = item.record[key];
    }
    const base = {
      id: item.id,
      uuid: text(item.record._uuid) || undefined,
      currentStatus,
      issues: item.issues,
      patch: item.patch,
      before,
    };

    if (!analyzableIds.has(item.id)) {
      return {
        ...base,
        bucket: "aprobar" as Bucket,
        targetStatus: "approved" as const,
        reasons: [`Fuera del análisis por estado actual: ${currentStatus}.`],
        excluded: true,
      };
    }

    const verdict = verdicts.get(item.id);
    const unresolved = item.issues.filter(
      (issue) =>
        !issue.fixable ||
        CONFIDENCE_RANK[issue.confidence ?? "alta"] < minConfidence ||
        !(issue.field && issue.field in item.patch),
    );
    const blocking = unresolved.filter(
      (issue) => issue.severity === "error" && issue.onFail === "not_approved",
    );

    let bucket: Bucket;
    let targetStatus: RecordResult["targetStatus"];
    const reasons: string[] = [];

    if (verdict?.confirmed) {
      bucket = "duplicado";
      targetStatus = "not_approved";
      reasons.push(`Duplicado confirmado de ${verdict.duplicateOf}.`);
    } else if (blocking.length > 0) {
      bucket = "no_aprobar";
      targetStatus = "not_approved";
      reasons.push(...blocking.map((issue) => issue.message));
    } else if (unresolved.length > 0) {
      bucket = "revision_manual";
      targetStatus = "pending";
      reasons.push(...unresolved.map((issue) => issue.message));
    } else if (Object.keys(item.patch).length > 0) {
      bucket = "corregir";
      targetStatus = "approved";
      reasons.push(`${Object.keys(item.patch).length} corrección(es) segura(s); se aprueba tras re-verificar.`);
    } else {
      bucket = "aprobar";
      targetStatus = "approved";
      reasons.push("Cumple todas las reglas.");
    }

    // Un registro que va a revisión manual no se edita a medias: se conserva intacto.
    const patch = bucket === "corregir" ? item.patch : {};
    return {
      ...base,
      patch,
      before: bucket === "corregir" ? before : {},
      bucket,
      targetStatus,
      duplicateOf: verdict?.duplicateOf,
      reasons,
      excluded: false,
    };
  });

  const counts = {
    aprobar: 0,
    corregir: 0,
    revision_manual: 0,
    no_aprobar: 0,
    duplicado: 0,
    excluded: 0,
    total: results.length,
  };
  for (const result of results) {
    if (result.excluded) {
      counts.excluded += 1;
    } else {
      counts[result.bucket] += 1;
    }
  }

  return { results, counts, unresolvedFields: [...resolver.unresolved] };
}

/** Aplica parches en memoria para re-evaluar sin volver a consultar Kobo (modo simulación). */
export function applyPatchesInMemory(
  records: KoboSubmission[],
  results: RecordResult[],
): KoboSubmission[] {
  const patches = new Map(results.filter((r) => Object.keys(r.patch).length > 0).map((r) => [r.id, r.patch]));
  return records.map((record) => {
    const patch = patches.get(String(record._id));
    return patch ? ({ ...record, ...patch } as KoboSubmission) : record;
  });
}
