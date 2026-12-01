/**
 * Al reenviar un envío por OpenRosa, Kobo NO recalcula los campos `calculate` del formulario.
 * Esta utilidad indica cuáles dependen de los campos editados para avisar al usuario.
 */
export interface CalculationRow {
  name?: string;
  type?: string;
  calculation?: string;
}

/** Nombre de la pregunta a partir de una ruta como `grupo/repeticion[3]/campo`. */
export function fieldNameFromPath(path: string): string {
  const last = path.split("/").filter(Boolean).pop() ?? path;
  return last.replace(/\[\d+\]$/u, "");
}

export function findDependentCalculations(rows: CalculationRow[], editedPaths: string[]): string[] {
  const edited = new Set(editedPaths.map(fieldNameFromPath));
  const dependents = new Set<string>();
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
