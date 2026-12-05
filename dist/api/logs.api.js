export class LogsApi {
    client;
    constructor(client) {
        this.client = client;
    }
    async getProjectLogs(projectUid, limit = 20) {
        const logs = await this.client.getAllPages(`/api/v2/assets/${projectUid}/history/`);
        return logs.slice(0, limit);
    }
    async getProjectActivity(projectUid, params = {}) {
        const logs = await this.getProjectLogs(projectUid, params.limit ?? 100);
        return logs
            .filter((entry) => params.action
            ? String(entry.action ?? "").toLowerCase().includes(params.action.toLowerCase())
            : true)
            .filter((entry) => params.actor
            ? String(entry.actor ?? "").toLowerCase().includes(params.actor.toLowerCase())
            : true)
            .slice(0, params.limit ?? 50);
    }
    async getAccountLogs(limit = 20) {
        const logs = await this.client.getAllPages("/api/v2/access-logs/");
        return logs.slice(0, limit);
    }
}
//# sourceMappingURL=logs.api.js.map