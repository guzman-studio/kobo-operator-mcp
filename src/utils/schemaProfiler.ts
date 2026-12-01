import type { KoboSubmission, ProjectFieldSchema, ProjectSchema } from "../types.js";
import { isMetadataField } from "./fieldNormalizer.js";

export type FieldFunctionalRole =
  | "quantitative"
  | "string"
  | "categorical"
  | "spatial"
  | "temporal"
  | "repeat"
  | "media"
  | "note"
  | "calculate"
  | "metadata"
  | "unknown";

export interface VariableProfile {
  name: string;
  label: string;
  role: FieldFunctionalRole;
  koboType: string;
  totalSubmissions: number;
  nullCount: number;
  distinctCount: number;
  cardinalityRatio: number; // rho = Distinct / N
  isCandidateKey: boolean; // rho >= 0.95
  isSuitableForOutliers: boolean; // quantitative with >= 5 distinct values
  choiceList?: string;
  optionsCount?: number;
  isRequired: boolean;
  hasRelevantCondition: boolean;
}

export interface CategoricalBlock {
  blockKey: string;
  fieldNames: string[];
  choiceList?: string;
  domainSize: number;
}

export interface SchemaProfileResult {
  variables: Record<string, VariableProfile>;
  candidateKeys: string[];
  quantitativeFields: string[];
  stringFields: string[];
  categoricalFields: string[];
  categoricalBlocks: CategoricalBlock[];
  spatialFields: string[];
  temporalFields: {
    startField?: string;
    endField?: string;
    dateFields: string[];
  };
  repeatGroups: Array<{
    name: string;
    label: string;
    path: string[];
  }>;
  totalSubmissions: number;
}

/**
 * Classifies an XLSForm/KoBo field into a pure functional role based on type and name.
 */
export function classifyFieldRole(type: string, name: string): FieldFunctionalRole {
  if (isMetadataField(name) || name === "__version__" || name === "meta") {
    return "metadata";
  }

  const rawType = (type || "").trim().toLowerCase();

  if (rawType.startsWith("select_one") || rawType.startsWith("select_multiple") || rawType === "select1") {
    return "categorical";
  }

  if (rawType === "integer" || rawType === "decimal" || rawType === "numeric") {
    return "quantitative";
  }

  if (rawType === "text" || rawType === "string") {
    return "string";
  }

  if (rawType === "geopoint" || rawType === "geotrace" || rawType === "geoshape") {
    return "spatial";
  }

  if (["start", "end", "today", "date", "datetime", "time"].includes(rawType)) {
    return "temporal";
  }

  if (rawType === "begin_repeat" || rawType === "repeat") {
    return "repeat";
  }

  if (["image", "photo", "audio", "video", "file"].includes(rawType)) {
    return "media";
  }

  if (rawType === "note") {
    return "note";
  }

  if (rawType === "calculate") {
    return "calculate";
  }

  return "unknown";
}

/**
 * Profiles the schema and observational matrix D = <S, X, R, P>.
 * Computes cardinality ratios, identifies candidate keys, continuous distributions,
 * uniform categorical blocks for entropy, and temporal/spatial topology.
 */
export function profileSchemaAndData(
  schema: ProjectSchema,
  submissions: KoboSubmission[],
): SchemaProfileResult {
  const totalSubmissions = submissions.length;
  const variables: Record<string, VariableProfile> = {};
  const candidateKeys: string[] = [];
  const quantitativeFields: string[] = [];
  const stringFields: string[] = [];
  const categoricalFields: string[] = [];
  const spatialFields: string[] = [];

  let startField: string | undefined;
  let endField: string | undefined;
  const dateFields: string[] = [];

  // 1. Per-variable profiling
  for (const field of schema.fields) {
    const role = classifyFieldRole(field.type, field.name);

    if (role === "note" || role === "calculate") {
      continue;
    }

    // Extract values across submissions
    const values = submissions.map((s) => s[field.name]);
    const validValues = values.filter((v) => v !== null && v !== undefined && v !== "");
    const nullCount = totalSubmissions - validValues.length;

    const distinctValues = new Set(
      validValues.map((v) => (typeof v === "object" ? JSON.stringify(v) : String(v))),
    );
    const distinctCount = distinctValues.size;
    const cardinalityRatio = totalSubmissions > 0 ? distinctCount / totalSubmissions : 0;

    const isCandidateKey =
      (role === "string" || role === "quantitative") &&
      cardinalityRatio >= 0.95 &&
      totalSubmissions >= 2;

    const isSuitableForOutliers = role === "quantitative" && distinctCount >= 4;

    const profile: VariableProfile = {
      name: field.name,
      label: field.label,
      role,
      koboType: field.type,
      totalSubmissions,
      nullCount,
      distinctCount,
      cardinalityRatio,
      isCandidateKey,
      isSuitableForOutliers,
      choiceList: field.choiceList,
      optionsCount: field.options?.length,
      isRequired: Boolean(field.isRequired || field.required === "yes" || field.required === "true"),
      hasRelevantCondition: Boolean(field.relevant && field.relevant.trim() !== ""),
    };

    variables[field.name] = profile;

    if (isCandidateKey) {
      candidateKeys.push(field.name);
    }
    if (role === "quantitative") {
      quantitativeFields.push(field.name);
    } else if (role === "string") {
      stringFields.push(field.name);
    } else if (role === "categorical") {
      categoricalFields.push(field.name);
    } else if (role === "spatial") {
      spatialFields.push(field.name);
    } else if (role === "temporal") {
      const typeLower = field.type.toLowerCase();
      if (typeLower === "start" || field.name.toLowerCase() === "start") {
        startField = field.name;
      } else if (typeLower === "end" || field.name.toLowerCase() === "end") {
        endField = field.name;
      } else {
        dateFields.push(field.name);
      }
    }
  }

  // Fallback telemetry checks if start/end were not explicit questions in schema
  if (!startField && submissions.some((s) => s.start !== undefined)) {
    startField = "start";
  }
  if (!endField && submissions.some((s) => s.end !== undefined)) {
    endField = "end";
  }

  // Spatial fallback: check for _geolocation or geopoint if no explicit spatial field found
  if (spatialFields.length === 0) {
    if (submissions.some((s) => s._geolocation || (s.lat && s.lon) || (s.latitude && s.longitude))) {
      spatialFields.push("_geolocation");
    }
  }

  // 2. Identify contiguous uniform categorical blocks (same choiceList or option domain, >= 3 items)
  const categoricalBlocks: CategoricalBlock[] = [];
  let currentBlockFields: string[] = [];
  let currentChoiceList: string | undefined;

  for (const field of schema.fields) {
    const prof = variables[field.name];
    if (prof && prof.role === "categorical") {
      const cList = prof.choiceList ?? (prof.optionsCount ? `opts_${prof.optionsCount}` : undefined);
      if (currentBlockFields.length === 0) {
        currentBlockFields.push(field.name);
        currentChoiceList = cList;
      } else if (cList && cList === currentChoiceList) {
        currentBlockFields.push(field.name);
      } else {
        if (currentBlockFields.length >= 3) {
          categoricalBlocks.push({
            blockKey: `block_${categoricalBlocks.length + 1}_${currentChoiceList ?? "cat"}`,
            fieldNames: [...currentBlockFields],
            choiceList: currentChoiceList,
            domainSize: variables[currentBlockFields[0]!]?.optionsCount ?? 0,
          });
        }
        currentBlockFields = [field.name];
        currentChoiceList = cList;
      }
    } else {
      if (currentBlockFields.length >= 3) {
        categoricalBlocks.push({
          blockKey: `block_${categoricalBlocks.length + 1}_${currentChoiceList ?? "cat"}`,
          fieldNames: [...currentBlockFields],
          choiceList: currentChoiceList,
          domainSize: variables[currentBlockFields[0]!]?.optionsCount ?? 0,
        });
      }
      currentBlockFields = [];
      currentChoiceList = undefined;
    }
  }

  if (currentBlockFields.length >= 3) {
    categoricalBlocks.push({
      blockKey: `block_${categoricalBlocks.length + 1}_${currentChoiceList ?? "cat"}`,
      fieldNames: [...currentBlockFields],
      choiceList: currentChoiceList,
      domainSize: variables[currentBlockFields[0]!]?.optionsCount ?? 0,
    });
  }

  // 3. Collect repeat groups
  const repeatGroups = (schema.repeats ?? []).map((r) => ({
    name: r.name,
    label: r.label,
    path: r.path,
  }));

  return {
    variables,
    candidateKeys,
    quantitativeFields,
    stringFields,
    categoricalFields,
    categoricalBlocks,
    spatialFields,
    temporalFields: {
      startField,
      endField,
      dateFields,
    },
    repeatGroups,
    totalSubmissions,
  };
}
