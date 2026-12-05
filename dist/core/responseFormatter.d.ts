import type { BulkFileAnalysis, BulkColumnMapping, CandidateItem, DataDictionaryEntry, DuplicateSubmissionGroup, KoboDeploymentSummary, KoboEffectivePermissions, KoboExportSetting, KoboLiveLinks, KoboLogEntry, KoboPermissionAssignment, KoboProject, KoboSubmission, KoboToolArtifact, ProjectFieldSchema, ProjectSchema, ReviewQueueItem, SubmissionUpsertResult } from "../types.js";
export declare class ResponseFormatter {
    formatProjects(projects: KoboProject[]): string;
    formatProject(project: KoboProject): string;
    formatSubmission(submission: KoboSubmission): string;
    formatCandidates(candidates: CandidateItem[]): string;
    formatBulkResult(action: "actualizar" | "eliminar" | "revocar" | "crear", successCount: number, failedCount: number, failures?: string[]): string;
    formatBulkAnalysis(analysis: BulkFileAnalysis, mode: "preview" | "validate"): string;
    formatColumnMappings(mappings: BulkColumnMapping[]): string;
    formatUpsertResult(result: SubmissionUpsertResult): string;
    formatPermissions(assignments: KoboPermissionAssignment[]): string;
    formatEffectivePermissions(summary: KoboEffectivePermissions): string;
    formatLogs(entries: KoboLogEntry[]): string;
    formatExport(exportSetting: KoboExportSetting): string;
    formatExportList(exports: KoboExportSetting[]): string;
    formatSchema(schema: ProjectSchema): string;
    formatDataDictionary(schema: ProjectSchema, entries: DataDictionaryEntry[]): string;
    formatFields(fields: ProjectFieldSchema[]): string;
    formatDeployment(summary: KoboDeploymentSummary): string;
    formatLiveLinks(links: KoboLiveLinks): string;
    formatAnalysisResult(mode: "count" | "group_count" | "distribution" | "validation_summary", data: {
        totalMatched: number;
        rows?: Array<Record<string, unknown>>;
        count?: number;
    }): string;
    formatReviewQueue(queue: ReviewQueueItem[]): string;
    formatDuplicateGroups(groups: DuplicateSubmissionGroup[]): string;
    formatLineage(events: Array<Record<string, string>>): string;
    formatFormDiff(diff: {
        addedFields: string[];
        removedFields: string[];
        changedFields: Array<{
            field: string;
            changes: string[];
        }>;
        titleChanged: boolean;
    }): string;
    formatArtifacts(artifacts: KoboToolArtifact[]): string;
    formatError(error: unknown): string;
    private isApiError;
}
