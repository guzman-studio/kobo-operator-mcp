import type { AuditSnapshotBatch, DuplicateSubmissionGroup, KoboLogEntry, KoboSubmission, ProjectSchema, ReviewIssue, ReviewQueueItem } from "../types.js";
export interface QualityCheckRule {
    kind: "required_fields" | "key_fields_not_empty" | "missing_media" | "missing_gps" | "gps_low_precision" | "gps_out_of_bounds" | "duplicates" | "numeric_range" | "invalid_id_value" | "invalid_name_value";
    fields?: string[];
    field?: string;
    min?: number;
    max?: number;
    matchBy?: string[];
    maxAccuracyMeters?: number;
    boundingBox?: {
        minLat: number;
        maxLat: number;
        minLon: number;
        maxLon: number;
    };
    invalidValues?: string[];
    expectedLength?: number;
}
export declare function buildDuplicateGroups(submissions: KoboSubmission[], matchBy: string[]): DuplicateSubmissionGroup[];
export declare function collectQualityIssues(submission: KoboSubmission, schema: ProjectSchema, rules: QualityCheckRule[], duplicateGroups?: DuplicateSubmissionGroup[]): ReviewIssue[];
export declare function buildReviewQueue(submissions: KoboSubmission[], schema: ProjectSchema, rules: QualityCheckRule[]): ReviewQueueItem[];
export declare function buildDistribution(submissions: KoboSubmission[], field: string, topN?: number): Array<{
    value: string;
    count: number;
}>;
export declare function buildGroupCounts(submissions: KoboSubmission[], groupBy: string[]): Array<{
    key: string;
    values: Record<string, string>;
    count: number;
}>;
export declare function buildValidationSummary(submissions: KoboSubmission[]): Array<{
    status: string;
    count: number;
}>;
export declare function buildLineage(submissionId: string, auditBatches: AuditSnapshotBatch[], logs: KoboLogEntry[]): Array<Record<string, string>>;
export declare function mergeSubmissionRecords(primary: KoboSubmission, secondaryRecords: KoboSubmission[], strategy: "fill_blanks_only" | "source_wins"): Record<string, unknown>;
