import { isKoboApiError } from "./client.js";
import type {
  KoboExportSetting,
  KoboValidationStatus,
  SubmissionQueryInput,
} from "../types.js";
import { buildSubmissionQueryObject } from "../utils/submissionQuery.js";
import type { KoboApiClient } from "./client.js";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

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
export function normalizeMultipleSelect(value: CreateExportPayload["multipleSelect"]): "both" | "summary" | "details" {
  if (value === "details") {
    return "details";
  }
  if (value === "summary" || value === "labels" || value === "names") {
    return "summary";
  }
  return "both";
}

export class ExportsApi {
  /** Descarga el archivo de una exportación con el token de la cuenta (la URL sola exige autenticación). */
  public async downloadExportFile(url: string): Promise<Buffer> {
    return this.client.getBinary(url);
  }

  public constructor(private readonly client: KoboApiClient) {}

  private getExportType(exportRecord: KoboExportSetting): string | undefined {
    return exportRecord.export_type ?? exportRecord.export_settings?.type ?? exportRecord.data?.type;
  }

  private buildExportBody(payload: CreateExportPayload): Record<string, unknown> {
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

  public async listExports(projectUid: string): Promise<KoboExportSetting[]> {
    return this.client.getAllPages<KoboExportSetting>(
      `/api/v2/assets/${projectUid}/export-settings/`,
    );
  }

  public async createExport(
    projectUid: string,
    payload: CreateExportPayload,
  ): Promise<KoboExportSetting> {
    return this.client.post<KoboExportSetting>(
      `/api/v2/assets/${projectUid}/exports/`,
      this.buildExportBody(payload),
    );
  }

  public async getExport(
    projectUid: string,
    exportId: string | number,
  ): Promise<KoboExportSetting> {
    try {
      return await this.client.get<KoboExportSetting>(
        `/api/v2/assets/${projectUid}/exports/${exportId}/`,
      );
    } catch (error) {
      if (!isKoboApiError(error) || error.status !== 404) {
        throw error;
      }
    }

    return this.client.get<KoboExportSetting>(
      `/api/v2/assets/${projectUid}/export-settings/${exportId}/`,
    );
  }

  public async deleteExport(
    projectUid: string,
    exportId: string | number,
  ): Promise<void> {
    try {
      await this.client.delete(`/api/v2/assets/${projectUid}/exports/${exportId}/`);
      return;
    } catch (error) {
      if (!isKoboApiError(error) || error.status !== 404) {
        throw error;
      }
    }

    await this.client.delete(`/api/v2/assets/${projectUid}/export-settings/${exportId}/`);
  }

  public async waitForExport(
    projectUid: string,
    exportId: string | number,
    maxAttempts = 30,
    intervalMs = 2_000,
  ): Promise<KoboExportSetting> {
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const current = await this.getExport(projectUid, exportId);
      if (current.status === "complete" || current.status === "error") {
        return current;
      }

      await sleep(intervalMs);
    }

    return this.getExport(projectUid, exportId);
  }

  public async getOrCreateSyncExport(
    projectUid: string,
    format: "xls" | "csv",
    name?: string,
    options: Omit<CreateExportPayload, "format" | "name"> = {},
  ): Promise<{ exportSetting: KoboExportSetting; url: string }> {
    const exports = await this.listExports(projectUid);
    const existing = exports.find(
      (item) => this.getExportType(item) === format && (!name || item.name === name),
    );

    const exportSetting =
      existing ??
      (await this.client.post<KoboExportSetting>(`/api/v2/assets/${projectUid}/export-settings/`, {
        name,
        export_settings: this.buildExportBody({
          ...options,
          format,
          name,
        }),
      }));

    const downloadUrl =
      format === "csv" ? exportSetting.data_url_csv : exportSetting.data_url_xlsx;

    return {
      exportSetting,
      url:
        downloadUrl ??
        this.client.resolveUrl(
          `/api/v2/assets/${projectUid}/export-settings/${exportSetting.uid ?? exportSetting.id}/data.${
            format === "csv" ? "csv" : "xlsx"
          }`,
        ),
    };
  }
}
