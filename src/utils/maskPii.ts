/**
 * Enmascarado opcional de datos personales en lo que el MCP devuelve al cliente (KOBO_MASK_PII=true).
 * Oculta correos y números largos (documentos, teléfonos) conservando los 2 últimos dígitos, sin tocar
 * identificadores técnicos (`_id`, `uid`, `…Id`), fechas ISO ni rutas con marcas de tiempo. No altera lo
 * que se escribe en Kobo ni los respaldos (necesitan los valores reales para restaurar).
 */
const SKIP_KEYS = /^(_?id|_?uuid|uid|_?ids|_submission_time|_xform_id_string)$|(Id|Ids|Uid|Uuid)$/u;
const EMAIL = /([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/gu;
const LONG_NUMBER = /(?<![\w.-])\d(?:[\s-]?\d){6,}(?!\w)/gu;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/u;

export function isMaskingEnabled(): boolean {
  return ["1", "true", "yes", "si", "sí"].includes((process.env.KOBO_MASK_PII ?? "").trim().toLowerCase());
}

export function maskText(text: string): string {
  return text
    .replace(EMAIL, (_m, first: string, domain: string) => `${first}***@${domain}`)
    .replace(LONG_NUMBER, (match) => {
      if (ISO_DATE.test(match)) {
        return match;
      }
      const digits = match.replace(/\D/gu, "");
      return `${"*".repeat(Math.max(digits.length - 2, 3))}${digits.slice(-2)}`;
    });
}

export function maskValue(value: unknown, key = ""): unknown {
  if (typeof value === "string") {
    return SKIP_KEYS.test(key) ? value : maskText(value);
  }
  if (Array.isArray(value)) {
    return value.map((item) => maskValue(item, key));
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, maskValue(v, k)]));
  }
  return value;
}
