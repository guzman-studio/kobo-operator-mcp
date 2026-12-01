import Fuse from "fuse.js";

export function searchWithFuse<TItem extends Record<string, unknown>>(
  items: TItem[],
  query: string,
  keys: string[],
  threshold = 0.35,
): Array<{ item: TItem; score: number }> {
  if (!query.trim()) {
    return items.map((item) => ({ item, score: 1 }));
  }

  const fuse = new Fuse(items, {
    includeScore: true,
    keys,
    threshold,
    ignoreLocation: true,
  });

  return fuse.search(query).map((result) => ({
    item: result.item,
    score: 1 - (result.score ?? 1),
  }));
}
