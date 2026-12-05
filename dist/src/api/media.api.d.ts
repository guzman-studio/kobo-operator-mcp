import type { KoboSubmission } from "../types.js";
import type { KoboApiClient } from "./client.js";
import { SubmissionsApi } from "./submissions.api.js";
export interface KoboMediaReference {
    fieldName: string;
    url: string;
    fileName: string;
    mimeType: string;
}
export declare class MediaApi {
    private readonly client;
    private readonly submissionsApi;
    constructor(client: KoboApiClient, submissionsApi?: SubmissionsApi);
    listSubmissionMedia(projectUid: string, submissionId: string): Promise<KoboMediaReference[]>;
    getMediaFile(referenceUrl: string): Promise<Buffer>;
    extractMediaReferences(submission: KoboSubmission): KoboMediaReference[];
}
