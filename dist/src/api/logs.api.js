export class LogsApi {
    client;
    constructor(client) {
        this.client = client;
    }
    async getProjectLogs(projectUid, limit = 20) {
        const logs = await this.client.getAllPages(`/api/v2/assets/${projectUid}/history/`);
        return logs.slice(0, limit);
    }
    async getAccountLogs(limit = 20) {
        const logs = await this.client.getAllPages("/api/v2/access-logs/");
        return logs.slice(0, limit);
    }
}
//# sourceMappingURL=logs.api.js.map