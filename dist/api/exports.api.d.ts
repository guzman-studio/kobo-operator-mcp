import type { KoboExportSetting, KoboValidationStatus, SubmissionQueryInput } from "../types.js";
import type { KoboApiClient } from "./client.js";
export interface CreateExportPayload {
    format: "xls" | "csv" | "geojson" | "spss_labels" | "stata_labels";
    includeMedia?: boolean;
    includeAllVersions?: boolean;
    useLabels?: boolean;
    fields?: string[];
    validationStatus?: KoboValidationStatus | "all";
    query?: string;
    filters?: Record<string, unknown>;
    dateRange?: SubmissionQueryInput["dateRange"];
    lang?: string;
    name?: string;
    groupSep?: string;
    /** Valores nativos de Kobo: both | summary | details. "labels" y "names" se aceptan como alias de summary. */
    multipleSelect?: "both" | "summary" | "details" | "labels" | "names";
    /** Antepone los grupos a las etiquetas de columna. Por defecto sigue a `useLabels`. */
    hierarchyInLabels?: boolean;
}
/** Kobo solo acepta both | summary | details; los alias antiguos se traducen para no fallar con HTTP 400. */
export declare function normalizeMultipleSelect(value: CreateExportPayload["multipleSelect"]): "both" | "summary" | "details";
export declare class ExportsApi {
    private readonly client;
    /** Descarga el archivo de una exportación con el token de la cuenta (la URL sola exige autenticación). */
    downloadExportFile(url: string): Promise<Buffer>;
    constructor(client: KoboApiClient);
    private getExportType;
    private buildExportBody;
    listExports(projectUid: string): Promise<KoboExportSetting[]>;
    createExport(projectUid: string, payload: CreateExportPayload): Promise<KoboExportSetting>;
    getExport(projectUid: string, exportId: string | number): Promise<KoboExportSetting>;
    deleteExport(projectUid: string, exportId: string | number): Promise<void>;
    waitForExport(projectUid: string, exportId: string | number, maxAttempts?: number, intervalMs?: number): Promise<KoboExportSetting>;
    getOrCreateSyncExport(projectUid: string, format: "xls" | "csv", name?: string, options?: Omit<CreateExportPayload, "format" | "name">): Promise<{
        exportSetting: KoboExportSetting;
        url: string;
    }>;
}
