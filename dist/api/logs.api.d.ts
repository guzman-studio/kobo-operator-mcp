import type { KoboLogEntry } from "../types.js";
import type { KoboApiClient } from "./client.js";
export declare class LogsApi {
    private readonly client;
    constructor(client: KoboApiClient);
    getProjectLogs(projectUid: string, limit?: number): Promise<KoboLogEntry[]>;
    getProjectActivity(projectUid: string, params?: {
        limit?: number;
        action?: string;
        actor?: string;
    }): Promise<KoboLogEntry[]>;
    getAccountLogs(limit?: number): Promise<KoboLogEntry[]>;
}
