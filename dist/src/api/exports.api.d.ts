import type { KoboExportSetting } from "../types.js";
import type { KoboApiClient } from "./client.js";
export declare class ExportsApi {
    private readonly client;
    constructor(client: KoboApiClient);
    listExports(projectUid: string): Promise<KoboExportSetting[]>;
    createExport(projectUid: string, payload: {
        format: "xlsx" | "csv" | "geojson" | "spss_labels" | "stata_labels";
        includeMedia?: boolean;
        fields?: string[];
        validationStatus?: "approved" | "not_approved" | "all";
        lang?: string;
        name?: string;
        groupSep?: string;
        includeGroups?: boolean;
    }): Promise<KoboExportSetting>;
    getExport(projectUid: string, exportId: string | number): Promise<KoboExportSetting>;
    waitForExport(projectUid: string, exportId: string | number, maxAttempts?: number, intervalMs?: number): Promise<KoboExportSetting>;
    getOrCreateSyncExport(projectUid: string, format: "xlsx" | "csv", name?: string): Promise<{
        exportSetting: KoboExportSetting;
        url: string;
    }>;
}
