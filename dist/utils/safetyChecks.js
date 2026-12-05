export const MAX_BULK_RECORDS = 500;
/** Tope de registros por operación masiva: 500 por defecto; configurable con KOBO_MAX_BULK_RECORDS. */
export function getMaxBulkRecords() {
    const configured = Number(process.env.KOBO_MAX_BULK_RECORDS);
    return Number.isFinite(configured) && configured > 0 ? Math.floor(configured) : MAX_BULK_RECORDS;
}
export function ensureBulkWithinLimit(affectedCount) {
    const max = getMaxBulkRecords();
    if (affectedCount > max) {
        throw new Error(`Esta operación afectaría ${affectedCount} registros y el límite por operación es ${max}. ` +
            `Para permitirlo, sube KOBO_MAX_BULK_RECORDS (p. ej. a ${affectedCount}) o divide la operación por rangos de fechas.`);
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