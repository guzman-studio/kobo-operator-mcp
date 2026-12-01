/**
 * Acceso a valores de un envío de Kobo (JSON plano con rutas `grupo/subgrupo/campo`; las repeticiones son
 * arreglos bajo la ruta de la repetición y sus filas usan rutas completas).
 *
 * Sintaxis de ruta:
 *   grupo/campo                       valor simple
 *   grupo/rep[3]/campo                tercera repetición (posición)
 *   grupo/rep[@clave=ABC]/campo       repetición cuyo hijo `clave` vale `ABC` (no cambia si se retiran filas)
 *   grupo/rep[*]/campo                (solo para reglas/expansión) todas las repeticiones
 */
export interface PathSegment {
  name: string;
  index?: number;
  key?: { field: string; value: string };
  all?: boolean;
}

export function parsePath(path: string): PathSegment[] {
  return path
    .split("/")
    .filter(Boolean)
    .map((segment): PathSegment => {
      const keyed = /^(.*)\[@([^=\]]+)=([^\]]*)\]$/u.exec(segment);
      if (keyed) {
        return { name: keyed[1]!, key: { field: keyed[2]!, value: keyed[3]! } };
      }
      const indexed = /^(.*)\[(\d+)\]$/u.exec(segment);
      if (indexed) {
        return { name: indexed[1]!, index: Number(indexed[2]) };
      }
      const all = /^(.*)\[\*\]$/u.exec(segment);
      if (all) {
        return { name: all[1]!, all: true };
      }
      return { name: segment };
    });
}

function asText(value: unknown): string | undefined {
  return value === null || value === undefined || typeof value === "object" ? undefined : String(value);
}

type Row = Record<string, unknown>;

function pickRow(rows: unknown, segment: PathSegment, prefix: string): Row | undefined {
  if (!Array.isArray(rows)) {
    return undefined;
  }
  if (segment.index !== undefined) {
    const row = rows[segment.index - 1];
    return row && typeof row === "object" ? (row as Row) : undefined;
  }
  if (segment.key) {
    const found = rows.find(
      (row) =>
        row && typeof row === "object" && String((row as Row)[`${prefix}/${segment.key!.field}`] ?? "").trim() === segment.key!.value,
    );
    return found ? (found as Row) : undefined;
  }
  return undefined;
}

/** Valor (texto) de una ruta con posición o clave; undefined si no existe. */
export function getRecordValue(record: Row, path: string): string | undefined {
  let current: Row = record;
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
    } else if (segment.all) {
      return undefined;
    }
  }
  return asText(current[prefix]);
}

/**
 * Expande una ruta con `[*]` en todas las rutas concretas con posición (`rep[1]`, `rep[2]`…)
 * junto con su valor. Sin `[*]` devuelve la propia ruta.
 */
export function expandPath(record: Row, path: string): Array<{ path: string; value: string | undefined }> {
  const segments = parsePath(path);
  const at = segments.findIndex((segment) => segment.all);
  if (at < 0) {
    return [{ path, value: getRecordValue(record, path) }];
  }
  const prefix = segments
    .slice(0, at + 1)
    .map((segment) => segment.name)
    .join("/");
  const rows = Array.isArray((record as Row)[prefix]) ? ((record as Row)[prefix] as unknown[]) : [];
  const results: Array<{ path: string; value: string | undefined }> = [];
  for (let index = 1; index <= rows.length; index += 1) {
    const concrete = path.replace(/\[\*\]/u, `[${index}]`);
    results.push(...expandPath(record, concrete));
  }
  return results;
}

/** Cantidad de filas de una repetición (0 si no existe). */
export function repeatLength(record: Row, repeatPath: string): number {
  const rows = record[repeatPath.replace(/\[\*\]$/u, "")];
  return Array.isArray(rows) ? rows.length : 0;
}

/** ¿Existen todas las repeticiones que la ruta nombra por posición o por clave? (sin mirar el campo final) */
export function hasRepeatRows(record: Row, path: string): boolean {
  let current: Row = record;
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
