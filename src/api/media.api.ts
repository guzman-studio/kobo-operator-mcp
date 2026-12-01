import { inferMimeType } from "../utils/fileInputs.js";
import type { KoboSubmission } from "../types.js";
import type { KoboApiClient } from "./client.js";
import { SubmissionsApi } from "./submissions.api.js";

export interface KoboMediaReference {
  fieldName: string;
  url: string;
  fileName: string;
  mimeType: string;
}

function looksLikeMediaUrl(value: string): boolean {
  return /(\.jpg|\.jpeg|\.png|\.gif|\.mp3|\.wav|\.mp4|\.pdf|\/media\/)/iu.test(value);
}

function collectMediaFromValue(
  fieldName: string,
  value: unknown,
  references: KoboMediaReference[],
): void {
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
    const record = value as Record<string, unknown>;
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
  private readonly submissionsApi: SubmissionsApi;

  public constructor(
    private readonly client: KoboApiClient,
    submissionsApi?: SubmissionsApi,
  ) {
    this.submissionsApi = submissionsApi ?? new SubmissionsApi(client);
  }

  public async listSubmissionMedia(
    projectUid: string,
    submissionId: string,
  ): Promise<KoboMediaReference[]> {
    const submission = await this.submissionsApi.getSubmission(projectUid, submissionId);
    return this.extractMediaReferences(submission);
  }

  public async getMediaFile(referenceUrl: string): Promise<Buffer> {
    return this.client.getBinary(referenceUrl);
  }

  public extractMediaReferences(submission: KoboSubmission): KoboMediaReference[] {
    const references: KoboMediaReference[] = [];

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
