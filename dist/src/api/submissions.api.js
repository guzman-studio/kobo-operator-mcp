import { ensureBulkWithinLimit } from "../utils/safetyChecks.js";
function buildKoboQuery(params) {
    const query = {};
    if (params.query) {
        query.$text = params.query;
    }
    if (params.filters) {
        for (const [field, value] of Object.entries(params.filters)) {
            query[field] = value;
        }
    }
    if (params.dateRange?.gte || params.dateRange?.lte) {
        query._submission_time = {
            ...(params.dateRange.gte ? { $gte: params.dateRange.gte } : {}),
            ...(params.dateRange.lte ? { $lte: params.dateRange.lte } : {}),
        };
    }
    return Object.keys(query).length > 0 ? query : undefined;
}
export class SubmissionsApi {
    client;
    constructor(client) {
        this.client = client;
    }
    async listSubmissions(projectUid, params = {}) {
        const query = buildKoboQuery(params);
        return this.client.get(`/api/v2/assets/${projectUid}/data/`, {
            ...(query ? { query: JSON.stringify(query) } : {}),
            ...(params.validationStatus ? { validation_status: params.validationStatus } : {}),
            ...(params.limit ? { limit: params.limit } : {}),
            ...(typeof params.offset === "number" ? { start: params.offset } : {}),
            ...(params.fields ? { fields: JSON.stringify(params.fields) } : {}),
        });
    }
    async getSubmission(projectUid, submissionId) {
        return this.client.get(`/api/v2/assets/${projectUid}/data/${submissionId}/`);
    }
    async editSubmission(projectUid, submissionId, changes) {
        return this.client.patch(`/api/v2/assets/${projectUid}/data/${submissionId}/`, changes);
    }
    async deleteSubmission(projectUid, submissionId) {
        await this.client.delete(`/api/v2/assets/${projectUid}/data/${submissionId}/`);
    }
    async bulkEdit(projectUid, filter, changes) {
        const { results } = await this.listSubmissions(projectUid, {
            filters: filter,
            limit: 500,
        });
        ensureBulkWithinLimit(results.length);
        let updated = 0;
        let failed = 0;
        const failures = [];
        for (const submission of results) {
            try {
                await this.editSubmission(projectUid, String(submission._id), changes);
                updated += 1;
            }
            catch (error) {
                failed += 1;
                failures.push(`No se pudo actualizar el registro ${submission._id}: ${error instanceof Error ? error.message : "error desconocido"}`);
            }
        }
        return { updated, failed, failures };
    }
    async bulkDelete(projectUid, filter) {
        const { results } = await this.listSubmissions(projectUid, {
            filters: filter,
            limit: 500,
        });
        ensureBulkWithinLimit(results.length);
        let deleted = 0;
        let failed = 0;
        const failures = [];
        for (const submission of results) {
            try {
                await this.deleteSubmission(projectUid, String(submission._id));
                deleted += 1;
            }
            catch (error) {
                failed += 1;
                failures.push(`No se pudo eliminar el registro ${submission._id}: ${error instanceof Error ? error.message : "error desconocido"}`);
            }
        }
        return { deleted, failed, failures };
    }
    async setValidationStatus(projectUid, submissionId, status) {
        return this.client.patch(`/api/v2/assets/${projectUid}/data/${submissionId}/validation_status/`, {
            validation_status: status,
        });
    }
}
//# sourceMappingURL=submissions.api.js.map