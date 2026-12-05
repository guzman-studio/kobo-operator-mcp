import type { KoboSubmission, SubmissionQueryInput } from "../types.js";
export declare function buildSubmissionQueryObject(params: SubmissionQueryInput, options?: {
    includeValidationStatus?: boolean;
}): Record<string, unknown> | undefined;
export declare function applySubmissionQuery(submissions: KoboSubmission[], params: SubmissionQueryInput): KoboSubmission[];
export declare function isSubmissionValueEmpty(value: unknown): boolean;
