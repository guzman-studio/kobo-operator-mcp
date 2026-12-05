function sleep(ms) {
    return new Promise((resolve) => {
        setTimeout(resolve, ms);
    });
}
export class ExportsApi {
    client;
    constructor(client) {
        this.client = client;
    }
    async listExports(projectUid) {
        return this.client.getAllPages(`/api/v2/assets/${projectUid}/export-settings/`);
    }
    async createExport(projectUid, payload) {
        return this.client.post(`/api/v2/assets/${projectUid}/export-settings/`, {
            name: payload.name ?? `export-${payload.format}-${Date.now()}`,
            export_type: payload.format,
            lang: payload.lang ?? "_default",
            group_sep: payload.groupSep ?? "/",
            hierarchy_in_labels: true,
            multiple_select: "both",
            include_media_url: payload.includeMedia ?? false,
            include_groups: payload.includeGroups ?? false,
            fields_from_all_versions: false,
            query: payload.validationStatus && payload.validationStatus !== "all"
                ? { _validation_status: payload.validationStatus }
                : {},
            ...(payload.fields?.length ? { fields: payload.fields } : {}),
        });
    }
    async getExport(projectUid, exportId) {
        return this.client.get(`/api/v2/assets/${projectUid}/export-settings/${exportId}/`);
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
    async getOrCreateSyncExport(projectUid, format, name) {
        const exports = await this.listExports(projectUid);
        const existing = exports.find((item) => item.export_type === format && (!name || item.name === name));
        const exportSetting = existing ??
            (await this.createExport(projectUid, {
                format,
                name,
            }));
        const identifier = exportSetting.uid ?? exportSetting.id;
        return {
            exportSetting,
            url: this.client.resolveUrl(`/api/v2/assets/${projectUid}/export-settings/${identifier}/data/?format=${format}`),
        };
    }
}
//# sourceMappingURL=exports.api.js.map