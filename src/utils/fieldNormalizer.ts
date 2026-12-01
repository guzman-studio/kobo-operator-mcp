const accentMap: Record<string, string> = {
  á: "a",
  é: "e",
  í: "i",
  ó: "o",
  ú: "u",
  ñ: "n",
};

export function normalizeText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[áéíóúñ]/g, (match) => accentMap[match] ?? match)
    .replace(/[^a-z0-9\s_]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function slugifyFieldName(label: string): string {
  return normalizeText(label).replace(/\s+/g, "_");
}

export function humanizeFieldName(fieldName: string): string {
  return fieldName
    .replace(/^_+/, "")
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\w/u, (letter) => letter.toUpperCase());
}

export function isMetadataField(fieldName: string): boolean {
  return fieldName.startsWith("_");
}
