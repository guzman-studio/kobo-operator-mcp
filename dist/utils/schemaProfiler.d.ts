import type { KoboSubmission, ProjectSchema } from "../types.js";
export type FieldFunctionalRole = "quantitative" | "string" | "categorical" | "spatial" | "temporal" | "repeat" | "media" | "note" | "calculate" | "metadata" | "unknown";
export interface VariableProfile {
    name: string;
    label: string;
    role: FieldFunctionalRole;
    koboType: string;
    totalSubmissions: number;
    nullCount: number;
    distinctCount: number;
    cardinalityRatio: number;
    isCandidateKey: boolean;
    isSuitableForOutliers: boolean;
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
export declare function classifyFieldRole(type: string, name: string): FieldFunctionalRole;
/**
 * Profiles the schema and observational matrix D = <S, X, R, P>.
 * Computes cardinality ratios, identifies candidate keys, continuous distributions,
 * uniform categorical blocks for entropy, and temporal/spatial topology.
 */
export declare function profileSchemaAndData(schema: ProjectSchema, submissions: KoboSubmission[]): SchemaProfileResult;
