import { normalizeText } from "./fieldNormalizer.js";

export type BulkStandardizeStrategy =
  | "trim"
  | "collapse_spaces"
  | "lowercase"
  | "uppercase"
  | "titlecase"
  | "normalize_accents"
  | "map_values";

export type BulkCleanAction =
  | "clear"
  | "trim_whitespace"
  | "collapse_spaces"
  | "mask_email"
  | "mask_phone";

function titleCase(value: string): string {
  return value
    .toLowerCase()
    .split(/\s+/u)
    .map((part) => (part ? part[0]!.toUpperCase() + part.slice(1) : part))
    .join(" ");
}

function removeAccents(value: string): string {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

function maskEmail(value: string): string {
  const [user, domain] = value.split("@");
  if (!user || !domain) {
    return value;
  }

  const visible = user.slice(0, 1);
  return `${visible}${"*".repeat(Math.max(user.length - 1, 1))}@${domain}`;
}

function maskPhone(value: string): string {
  const digits = value.replace(/\D/gu, "");
  if (digits.length < 4) {
    return "*".repeat(digits.length || value.length);
  }

  const visible = digits.slice(-4);
  return `${"*".repeat(Math.max(digits.length - 4, 1))}${visible}`;
}

export function applyStandardization(
  value: unknown,
  strategy: BulkStandardizeStrategy,
  valueMap?: Record<string, string>,
): unknown {
  if (typeof value !== "string") {
    return value;
  }

  if (strategy === "map_values") {
    return (
      valueMap?.[value] ??
      valueMap?.[value.trim()] ??
      valueMap?.[normalizeText(value)] ??
      value
    );
  }

  switch (strategy) {
    case "trim":
      return value.trim();
    case "collapse_spaces":
      return value.trim().replace(/\s+/gu, " ");
    case "lowercase":
      return value.toLowerCase();
    case "uppercase":
      return value.toUpperCase();
    case "titlecase":
      return titleCase(value.trim().replace(/\s+/gu, " "));
    case "normalize_accents":
      return removeAccents(value);
    default:
      return value;
  }
}

export function applyCleaning(value: unknown, action: BulkCleanAction): unknown {
  if (action === "clear") {
    return "";
  }

  if (typeof value !== "string") {
    return value;
  }

  switch (action) {
    case "trim_whitespace":
      return value.trim();
    case "collapse_spaces":
      return value.trim().replace(/\s+/gu, " ");
    case "mask_email":
      return maskEmail(value.trim());
    case "mask_phone":
      return maskPhone(value);
    default:
      return value;
  }
}
