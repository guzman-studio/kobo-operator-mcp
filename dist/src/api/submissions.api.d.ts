import type { KoboSubmission } from "../types.js";
import type { KoboApiClient } from "./client.js";
export interface SubmissionListParams {
    query?: string;
    filters?: Record<string, unknown>;
    dateRange?: {
        gte?: string;
        lte?: string;
    };
    validationStatus?: "approved" | "rejected" | "pending" | "not_approved";
    limit?: number;
    offset?: number;
    fields?: string[];
}
interface PaginatedSubmissionsResponse {
    count: number;
    results: KoboSubmission[];
}
export declare class SubmissionsApi {
    private readonly client;
    constructor(client: KoboApiClient);
    listSubmissions(projectUid: string, params?: SubmissionListParams): Promise<PaginatedSubmissionsResponse>;
    getSubmission(projectUid: string, submissionId: string): Promise<KoboSubmission>;
    editSubmission(projectUid: string, submissionId: string, changes: Record<string, unknown>): Promise<KoboSubmission>;
    deleteSubmission(projectUid: string, submissionId: string): Promise<void>;
    bulkEdit(projectUid: string, filter: Record<string, unknown>, changes: Record<string, unknown>): Promise<{
        updated: number;
        failed: number;
        failures: string[];
    }>;
    bulkDelete(projectUid: string, filter: Record<string, unknown>): Promise<{
        deleted: number;
        failed: number;
        failures: string[];
    }>;
    setValidationStatus(projectUid: string, submissionId: string, status: "approved" | "rejected" | "pending" | "not_approved"): Promise<KoboSubmission>;
}
export {};
