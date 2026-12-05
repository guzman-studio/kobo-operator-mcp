/** Nombre de la pregunta a partir de una ruta como `grupo/repeticion[3]/campo`. */
export function fieldNameFromPath(path) {
    const last = path.split("/").filter(Boolean).pop() ?? path;
    return last.replace(/\[\d+\]$/u, "");
}
export function findDependentCalculations(rows, editedPaths) {
    const edited = new Set(editedPaths.map(fieldNameFromPath));
    const dependents = new Set();
    for (const row of rows) {
        if (!row.name || !row.calculation || edited.has(row.name)) {
            continue;
        }
        for (const field of edited) {
            if (row.calculation.includes(`\${${field}}`)) {
                dependents.add(row.name);
            }
        }
    }
    return [...dependents].sort();
}
//# sourceMappingURL=calculations.js.map