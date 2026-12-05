export const MAX_BULK_RECORDS = 500;
export function ensureBulkWithinLimit(affectedCount) {
    if (affectedCount > MAX_BULK_RECORDS) {
        throw new Error(`Esta operación afectaría más de ${MAX_BULK_RECORDS} registros. Por seguridad, necesita confirmación especial.`);
    }
}
export function ensureRequiredString(value, label) {
    if (typeof value !== "string" || !value.trim()) {
        throw new Error(`El campo '${label}' es obligatorio.`);
    }
    return value.trim();
}
export function isCriticalField(fieldName) {
    const normalized = fieldName.toLowerCase();
    return [
        "estado",
        "status",
        "owner",
        "responsable",
        "monto",
        "amount",
        "fecha",
        "date",
    ].some((token) => normalized.includes(token));
}
//# sourceMappingURL=safetyChecks.js.map