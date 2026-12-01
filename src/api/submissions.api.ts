import { randomUUID } from "node:crypto";

import type {
  DuplicateSubmissionGroup,
  KoboValidationStatus,
  KoboProject,
  KoboSubmission,
  SubmissionQueryInput,
  SubmissionUpsertResult,
  SurveyRow,
} from "../types.js";
import { writeBackupFile } from "../utils/backups.js";
import { normalizeText, slugifyFieldName } from "../utils/fieldNormalizer.js";
import { ensureBulkWithinLimit } from "../utils/safetyChecks.js";
import { buildDuplicateGroups, mergeSubmissionRecords } from "../utils/submissionReview.js";
import { buildSubmissionQueryObject } from "../utils/submissionQuery.js";
import { applyXmlEdits, buildNewInstanceXml } from "../utils/submissionXml.js";
import type { KoboApiClient } from "./client.js";
import { isKoboApiError } from "./client.js";
import { ProjectsApi } from "./projects.api.js";

export const KOBO_VALIDATION_UID: Record<
  "approved" | "rejected" | "pending" | "not_approved",
  string
> = {
  approved: "validation_status_approved",
  not_approved: "validation_status_not_approved",
  rejected: "validation_status_not_approved",
  pending: "validation_status_on_hold",
};

const UID_TO_VALIDATION: Record<string, "approved" | "pending" | "not_approved"> = {
  validation_status_approved: "approved",
  validation_status_on_hold: "pending",
  validation_status_not_approved: "not_approved",
};

/** Opciones de la escritura por OpenRosa. */
export interface OpenRosaEditOptions {
  /** Guarda el XML anterior en KOBO_BACKUP_DIR (por defecto sí). */
  backup?: boolean;
  /** Restaura el estado de validación que tenía el envío (por defecto sí; Kobo lo borra al reenviar). */
  preserveValidation?: boolean;
  files?: Array<{ name: string; data: Buffer; mimeType: string }>;
}

export interface OpenRosaEditResult {
  submission: KoboSubmission;
  backupPath?: string;
  restoredStatus?: string;
  instanceId: string;
}

export interface BulkMutationResult {
  succeeded: string[];
  failed: Array<{ id: string; error: string }>;
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    out.push(items.slice(index, index + size));
  }
  return out;
}

function errorText(error: unknown): string {
  if (error && typeof error === "object" && "userMessage" in error) {
    return String((error as { userMessage: unknown }).userMessage);
  }
  return error instanceof Error ? error.message : "error desconocido";
}

export interface SubmissionListParams extends SubmissionQueryInput {
  validationStatus?: KoboValidationStatus | "all";
}

interface PaginatedSubmissionsResponse {
  count: number;
  results: KoboSubmission[];
}

type SubmissionTreeNode =
  | {
      kind: "group" | "repeat";
      name: string;
      children: SubmissionTreeNode[];
    }
  | {
      kind: "field";
      name: string;
      path: string[];
      type: string;
      required: boolean;
      label?: string;
    };

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function extractOwnerUsername(project: KoboProject): string | undefined {
  if (typeof project.owner__username === "string" && project.owner__username.trim()) {
    return project.owner__username.trim();
  }

  if (typeof project.owner === "string") {
    const match = project.owner.match(/\/users\/([^/]+)\/?$/u);
    if (match?.[1]) {
      return match[1];
    }
  }

  if (typeof project.owner === "string" && project.owner.trim()) {
    return project.owner.trim();
  }

  return undefined;
}

function inferOpenRosaOrigin(project: KoboProject, apiBaseUrl: string): string {
  const downloadLink = Object.values(project.deployment__data_download_links ?? {}).find(
    (value): value is string => typeof value === "string" && /^https?:\/\//u.test(value),
  );

  if (downloadLink) {
    return new URL(downloadLink).origin;
  }

  const url = new URL(apiBaseUrl);
  if (url.hostname.startsWith("kf.")) {
    url.hostname = `kc.${url.hostname.slice(3)}`;
  }
  return url.origin;
}

function inferQuestionLabel(row: SurveyRow | Record<string, unknown>): string | undefined {
  const rawLabel = row.label;
  if (typeof rawLabel === "string") {
    return rawLabel;
  }

  if (Array.isArray(rawLabel) && typeof rawLabel[0] === "string") {
    return rawLabel[0];
  }

  return undefined;
}

function buildSubmissionTree(surveyRows: SurveyRow[]): SubmissionTreeNode[] {
  const rootNode: { children: SubmissionTreeNode[] } = { children: [] };
  const root: Array<{ children: SubmissionTreeNode[] }> = [rootNode];

  for (const row of surveyRows) {
    const type = String(row.type ?? "");
    const name = String(row.name ?? "").trim();

    if (type.startsWith("begin_group")) {
      const groupNode: SubmissionTreeNode = {
        kind: "group",
        name,
        children: [],
      };
      root[root.length - 1]!.children.push(groupNode);
      root.push(groupNode);
      continue;
    }

    if (type.startsWith("end_group")) {
      if (root.length > 1) {
        root.pop();
      }
      continue;
    }

    if (type.startsWith("begin_repeat")) {
      const repeatNode: SubmissionTreeNode = {
        kind: "repeat",
        name,
        children: [],
      };
      root[root.length - 1]!.children.push(repeatNode);
      root.push(repeatNode);
      continue;
    }

    if (type.startsWith("end_repeat")) {
      if (root.length > 1) {
        root.pop();
      }
      continue;
    }

    if (!name) {
      continue;
    }

    const rowWithXpath = row as unknown as Record<string, unknown>;
    const xpath =
      typeof rowWithXpath.$xpath === "string" && rowWithXpath.$xpath
        ? String(rowWithXpath.$xpath)
        : name;

    root[root.length - 1]!.children.push({
      kind: "field",
      name,
      path: xpath.split("/").filter(Boolean),
      type,
      required: Boolean(row.required),
      label: inferQuestionLabel(row),
    });
  }

  return rootNode.children;
}

function normalizeFieldValue(type: string, value: unknown): string {
  if (value == null) {
    return "";
  }

  if (Array.isArray(value)) {
    return value.map((item) => normalizeFieldValue(type, item)).join(" ");
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }

  if (typeof value === "number") {
    return String(value);
  }

  if (typeof value === "string") {
    if (type === "date") {
      return value.slice(0, 10);
    }
    return value;
  }

  return JSON.stringify(value);
}

export class SubmissionsApi {
  private readonly projectsApi: ProjectsApi;

  public constructor(
    private readonly client: KoboApiClient,
    projectsApi?: ProjectsApi,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {
    this.projectsApi = projectsApi ?? new ProjectsApi(client);
  }

  public async listSubmissions(
    projectUid: string,
    params: SubmissionListParams = {},
  ): Promise<PaginatedSubmissionsResponse> {
    const query = buildSubmissionQueryObject(params, { includeValidationStatus: true });
    return this.client.get<PaginatedSubmissionsResponse>(`/api/v2/assets/${projectUid}/data/`, {
      ...(query ? { query: JSON.stringify(query) } : {}),
      ...(params.limit ? { limit: params.limit } : {}),
      ...(typeof params.offset === "number" ? { start: params.offset } : {}),
      ...(params.fields ? { fields: JSON.stringify(params.fields) } : {}),
    });
  }

  public async listAllSubmissions(
    projectUid: string,
    params: SubmissionListParams = {},
  ): Promise<KoboSubmission[]> {
    const query = buildSubmissionQueryObject(params, { includeValidationStatus: true });
    return this.client.getAllPages<KoboSubmission>(`/api/v2/assets/${projectUid}/data/`, {
      limit: params.limit ?? 1000,
      ...(query ? { query: JSON.stringify(query) } : {}),
      ...(params.fields ? { fields: JSON.stringify(params.fields) } : {}),
    });
  }

  public async getSubmission(
    projectUid: string,
    submissionId: string,
    options: { skipCache?: boolean } = {},
  ): Promise<KoboSubmission> {
    return this.client.get<KoboSubmission>(
      `/api/v2/assets/${projectUid}/data/${submissionId}/`,
      undefined,
      options.skipCache ? { skipCache: true } : {},
    );
  }

  public async createSubmission(
    projectUid: string,
    record: Record<string, unknown>,
  ): Promise<KoboSubmission | Record<string, unknown>> {
    try {
      return await this.client.post<KoboSubmission>(`/api/v2/assets/${projectUid}/data/`, record, {
        skipCache: true,
      });
    } catch (error) {
      if (!this.shouldFallbackToOpenRosa(error)) {
        throw error;
      }
    }

    return this.createSubmissionViaOpenRosa(projectUid, record);
  }

  /**
   * Crea un envío nuevo reenviando una instancia XML por OpenRosa SIN exigir los campos obligatorios.
   * `record`: ruta completa del campo (p. ej. "g_ident/idficha") → valor. Solo para registros que se
   * levantaron en papel y no tienen todas las respuestas; el llamador debe marcarlos como incompletos.
   */
  public async createIncompleteViaXml(
    projectUid: string,
    record: Record<string, unknown>,
  ): Promise<{ submission?: KoboSubmission; instanceId: string; xml: string }> {
    const project = await this.projectsApi.getProject(projectUid);
    if (project.has_deployment === false && project.deployment__active === false) {
      throw new Error("El formulario aún no está desplegado. Debes desplegarlo antes de crear registros.");
    }
    const formhubUuid = String(project.deployment__uuid ?? "");
    if (!formhubUuid) {
      throw new Error("No pude leer el UUID del despliegue (deployment__uuid) del formulario.");
    }
    const instanceUuid = randomUUID();
    const xml = buildNewInstanceXml({
      rootName: projectUid,
      formId: projectUid,
      version: String((project as { deployed_version_id?: string }).deployed_version_id ?? project.version_id ?? ""),
      formhubUuid,
      instanceId: `uuid:${instanceUuid}`,
      values: Object.fromEntries(Object.entries(record).map(([key, value]) => [key, String(value ?? "")])),
    });
    await this.submitEditedInstance(projectUid, xml, []);
    const submission = await this.waitForCreatedSubmission(projectUid, instanceUuid);
    return { submission, instanceId: `uuid:${instanceUuid}`, xml };
  }

  /** Marca de tiempo hasta la cual el PATCH de datos se considera averiado para un proyecto. */
  private readonly patchBrokenUntil = new Map<string, number>();

  /** Carpeta de respaldos configurada (KOBO_BACKUP_DIR). */
  public getBackupDir(): string {
    return this.client.getBackupDir();
  }

  private mustUseOpenRosa(projectUid: string): boolean {
    const route = this.client.getWriteRoute();
    if (route === "openrosa") {
      return true;
    }
    if (route === "patch") {
      return false;
    }
    return (this.patchBrokenUntil.get(projectUid) ?? 0) > Date.now();
  }

  /** Errores del servidor que justifican reintentar la escritura por OpenRosa. */
  private canFallbackWrite(projectUid: string, error: unknown): boolean {
    if (this.client.getWriteRoute() === "patch") {
      return false;
    }
    if (!isKoboApiError(error) || !(error.status >= 500 || [404, 405].includes(error.status))) {
      return false;
    }
    // Circuito abierto 10 min: las siguientes escrituras van directo por OpenRosa.
    this.patchBrokenUntil.set(projectUid, Date.now() + 10 * 60_000);
    return true;
  }

  /**
   * Escribe campos de un envío reenviando su instancia por OpenRosa (el mecanismo de Enketo): conserva el
   * `_id`, acepta rutas con posición de repetición (`grupo/rep[2]/campo`), respalda el XML anterior y
   * restaura el estado de validación. Los campos `calculate` NO se recalculan (ver utils/calculations).
   */
  public async editViaOpenRosa(
    projectUid: string,
    submissionId: string,
    changes: Record<string, unknown>,
    options: OpenRosaEditOptions = {},
  ): Promise<OpenRosaEditResult> {
    const before = (await this.getSubmission(projectUid, submissionId, { skipCache: true })) as unknown as {
      _validation_status?: { uid?: string };
    };
    const xml = await this.getSubmissionXml(projectUid, submissionId);
    const values = Object.fromEntries(
      Object.entries(changes).map(([key, value]) => [key, String(value ?? "")]),
    );
    const instanceId = `uuid:${randomUUID()}`;
    const edited = applyXmlEdits(xml, values, instanceId);
    if (edited.missing.length > 0) {
      throw new Error(`No se pudo editar la instancia XML; faltan o son ambiguos: ${edited.missing.join(", ")}`);
    }
    let backupPath: string | undefined;
    if (options.backup !== false) {
      backupPath = await writeBackupFile(
        this.client.getBackupDir(),
        `respaldo-antes-editar-${submissionId}-${Date.now()}.xml`,
        xml,
      );
    }
    await this.submitEditedInstance(projectUid, edited.xml, options.files ?? []);
    let restoredStatus: string | undefined;
    const previous = before._validation_status?.uid ? UID_TO_VALIDATION[before._validation_status.uid] : undefined;
    if (previous && options.preserveValidation !== false) {
      await this.setValidationStatus(projectUid, submissionId, previous);
      restoredStatus = previous;
    }
    const submission = await this.getSubmission(projectUid, submissionId, { skipCache: true });
    return { submission, backupPath, restoredStatus, instanceId };
  }

  /**
   * Edita campos de un envío. Con KOBO_WRITE_ROUTE=auto prueba el PATCH de la API y, si Kobo responde con
   * error de servidor, usa OpenRosa (y lo recuerda 10 minutos para no repetir el intento fallido).
   */
  public async editSubmission(
    projectUid: string,
    submissionId: string,
    changes: Record<string, unknown>,
  ): Promise<KoboSubmission> {
    if (!this.mustUseOpenRosa(projectUid)) {
      try {
        return await this.client.patch<KoboSubmission>(
          `/api/v2/assets/${projectUid}/data/${submissionId}/`,
          changes,
        );
      } catch (error) {
        if (!this.canFallbackWrite(projectUid, error)) {
          throw error;
        }
      }
    }
    return (await this.editViaOpenRosa(projectUid, submissionId, changes)).submission;
  }

  public async deleteSubmission(projectUid: string, submissionId: string): Promise<void> {
    await this.client.delete(`/api/v2/assets/${projectUid}/data/${submissionId}/`);
  }

  public async duplicateSubmission(
    projectUid: string,
    submissionId: string,
    overrides: Record<string, unknown> = {},
  ): Promise<KoboSubmission | Record<string, unknown>> {
    const original = await this.getSubmission(projectUid, submissionId);
    const clonedRecord = Object.fromEntries(
      Object.entries(original).filter(([key]) => !key.startsWith("_")),
    );

    return this.createSubmission(projectUid, {
      ...clonedRecord,
      ...overrides,
    });
  }

  public async upsertSubmission(
    projectUid: string,
    record: Record<string, unknown>,
    matchBy: string[],
  ): Promise<SubmissionUpsertResult> {
    const filters = this.buildMatchFilters(record, matchBy);
    const matches = await this.listSubmissions(projectUid, {
      filters,
      limit: 5,
    });

    if (matches.count === 0) {
      const created = await this.createSubmission(projectUid, record);
      return {
        mode: "created",
        matchedBy: matchBy,
        matchedCount: 0,
        submission: created,
      };
    }

    if (matches.count === 1 && matches.results[0]) {
      const updated = await this.editSubmission(
        projectUid,
        String(matches.results[0]._id),
        record,
      );
      return {
        mode: "updated",
        matchedBy: matchBy,
        matchedCount: 1,
        matchedSubmissionId: String(matches.results[0]._id),
        submission: updated,
      };
    }

    return {
      mode: "ambiguous",
      matchedBy: matchBy,
      matchedCount: matches.count,
      candidates: matches.results,
    };
  }

  public async bulkEdit(
    projectUid: string,
    filter: Record<string, unknown>,
    changes: Record<string, unknown>,
  ): Promise<{ updated: number; failed: number; failures: string[] }> {
    const results = await this.listAllSubmissions(projectUid, { filters: filter });
    const outcome = await this.bulkPatchData(
      projectUid,
      results.map((submission) => String(submission._id)),
      changes,
    );
    return {
      updated: outcome.succeeded.length,
      failed: outcome.failed.length,
      failures: outcome.failed.map(
        (failure) => `No se pudo actualizar el registro ${failure.id}: ${failure.error}`,
      ),
    };
  }

  public async bulkDelete(
    projectUid: string,
    filter: Record<string, unknown>,
  ): Promise<{ deleted: number; failed: number; failures: string[] }> {
    const { results } = await this.listSubmissions(projectUid, {
      filters: filter,
      limit: 500,
    });
    ensureBulkWithinLimit(results.length);

    let deleted = 0;
    let failed = 0;
    const failures: string[] = [];

    for (const submission of results) {
      try {
        await this.deleteSubmission(projectUid, String(submission._id));
        deleted += 1;
      } catch (error) {
        failed += 1;
        failures.push(
          `No se pudo eliminar el registro ${submission._id}: ${
            error instanceof Error ? error.message : "error desconocido"
          }`,
        );
      }
    }

    return { deleted, failed, failures };
  }

  public async bulkCreate(
    projectUid: string,
    records: Array<Record<string, unknown>>,
  ): Promise<{
    created: number;
    failed: number;
    failures: string[];
    results: Array<KoboSubmission | Record<string, unknown>>;
  }> {
    ensureBulkWithinLimit(records.length);

    let created = 0;
    let failed = 0;
    const failures: string[] = [];
    const results: Array<KoboSubmission | Record<string, unknown>> = [];

    for (const [index, record] of records.entries()) {
      try {
        const result = await this.createSubmission(projectUid, record);
        created += 1;
        results.push(result);
      } catch (error) {
        failed += 1;
        failures.push(
          `Fila ${index + 2}: ${error instanceof Error ? error.message : "error desconocido"}`,
        );
      }
    }

    return { created, failed, failures, results };
  }

  public async bulkUpsert(
    projectUid: string,
    records: Array<Record<string, unknown>>,
    matchBy: string[],
  ): Promise<{
    created: number;
    updated: number;
    ambiguous: number;
    failed: number;
    failures: string[];
    results: SubmissionUpsertResult[];
  }> {
    ensureBulkWithinLimit(records.length);

    let created = 0;
    let updated = 0;
    let ambiguous = 0;
    let failed = 0;
    const failures: string[] = [];
    const results: SubmissionUpsertResult[] = [];

    for (const [index, record] of records.entries()) {
      try {
        const result = await this.upsertSubmission(projectUid, record, matchBy);
        results.push(result);

        if (result.mode === "created") {
          created += 1;
          continue;
        }

        if (result.mode === "updated") {
          updated += 1;
          continue;
        }

        ambiguous += 1;
        failures.push(
          `Fila ${index + 2}: encontré ${result.matchedCount} coincidencias para ${matchBy.join(", ")}.`,
        );
      } catch (error) {
        failed += 1;
        failures.push(
          `Fila ${index + 2}: ${error instanceof Error ? error.message : "error desconocido"}`,
        );
      }
    }

    return { created, updated, ambiguous, failed, failures, results };
  }

  public async detectDuplicateGroups(
    projectUid: string,
    params: SubmissionListParams,
    matchBy: string[],
  ): Promise<DuplicateSubmissionGroup[]> {
    const submissions = await this.listAllSubmissions(projectUid, params);
    return buildDuplicateGroups(submissions, matchBy);
  }

  public async mergeDuplicateSubmissions(
    projectUid: string,
    primarySubmissionId: string,
    secondarySubmissionIds: string[],
    strategy: "fill_blanks_only" | "source_wins",
  ): Promise<{
    primaryBefore: KoboSubmission;
    primaryAfter: KoboSubmission;
    deletedSubmissions: KoboSubmission[];
    appliedChanges: Record<string, unknown>;
  }> {
    const primaryBefore = await this.getSubmission(projectUid, primarySubmissionId);
    const deletedSubmissions = await Promise.all(
      secondarySubmissionIds.map((submissionId) => this.getSubmission(projectUid, submissionId)),
    );
    const patch = mergeSubmissionRecords(primaryBefore, deletedSubmissions, strategy);
    const primaryAfter =
      Object.keys(patch).length > 0
        ? await this.editSubmission(projectUid, primarySubmissionId, patch)
        : primaryBefore;

    for (const duplicate of deletedSubmissions) {
      await this.deleteSubmission(projectUid, String(duplicate._id));
    }

    return {
      primaryBefore,
      primaryAfter,
      deletedSubmissions,
      appliedChanges: patch,
    };
  }

  public async setValidationStatus(
    projectUid: string,
    submissionId: string,
    status: "approved" | "rejected" | "pending" | "not_approved",
  ): Promise<KoboSubmission> {
    return this.client.patch<KoboSubmission>(
      `/api/v2/assets/${projectUid}/data/${submissionId}/validation_status/`,
      {
        "validation_status.uid": KOBO_VALIDATION_UID[status],
      },
    );
  }

  /**
   * Cambia el estado de validación de miles de registros con llamadas masivas
   * (`data/validation_statuses/`). Si un lote falla, reintenta uno a uno para aislar el error.
   */
  public async bulkSetValidationStatus(
    projectUid: string,
    submissionIds: string[],
    status: "approved" | "rejected" | "pending" | "not_approved",
    chunkSize = 500,
  ): Promise<BulkMutationResult> {
    const result: BulkMutationResult = { succeeded: [], failed: [] };
    const path = `/api/v2/assets/${projectUid}/data/validation_statuses/`;

    for (const ids of chunk(submissionIds, chunkSize)) {
      try {
        await this.client.patch(path, {
          payload: {
            submission_ids: ids.map((id) => Number(id)),
            "validation_status.uid": KOBO_VALIDATION_UID[status],
          },
        });
        result.succeeded.push(...ids);
      } catch (batchError) {
        for (const id of ids) {
          try {
            await this.setValidationStatus(projectUid, id, status);
            result.succeeded.push(id);
          } catch (error) {
            result.failed.push({ id, error: errorText(error) || errorText(batchError) });
          }
        }
      }
    }

    return result;
  }

  /**
   * Aplica el mismo parche a muchos registros con `data/bulk/`. Para parches distintos por
   * registro, el llamador agrupa antes por contenido idéntico.
   */
  public async bulkPatchData(
    projectUid: string,
    submissionIds: string[],
    data: Record<string, unknown>,
    chunkSize = 200,
  ): Promise<BulkMutationResult> {
    const result: BulkMutationResult = { succeeded: [], failed: [] };
    const path = `/api/v2/assets/${projectUid}/data/bulk/`;

    // Escribe uno a uno por OpenRosa (cuando el PATCH masivo falla en el servidor o está configurado así).
    const viaOpenRosa = async (ids: string[]): Promise<BulkMutationResult> => {
      const out: BulkMutationResult = { succeeded: [], failed: [] };
      for (const id of ids) {
        try {
          await this.editViaOpenRosa(projectUid, id, data);
          out.succeeded.push(id);
        } catch (error) {
          out.failed.push({ id, error: errorText(error) });
        }
      }
      return out;
    };

    if (this.mustUseOpenRosa(projectUid)) {
      return viaOpenRosa(submissionIds);
    }

    const patchIds = async (ids: string[]) =>
      this.client.patch<{
        results?: Array<{ status_code?: number; message?: string }>;
      }>(path, { payload: { submission_ids: ids.map((id) => Number(id)), data } });

    const send = async (ids: string[]): Promise<BulkMutationResult> => {
      const response = await patchIds(ids);
      const hasFailure = (response?.results ?? []).some(
        (item) => typeof item.status_code === "number" && item.status_code >= 400,
      );
      if (!hasFailure) {
        return { succeeded: ids, failed: [] };
      }
      // Kobo no devuelve el _id por resultado: ante fallos parciales se reintenta uno a uno.
      const partial: BulkMutationResult = { succeeded: [], failed: [] };
      for (const id of ids) {
        try {
          const single = await patchIds([id]);
          const bad = (single?.results ?? []).find((item) => (item.status_code ?? 200) >= 400);
          if (bad) {
            partial.failed.push({ id, error: bad.message ?? `HTTP ${bad.status_code}` });
          } else {
            partial.succeeded.push(id);
          }
        } catch (error) {
          if (this.canFallbackWrite(projectUid, error)) {
            const single = await viaOpenRosa([id]);
            partial.succeeded.push(...single.succeeded);
            partial.failed.push(...single.failed);
          } else {
            partial.failed.push({ id, error: errorText(error) });
          }
        }
      }
      return partial;
    };

    for (const ids of chunk(submissionIds, chunkSize)) {
      try {
        const partial = await send(ids);
        result.succeeded.push(...partial.succeeded);
        result.failed.push(...partial.failed);
      } catch (error) {
        if (this.canFallbackWrite(projectUid, error)) {
          const fallback = await viaOpenRosa(ids);
          result.succeeded.push(...fallback.succeeded);
          result.failed.push(...fallback.failed);
        } else {
          for (const id of ids) {
            result.failed.push({ id, error: errorText(error) });
          }
        }
      }
    }

    return result;
  }

  /** Instancia XML original del envío (la que se reenvía al editar con adjuntos). */
  public async getSubmissionXml(projectUid: string, submissionId: string): Promise<string> {
    const buffer = await this.client.getBinary(
      `/api/v2/assets/${projectUid}/data/${submissionId}/?format=xml`,
      // Kobo responde 406 si se pide XML con el Accept: application/json por defecto.
      { Accept: "application/xml" },
    );
    return buffer.toString("utf8");
  }

  public async downloadFile(url: string): Promise<Buffer> {
    return this.client.getBinary(url);
  }

  /**
   * Reenvía la instancia editada por OpenRosa (con `deprecatedID`) y los archivos nuevos. Es el mismo
   * mecanismo que usa Enketo al editar: conserva el `_id` y añade los adjuntos al envío.
   */
  public async submitEditedInstance(
    projectUid: string,
    xml: string,
    files: Array<{ name: string; data: Buffer; mimeType: string }>,
  ): Promise<void> {
    const project = await this.projectsApi.getProject(projectUid);
    const username = extractOwnerUsername(project);
    const origin = inferOpenRosaOrigin(project, this.client.resolveUrl("/"));
    const urls = [`${origin}/submission`, ...(username ? [`${origin}/${username}/submission`] : [])];

    let lastError = "";
    for (const url of urls) {
      const form = new FormData();
      form.set("xml_submission_file", new Blob([xml], { type: "text/xml" }), "submission.xml");
      for (const file of files) {
        form.set(file.name, new Blob([new Uint8Array(file.data)], { type: file.mimeType }), file.name);
      }
      const response = await this.fetchImpl(url, {
        method: "POST",
        headers: { Authorization: `Token ${this.client.getToken()}`, "X-OpenRosa-Version": "1.0" },
        body: form,
        signal: AbortSignal.timeout(this.client.getRequestTimeoutMs() * 3),
      });
      if (response.ok) {
        // Este envío no pasa por el cliente HTTP: sin esto las lecturas siguientes devolverían datos viejos.
        this.client.invalidateProjectCache(projectUid);
        return;
      }
      const details = await response.text();
      lastError = `OpenRosa devolvió ${response.status}${details ? `: ${details.slice(0, 300)}` : ""}`;
      if (response.status !== 404) {
        break;
      }
    }
    throw new Error(lastError);
  }

  public async bulkDeleteByIds(
    projectUid: string,
    submissionIds: string[],
    chunkSize = 200,
  ): Promise<BulkMutationResult> {
    const result: BulkMutationResult = { succeeded: [], failed: [] };
    const path = `/api/v2/assets/${projectUid}/data/bulk/`;

    for (const ids of chunk(submissionIds, chunkSize)) {
      try {
        await this.client.delete(path, {
          data: { payload: { submission_ids: ids.map((id) => Number(id)) } },
        });
        result.succeeded.push(...ids);
      } catch (batchError) {
        for (const id of ids) {
          try {
            await this.deleteSubmission(projectUid, id);
            result.succeeded.push(id);
          } catch (error) {
            result.failed.push({ id, error: errorText(error) || errorText(batchError) });
          }
        }
      }
    }

    return result;
  }

  private shouldFallbackToOpenRosa(error: unknown): boolean {
    return isKoboApiError(error) && [404, 405].includes(error.status);
  }

  private buildMatchFilters(
    record: Record<string, unknown>,
    matchBy: string[],
  ): Record<string, unknown> {
    const filters: Record<string, unknown> = {};

    for (const field of matchBy) {
      const value = record[field];
      if (value == null || value === "") {
        throw new Error(`El campo '${field}' es obligatorio para hacer upsert.`);
      }

      filters[field] = value;
    }

    return filters;
  }

  private async createSubmissionViaOpenRosa(
    projectUid: string,
    record: Record<string, unknown>,
  ): Promise<KoboSubmission | Record<string, unknown>> {
    const project = await this.projectsApi.getProject(projectUid);
    const username = extractOwnerUsername(project);

    if (project.has_deployment === false && project.deployment__active === false) {
      throw new Error(
        "El formulario aún no está desplegado. Debes desplegarlo antes de crear registros.",
      );
    }

    const { formId, instanceUuid, canonicalRecord } = this.buildOpenRosaSubmission(project, record);
    const openRosaOrigin = inferOpenRosaOrigin(project, this.client.resolveUrl("/"));
    const submissionUrls = [
      `${openRosaOrigin}/submission`,
      ...(username ? [`${openRosaOrigin}/${username}/submission`] : []),
    ];
    const submissionPayload = {
      id: formId,
      submission: {
        ...canonicalRecord,
        meta: {
          ...(typeof canonicalRecord.meta === "object" && canonicalRecord.meta !== null
            ? (canonicalRecord.meta as Record<string, unknown>)
            : {}),
          instanceID: `uuid:${instanceUuid}`,
        },
      },
    };

    let lastError: string | undefined;
    for (const submissionUrl of submissionUrls) {
      const response = await this.fetchImpl(submissionUrl, {
        method: "POST",
        headers: {
          Authorization: `Token ${this.client.getToken()}`,
          Accept: "application/json,text/xml,application/xml,text/plain",
          "Content-Type": "application/json",
          "X-OpenRosa-Version": "1.0",
        },
        body: JSON.stringify(submissionPayload),
        signal: AbortSignal.timeout(this.client.getRequestTimeoutMs()),
      });

      if (response.ok) {
        lastError = undefined;
        break;
      }

      const details = await response.text();
      lastError = details
        ? `OpenRosa devolvió ${response.status}: ${details}`
        : `OpenRosa devolvió ${response.status}.`;

      if (response.status !== 404) {
        break;
      }
    }

    if (lastError) {
      throw new Error(lastError);
    }

    const created = await this.waitForCreatedSubmission(projectUid, instanceUuid);
    if (created) {
      return created;
    }

    return {
      _uuid: instanceUuid,
      ...canonicalRecord,
    };
  }

  private buildOpenRosaSubmission(
    project: KoboProject,
    inputRecord: Record<string, unknown>,
  ): {
    formId: string;
    instanceUuid: string;
    canonicalRecord: Record<string, unknown>;
  } {
    const surveyRows = Array.isArray(project.content?.survey)
      ? (project.content.survey as SurveyRow[])
      : [];
    const fieldDefinitions = surveyRows.filter(
      (row) =>
        typeof row.name === "string" &&
        row.name.trim() &&
        !String(row.type ?? "").startsWith("begin_") &&
        !String(row.type ?? "").startsWith("end_"),
    );

    const aliases = new Map<string, string>();
    for (const row of fieldDefinitions) {
      const name = String(row.name ?? "").trim();
      if (!name) {
        continue;
      }

      aliases.set(name, name);
      aliases.set(normalizeText(name), name);
      const label = inferQuestionLabel(row);
      if (label) {
        aliases.set(label, name);
        aliases.set(normalizeText(label), name);
        aliases.set(slugifyFieldName(label), name);
      }
    }

    const canonicalRecord: Record<string, unknown> = {};
    for (const [rawKey, value] of Object.entries(inputRecord)) {
      const direct = aliases.get(rawKey) ?? aliases.get(normalizeText(rawKey));
      canonicalRecord[direct ?? rawKey] = value;
    }

    const missingRequired = fieldDefinitions
      .filter((row) => Boolean(row.required))
      .filter((row) => canonicalRecord[String(row.name ?? "").trim()] == null)
      .map((row) => inferQuestionLabel(row) ?? String(row.name ?? "").trim());

    if (missingRequired.length > 0) {
      throw new Error(
        `Faltan campos obligatorios para crear el registro: ${missingRequired.join(", ")}.`,
      );
    }

    const instanceUuid = randomUUID();
    const formId = project.uid;

    return {
      formId,
      instanceUuid,
      canonicalRecord,
    };
  }

  private renderSubmissionTree(
    nodes: SubmissionTreeNode[],
    flatRecord: Record<string, unknown>,
    scopedRecord: Record<string, unknown>,
    indentLevel = 1,
  ): string {
    const indent = "  ".repeat(indentLevel);

    return nodes
      .map((node) => {
        if (node.kind === "field") {
          const value = this.resolveFieldValue(node, flatRecord, scopedRecord);
          return `${indent}<${node.name}>${escapeXml(normalizeFieldValue(node.type, value))}</${node.name}>`;
        }

        if (node.kind === "group") {
          const nextScope =
            typeof scopedRecord[node.name] === "object" &&
            scopedRecord[node.name] !== null &&
            !Array.isArray(scopedRecord[node.name])
              ? (scopedRecord[node.name] as Record<string, unknown>)
              : scopedRecord;
          const children = this.renderSubmissionTree(node.children, flatRecord, nextScope, indentLevel + 1);
          return `${indent}<${node.name}>\n${children}\n${indent}</${node.name}>`;
        }

        const rows = Array.isArray(scopedRecord[node.name])
          ? (scopedRecord[node.name] as Array<Record<string, unknown>>)
          : [];
        return rows
          .map((row) => {
            const children = this.renderSubmissionTree(node.children, flatRecord, row, indentLevel + 1);
            return `${indent}<${node.name}>\n${children}\n${indent}</${node.name}>`;
          })
          .join("\n");
      })
      .filter(Boolean)
      .join("\n");
  }

  private resolveFieldValue(
    node: Extract<SubmissionTreeNode, { kind: "field" }>,
    flatRecord: Record<string, unknown>,
    scopedRecord: Record<string, unknown>,
  ): unknown {
    const scopedValue = scopedRecord[node.name];
    if (scopedValue != null) {
      return scopedValue;
    }

    const flatValue = flatRecord[node.name];
    if (flatValue != null) {
      return flatValue;
    }

    const pathValue = node.path.reduce<unknown>((current, segment) => {
      if (current && typeof current === "object" && !Array.isArray(current)) {
        return (current as Record<string, unknown>)[segment];
      }
      return undefined;
    }, flatRecord);

    return pathValue ?? "";
  }

  private async waitForCreatedSubmission(
    projectUid: string,
    instanceUuid: string,
    attempts = 6,
  ): Promise<KoboSubmission | undefined> {
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      for (const candidate of [instanceUuid, `uuid:${instanceUuid}`]) {
        const response = await this.listSubmissions(projectUid, {
          filters: { _uuid: candidate },
          limit: 1,
        });

        if (response.results[0]) {
          return response.results[0];
        }
      }

      await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
    }

    return undefined;
  }
}
