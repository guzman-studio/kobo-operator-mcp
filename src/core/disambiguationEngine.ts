import type {
  CandidateItem,
  DisambiguationRequest,
  DisambiguationResult,
} from "../types.js";
import { searchWithFuse } from "../utils/fuzzySearch.js";
import { humanizeFieldName } from "../utils/fieldNormalizer.js";

function chooseLabel(record: Record<string, unknown>): string {
  const preferred = [
    "label",
    "name",
    "title",
    "uid",
    "_id",
    "username",
  ];

  for (const key of preferred) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) {
      return value;
    }
    if (typeof value === "number") {
      return String(value);
    }
  }

  const fallback = Object.values(record).find((value) => typeof value === "string");
  return typeof fallback === "string" ? fallback : "Elemento sin etiqueta";
}

function buildPreview(
  record: Record<string, unknown>,
  previewKeys?: string[],
): Record<string, string> {
  const candidates =
    previewKeys && previewKeys.length > 0
      ? previewKeys
      : Object.keys(record).filter((key) => !key.startsWith("_")).slice(0, 4);

  return candidates.reduce<Record<string, string>>((accumulator, key) => {
    const value = record[key];
    if (
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean"
    ) {
      accumulator[humanizeFieldName(key)] = String(value);
    }
    return accumulator;
  }, {});
}

export class DisambiguationEngine {
  public resolve<TRecord extends Record<string, unknown>>(
    request: DisambiguationRequest<TRecord>,
  ): DisambiguationResult<TRecord> {
    const threshold = request.threshold ?? 0.3;
    const autoResolveThreshold = request.autoResolveThreshold ?? (request.destructive ? 0.95 : 0.85);
    const results = searchWithFuse(
      request.candidates,
      request.query,
      request.fuseKeys,
      threshold,
    ).slice(0, 5);

    if (results.length === 0) {
      return {
        resolved: false,
        message: "No encontré coincidencias claras. Prueba con otros términos.",
      };
    }

    const [first, second] = results;
    if (
      first &&
      first.score >= autoResolveThreshold &&
      (!second || first.score - second.score >= 0.1)
    ) {
      return {
        resolved: true,
        uniqueMatch: first.item,
        message: "Encontré una coincidencia única.",
      };
    }

    const candidates: CandidateItem[] = results.map((result) => ({
      id: String(result.item.id ?? result.item.uid ?? result.item._id ?? result.item._uuid ?? ""),
      label: chooseLabel(result.item),
      score: Number(result.score.toFixed(2)),
      preview: buildPreview(result.item, request.previewKeys),
    }));

    return {
      resolved: false,
      candidates,
      message: `Encontré ${candidates.length} posibles coincidencias. ¿Cuál es la correcta?`,
    };
  }
}
