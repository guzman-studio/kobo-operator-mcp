export function parsePath(path) {
    return path
        .split("/")
        .filter(Boolean)
        .map((segment) => {
        const keyed = /^(.*)\[@([^=\]]+)=([^\]]*)\]$/u.exec(segment);
        if (keyed) {
            return { name: keyed[1], key: { field: keyed[2], value: keyed[3] } };
        }
        const indexed = /^(.*)\[(\d+)\]$/u.exec(segment);
        if (indexed) {
            return { name: indexed[1], index: Number(indexed[2]) };
        }
        const all = /^(.*)\[\*\]$/u.exec(segment);
        if (all) {
            return { name: all[1], all: true };
        }
        return { name: segment };
    });
}
function asText(value) {
    return value === null || value === undefined || typeof value === "object" ? undefined : String(value);
}
function pickRow(rows, segment, prefix) {
    if (!Array.isArray(rows)) {
        return undefined;
    }
    if (segment.index !== undefined) {
        const row = rows[segment.index - 1];
        return row && typeof row === "object" ? row : undefined;
    }
    if (segment.key) {
        const found = rows.find((row) => row && typeof row === "object" && String(row[`${prefix}/${segment.key.field}`] ?? "").trim() === segment.key.value);
        return found ? found : undefined;
    }
    return undefined;
}
/** Valor (texto) de una ruta con posición o clave; undefined si no existe. */
export function getRecordValue(record, path) {
    let current = record;
    let prefix = "";
    const segments = parsePath(path);
    for (const [position, segment] of segments.entries()) {
        prefix = prefix ? `${prefix}/${segment.name}` : segment.name;
        if (segment.index !== undefined || segment.key) {
            const row = pickRow(current[prefix], segment, prefix);
            if (!row) {
                return undefined;
            }
            current = row;
            if (position === segments.length - 1) {
                return undefined;
            }
        }
        else if (segment.all) {
            return undefined;
        }
    }
    return asText(current[prefix]);
}
/**
 * Expande una ruta con `[*]` en todas las rutas concretas con posición (`rep[1]`, `rep[2]`…)
 * junto con su valor. Sin `[*]` devuelve la propia ruta.
 */
export function expandPath(record, path) {
    const segments = parsePath(path);
    const at = segments.findIndex((segment) => segment.all);
    if (at < 0) {
        return [{ path, value: getRecordValue(record, path) }];
    }
    const prefix = segments
        .slice(0, at + 1)
        .map((segment) => segment.name)
        .join("/");
    const rows = Array.isArray(record[prefix]) ? record[prefix] : [];
    const results = [];
    for (let index = 1; index <= rows.length; index += 1) {
        const concrete = path.replace(/\[\*\]/u, `[${index}]`);
        results.push(...expandPath(record, concrete));
    }
    return results;
}
/** Cantidad de filas de una repetición (0 si no existe). */
export function repeatLength(record, repeatPath) {
    const rows = record[repeatPath.replace(/\[\*\]$/u, "")];
    return Array.isArray(rows) ? rows.length : 0;
}
/** ¿Existen todas las repeticiones que la ruta nombra por posición o por clave? (sin mirar el campo final) */
export function hasRepeatRows(record, path) {
    let current = record;
    let prefix = "";
    for (const segment of parsePath(path)) {
        prefix = prefix ? `${prefix}/${segment.name}` : segment.name;
        if (segment.index !== undefined || segment.key) {
            const row = pickRow(current[prefix], segment, prefix);
            if (!row) {
                return false;
            }
            current = row;
        }
    }
    return true;
}
//# sourceMappingURL=recordPath.js.map