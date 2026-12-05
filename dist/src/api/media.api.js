import { inferMimeType } from "../utils/fileInputs.js";
import { SubmissionsApi } from "./submissions.api.js";
function looksLikeMediaUrl(value) {
    return /(\.jpg|\.jpeg|\.png|\.gif|\.mp3|\.wav|\.mp4|\.pdf|\/media\/)/iu.test(value);
}
function collectMediaFromValue(fieldName, value, references) {
    if (typeof value === "string" && looksLikeMediaUrl(value)) {
        const fileName = value.split("/").pop() ?? `${fieldName}-file`;
        references.push({
            fieldName,
            url: value,
            fileName,
            mimeType: inferMimeType(fileName),
        });
        return;
    }
    if (Array.isArray(value)) {
        for (const item of value) {
            collectMediaFromValue(fieldName, item, references);
        }
        return;
    }
    if (value && typeof value === "object") {
        const record = value;
        const mediaUrl = record.download_url ?? record.url ?? record.downloadUrl;
        if (typeof mediaUrl === "string" && looksLikeMediaUrl(mediaUrl)) {
            const fileName = String(record.filename ?? mediaUrl.split("/").pop() ?? `${fieldName}-file`);
            references.push({
                fieldName,
                url: mediaUrl,
                fileName,
                mimeType: inferMimeType(fileName),
            });
        }
    }
}
export class MediaApi {
    client;
    submissionsApi;
    constructor(client, submissionsApi) {
        this.client = client;
        this.submissionsApi = submissionsApi ?? new SubmissionsApi(client);
    }
    async listSubmissionMedia(projectUid, submissionId) {
        const submission = await this.submissionsApi.getSubmission(projectUid, submissionId);
        return this.extractMediaReferences(submission);
    }
    async getMediaFile(referenceUrl) {
        return this.client.getBinary(referenceUrl);
    }
    extractMediaReferences(submission) {
        const references = [];
        for (const [fieldName, value] of Object.entries(submission)) {
            if (fieldName === "_attachments" || fieldName.startsWith("_")) {
                collectMediaFromValue(fieldName, value, references);
                continue;
            }
            collectMediaFromValue(fieldName, value, references);
        }
        return references;
    }
}
//# sourceMappingURL=media.api.js.map