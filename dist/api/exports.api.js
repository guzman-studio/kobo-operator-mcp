import { isKoboApiError } from "./client.js";
import { buildSubmissionQueryObject } from "../utils/submissionQuery.js";
function sleep(ms) {
    return new Promise((resolve) => {
        setTimeout(resolve, ms);
    });
}
/** Kobo solo acepta both | summary | details; los alias antiguos se traducen para no fallar con HTTP 400. */
export function normalizeMultipleSelect(value) {
    if (value === "details") {
        return "details";
    }
    if (value === "summary" || value === "labels" || value === "names") {
        return "summary";
    }
    return "both";
}
export class ExportsApi {
    client;
    /** Descarga el archivo de una exportación con el token de la cuenta (la URL sola exige autenticación). */
    async downloadExportFile(url) {
        return this.client.getBinary(url);
    }
    constructor(client) {
        this.client = client;
    }
    getExportType(exportRecord) {
        return exportRecord.export_type ?? exportRecord.export_settings?.type ?? exportRecord.data?.type;
    }
    buildExportBody(payload) {
        const query = buildSubmissionQueryObject(payload, {
            includeValidationStatus: true,
        });
        return {
            name: payload.name ?? null,
            type: payload.format,
            // useLabels=false → encabezados con el nombre técnico (_xml); antes solo cambiaba la jerarquía y las columnas seguían con etiquetas.
            lang: payload.lang ?? (payload.useLabels === false ? "_xml" : "_default"),
            group_sep: payload.groupSep ?? "/",
            hierarchy_in_labels: payload.hierarchyInLabels ?? payload.useLabels ?? true,
            multiple_select: normalizeMultipleSelect(payload.multipleSelect),
            include_media_url: payload.includeMedia ?? false,
            fields_from_all_versions: payload.includeAllVersions ?? false,
            query: query ?? {},
            ...(payload.fields?.length ? { fields: payload.fields } : {}),
        };
    }
    async listExports(projectUid) {
        return this.client.getAllPages(`/api/v2/assets/${projectUid}/export-settings/`);
    }
    async createExport(projectUid, payload) {
        return this.client.post(`/api/v2/assets/${projectUid}/exports/`, this.buildExportBody(payload));
    }
    async getExport(projectUid, exportId) {
        try {
            return await this.client.get(`/api/v2/assets/${projectUid}/exports/${exportId}/`);
        }
        catch (error) {
            if (!isKoboApiError(error) || error.status !== 404) {
                throw error;
            }
        }
        return this.client.get(`/api/v2/assets/${projectUid}/export-settings/${exportId}/`);
    }
    async deleteExport(projectUid, exportId) {
        try {
            await this.client.delete(`/api/v2/assets/${projectUid}/exports/${exportId}/`);
            return;
        }
        catch (error) {
            if (!isKoboApiError(error) || error.status !== 404) {
                throw error;
            }
        }
        await this.client.delete(`/api/v2/assets/${projectUid}/export-settings/${exportId}/`);
    }
    async waitForExport(projectUid, exportId, maxAttempts = 30, intervalMs = 2_000) {
        for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
            const current = await this.getExport(projectUid, exportId);
            if (current.status === "complete" || current.status === "error") {
                return current;
            }
            await sleep(intervalMs);
        }
        return this.getExport(projectUid, exportId);
    }
    async getOrCreateSyncExport(projectUid, format, name, options = {}) {
        const exports = await this.listExports(projectUid);
        const existing = exports.find((item) => this.getExportType(item) === format && (!name || item.name === name));
        const exportSetting = existing ??
            (await this.client.post(`/api/v2/assets/${projectUid}/export-settings/`, {
                name,
                export_settings: this.buildExportBody({
                    ...options,
                    format,
                    name,
                }),
            }));
        const downloadUrl = format === "csv" ? exportSetting.data_url_csv : exportSetting.data_url_xlsx;
        return {
            exportSetting,
            url: downloadUrl ??
                this.client.resolveUrl(`/api/v2/assets/${projectUid}/export-settings/${exportSetting.uid ?? exportSetting.id}/data.${format === "csv" ? "csv" : "xlsx"}`),
        };
    }
}
//# sourceMappingURL=exports.api.js.map