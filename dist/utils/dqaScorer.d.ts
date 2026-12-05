import type { KoboSubmission, ProjectSchema } from "../types.js";
import { type SchemaProfileResult } from "./schemaProfiler.js";
export interface QualityTensor {
    completitud: number;
    unicidad: number;
    distribucion: number;
    estructural: number;
    temporal: number;
    entropia: number;
}
export interface DimensionWeights {
    completitud: number;
    unicidad: number;
    distribucion: number;
    estructural: number;
    temporal: number;
    entropia: number;
}
export declare const DEFAULT_WEIGHTS: DimensionWeights;
export interface RecordDqaEvaluation {
    submissionId: string;
    tensor: QualityTensor;
    score: number;
    status: "approved" | "pending" | "not_approved";
    explanations: {
        completitud: string[];
        unicidad: string[];
        distribucion: string[];
        estructural: string[];
        temporal: string[];
        entropia: string[];
    };
}
export interface DqaScoringResult {
    evaluations: RecordDqaEvaluation[];
    summary: {
        totalRecords: number;
        approvedCount: number;
        pendingCount: number;
        notApprovedCount: number;
        meanScore: number;
        medianScore: number;
        minScore: number;
        maxScore: number;
        scoreHistogram: Array<{
            bin: string;
            count: number;
        }>;
        dimensionAveragePenalties: QualityTensor;
    };
    profile: SchemaProfileResult;
}
/**
 * Evaluates the complete DQA tensor e_i and scalar score Q_i for all submissions.
 */
export declare function evaluateDqa(schema: ProjectSchema, submissions: KoboSubmission[], weights?: DimensionWeights): DqaScoringResult;
