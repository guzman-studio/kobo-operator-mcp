import type { CandidateItem, KoboExportSetting, KoboLogEntry, KoboPermissionAssignment, KoboProject, KoboSubmission, KoboToolArtifact, ProjectSchema } from "../types.js";
export declare class ResponseFormatter {
    formatProjects(projects: KoboProject[]): string;
    formatSubmission(submission: KoboSubmission): string;
    formatCandidates(candidates: CandidateItem[]): string;
    formatBulkResult(action: "actualizar" | "eliminar" | "revocar", successCount: number, failedCount: number, failures?: string[]): string;
    formatPermissions(assignments: KoboPermissionAssignment[]): string;
    formatLogs(entries: KoboLogEntry[]): string;
    formatExport(exportSetting: KoboExportSetting): string;
    formatSchema(schema: ProjectSchema): string;
    formatArtifacts(artifacts: KoboToolArtifact[]): string;
    formatError(error: unknown): string;
    private isApiError;
}
