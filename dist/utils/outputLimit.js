import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const DEFAULT_MAX_OUTPUT_CHARS = 60_000;
/** Tope de caracteres de una respuesta; se cambia con KOBO_MAX_OUTPUT_CHARS (0 = sin tope). */
export function getMaxOutputChars() {
    const raw = process.env.KOBO_MAX_OUTPUT_CHARS;
    if (raw === undefined || raw.trim() === "") {
        return DEFAULT_MAX_OUTPUT_CHARS;
    }
    const value = Number(raw);
    return Number.isFinite(value) && value >= 0 ? Math.floor(value) : DEFAULT_MAX_OUTPUT_CHARS;
}
function shrink(value, depth = 0, maxItems = 20, maxText = 2_000) {
    if (Array.isArray(value)) {
        if (value.length <= maxItems) {
            return value.map((item) => (depth < 2 ? shrink(item, depth + 1, maxItems, maxText) : item));
        }
        return [
            ...value.slice(0, maxItems).map((item) => shrink(item, depth + 1, maxItems, maxText)),
            `… ${value.length - maxItems} elemento(s) más en el archivo completo`,
        ];
    }
    if (typeof value === "string" && value.length > maxText) {
        return `${value.slice(0, maxText)}… (${value.length - maxText} caracteres más en el archivo completo)`;
    }
    if (value && typeof value === "object" && depth < 3) {
        return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, shrink(item, depth + 1, maxItems, maxText)]));
    }
    return value;
}
/**
 * Si la respuesta es demasiado grande, guarda la completa en un archivo y devuelve una versión
 * recortada (primeros elementos de cada lista) con la ruta del archivo. Así ninguna herramienta
 * puede desbordar el contexto del cliente, sin que cada una tenga que implementarlo.
 */
export function limitToolOutput(toolName, result, backupDir) {
    const full = JSON.stringify(result, null, 2);
    const max = getMaxOutputChars();
    if (max === 0 || full.length <= max) {
        return full;
    }
    let file;
    try {
        const dir = join(backupDir, "salidas");
        mkdirSync(dir, { recursive: true });
        file = join(dir, `${toolName}-${Date.now()}.json`);
        writeFileSync(file, full, "utf8");
    }
    catch {
        file = undefined;
    }
    const message = `${result.message ?? ""}\n\n[Respuesta recortada: ${full.length} caracteres.${file ? ` Resultado completo en ${file}` : ""} Usa filtros, campos o paginación para pedir menos.]`;
    // Se recorta cada vez más (listas y textos) hasta que quepa, antes de caer en el extracto de texto.
    let trimmed = { ...result, data: shrink(result.data), message };
    for (const [maxItems, maxText] of [[20, 2_000], [8, 600], [3, 200]]) {
        trimmed = { ...result, data: shrink(result.data, 0, maxItems, maxText), message };
        const attempt = JSON.stringify(trimmed, null, 2);
        if (attempt.length <= max) {
            return attempt;
        }
    }
    const text = JSON.stringify(trimmed, null, 2);
    if (text.length <= max) {
        return text;
    }
    // Aún grande (objetos muy anidados): se conserva el mensaje y un extracto de los datos como texto,
    // para que la respuesta siga siendo JSON válido.
    const budget = Math.max(Math.floor(max / 2), 500);
    const preview = JSON.stringify(result.data ?? null);
    return JSON.stringify({
        ...result,
        data: { extracto: `${preview.slice(0, budget)}…`, caracteresTotales: preview.length },
        message: trimmed.message.slice(0, Math.max(max - budget - 500, 300)),
    }, null, 2);
}
//# sourceMappingURL=outputLimit.js.map