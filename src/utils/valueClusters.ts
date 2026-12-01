import { normalizeText } from "./fieldNormalizer.js";

export type CaseMode = "title" | "upper" | "lower" | "keep";

export interface ValueGroup {
  canonical: string;
  variants: Array<{ value: string; count: number }>;
  total: number;
}

function levenshtein(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let diagonal = prev[0]!;
    prev[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const above = prev[j]!;
      prev[j] = Math.min(prev[j]! + 1, prev[j - 1]! + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = above;
    }
  }
  return prev[b.length]!;
}

export function similarity(a: string, b: string): number {
  const max = Math.max(a.length, b.length);
  return max === 0 ? 1 : 1 - levenshtein(a, b) / max;
}

export function applyCase(value: string, mode: CaseMode): string {
  const clean = value.trim().replace(/\s+/gu, " ");
  if (mode === "upper") {
    return clean.toLocaleUpperCase();
  }
  if (mode === "lower") {
    return clean.toLocaleLowerCase();
  }
  if (mode === "title") {
    return clean
      .toLocaleLowerCase()
      .replace(/(^|[\s'-])(\p{L})/gu, (_m, sep: string, letter: string) => `${sep}${letter.toLocaleUpperCase()}`);
  }
  return clean;
}

/**
 * Agrupa variantes de un mismo valor: mayúsculas/espacios/tildes distintos, errores de tecla (similitud >=
 * `threshold`) y, si `allowSubset`, nombres incompletos (todas las palabras de uno están en el otro).
 * La forma canónica es la variante más usada. No une valores con distinta cantidad de palabras salvo por
 * subconjunto, y no mezcla textos muy cortos por similitud.
 */
export function clusterValues(
  counts: Map<string, number>,
  options: { threshold?: number; allowSubset?: boolean; caseMode?: CaseMode } = {},
): ValueGroup[] {
  const threshold = options.threshold ?? 0.93;
  const caseMode = options.caseMode ?? "keep";
  const entries = [...counts.entries()].filter(([value]) => value.trim() !== "");
  const keys = entries.map(([value]) => normalizeText(value));
  const parent = entries.map((_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]!]!;
      i = parent[i]!;
    }
    return i;
  };
  const union = (a: number, b: number) => {
    parent[find(a)] = find(b);
  };

  for (let i = 0; i < entries.length; i += 1) {
    for (let j = i + 1; j < entries.length; j += 1) {
      const a = keys[i]!;
      const b = keys[j]!;
      if (a === b) {
        union(i, j);
        continue;
      }
      const wa = a.split(" ");
      const wb = b.split(" ");
      if (wa.length === wb.length && Math.min(a.length, b.length) > 4 && similarity(a, b) >= threshold) {
        union(i, j);
      } else if (options.allowSubset && wa.length !== wb.length) {
        const [small, large] = wa.length < wb.length ? [wa, wb] : [wb, wa];
        if (small.length >= 2 && small.every((word) => large.some((other) => other === word || (word.length > 4 && similarity(word, other) >= threshold)))) {
          union(i, j);
        }
      }
    }
  }

  const groups = new Map<number, Array<{ value: string; count: number }>>();
  entries.forEach(([value, count], i) => {
    const root = find(i);
    groups.set(root, [...(groups.get(root) ?? []), { value, count }]);
  });
  return [...groups.values()]
    .map((variants) => {
      variants.sort((x, y) => y.count - x.count || y.value.length - x.value.length);
      const best = applyCase(variants[0]!.value, caseMode);
      return { canonical: best, variants, total: variants.reduce((sum, v) => sum + v.count, 0) };
    })
    .sort((x, y) => y.total - x.total);
}
