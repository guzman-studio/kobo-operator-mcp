const accentMap = {
    á: "a",
    é: "e",
    í: "i",
    ó: "o",
    ú: "u",
    ñ: "n",
};
export function normalizeText(value) {
    return value
        .trim()
        .toLowerCase()
        .replace(/[áéíóúñ]/g, (match) => accentMap[match] ?? match)
        .replace(/[^a-z0-9\s_]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}
export function slugifyFieldName(label) {
    return normalizeText(label).replace(/\s+/g, "_");
}
export function humanizeFieldName(fieldName) {
    return fieldName
        .replace(/^_+/, "")
        .replace(/_/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .replace(/^\w/u, (letter) => letter.toUpperCase());
}
export function isMetadataField(fieldName) {
    return fieldName.startsWith("_");
}
//# sourceMappingURL=fieldNormalizer.js.map