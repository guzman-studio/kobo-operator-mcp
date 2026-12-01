import type { KoboLogEntry } from "../types.js";
import type { KoboApiClient } from "./client.js";

export class LogsApi {
  public constructor(private readonly client: KoboApiClient) {}

  public async getProjectLogs(projectUid: string, limit = 20): Promise<KoboLogEntry[]> {
    const logs = await this.client.getAllPages<KoboLogEntry>(`/api/v2/assets/${projectUid}/history/`);
    return logs.slice(0, limit);
  }

  public async getProjectActivity(
    projectUid: string,
    params: {
      limit?: number;
      action?: string;
      actor?: string;
    } = {},
  ): Promise<KoboLogEntry[]> {
    const logs = await this.getProjectLogs(projectUid, params.limit ?? 100);
    return logs
      .filter((entry) =>
        params.action
          ? String(entry.action ?? "").toLowerCase().includes(params.action.toLowerCase())
          : true,
      )
      .filter((entry) =>
        params.actor
          ? String(entry.actor ?? "").toLowerCase().includes(params.actor.toLowerCase())
          : true,
      )
      .slice(0, params.limit ?? 50);
  }

  public async getAccountLogs(limit = 20): Promise<KoboLogEntry[]> {
    const logs = await this.client.getAllPages<KoboLogEntry>("/api/v2/access-logs/");
    return logs.slice(0, limit);
  }
}
