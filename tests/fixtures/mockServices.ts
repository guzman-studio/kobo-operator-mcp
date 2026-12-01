import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";

import * as XLSX from "xlsx";

import type { KoboRuntimeConfig } from "../../src/config.js";
import { createCore } from "../../src/core/index.js";
import { createFormBuilder } from "../../src/formBuilder/index.js";
import type { ServerServices } from "../../src/services.js";
import type {
  KoboEffectivePermissions,
  KoboExportSetting,
  KoboPermissionAssignment,
  KoboProject,
  KoboSubmission,
  ProjectSchema,
  SubmissionUpsertResult,
  SurveyRow,
} from "../../src/types.js";
import { buildDuplicateGroups, mergeSubmissionRecords } from "../../src/utils/submissionReview.js";
import { applySubmissionQuery } from "../../src/utils/submissionQuery.js";

function createBaseConfig(): KoboRuntimeConfig {
  return {
    KOBO_API_URL: "https://example.test",
    KOBO_TOKEN: "test-token",
    KOBO_DEFAULT_PROJECT_UID: "",
    KOBO_ENABLE_LEGACY_TOOLS: false,
    KOBO_ENABLE_DELETE_TOOLS: true,
    KOBO_CONFIRM_ONCE: false,
    KOBO_WRITE_ROUTE: "auto" as const,
    KOBO_BACKUP_DIR: "respaldos-kobo-test",
    KOBO_REQUEST_TIMEOUT_MS: 5_000,
    KOBO_MAX_RETRIES: 0,
    KOBO_CACHE_TTL_SECONDS: 60,
    KOBO_CONFIRMATION_TTL_MS: 50,
    KOBO_SESSION_TTL_MS: 60_000,
    KOBO_LOCAL_STATE_DIR: mkdtempSync(join(tmpdir(), "kobo-state-test-")),
  };
}

function buildProjectSchema(project: KoboProject): ProjectSchema {
  const survey = Array.isArray(project.content?.survey)
    ? (project.content?.survey as SurveyRow[])
    : [];
  const choices = Array.isArray(project.content?.choices)
    ? (project.content?.choices as Array<Record<string, unknown>>)
    : [];
  const choiceMap = choices.reduce<Record<string, Array<{ name: string; label: string }>>>(
    (accumulator, choice) => {
      const listName = String(choice.list_name ?? "default");
      if (!accumulator[listName]) {
        accumulator[listName] = [];
      }
      accumulator[listName]!.push({
        name: String(choice.name ?? ""),
        label: String(choice.label ?? choice.name ?? ""),
      });
      return accumulator;
    },
    {},
  );

  return {
    projectUid: project.uid,
    projectName: project.name,
    settings: (project.content?.settings as Record<string, unknown>) ?? {},
    fields: survey
      .filter((row) => !String(row.type ?? "").startsWith("begin_") && !String(row.type ?? "").startsWith("end_"))
      .map((row) => {
        const match = String(row.type ?? "").match(/^select_(?:one|multiple)\s+(.+)$/u);
        const choiceList = match?.[1];
        return {
          name: String(row.name ?? ""),
          label: String(row.label ?? row.name ?? ""),
          type: String(row.type ?? ""),
          required: row.required ? String(row.required) : undefined,
          isRequired: String(row.required ?? "").toLowerCase() === "true",
          choiceList,
          options: choiceList ? choiceMap[choiceList] ?? [] : undefined,
        };
      }),
    groups: [],
    repeats: [],
    choices: choiceMap,
    metadata: {
      totalQuestions: survey.filter(
        (row) => !String(row.type ?? "").startsWith("begin_") && !String(row.type ?? "").startsWith("end_"),
      ).length,
      languages: ["Spanish"],
      totalGroups: 0,
      totalRepeats: 0,
      version: String((project.content?.settings as Record<string, unknown>)?.version ?? ""),
      deploymentActive: Boolean(project.deployment__active),
    },
  };
}

function createSubmissionRecord(
  nextId: number,
  record: Record<string, unknown>,
): KoboSubmission {
  return {
    _id: nextId,
    _uuid: `uuid-${nextId}`,
    _submission_time: "2026-04-18T12:00:00.000Z",
    _submitted_by: "analista",
    ...record,
  };
}

export function createMockServices(): ServerServices {
  const projects: KoboProject[] = [
    {
      uid: "proj-1",
      name: "Encuesta Salud Materna",
      asset_type: "survey",
      status: "deployed",
      owner: "https://example.test/api/v2/users/analista/",
      owner__username: "analista",
      permissions: [
        {
          user: "https://example.test/api/v2/users/analista/",
          permission: "https://example.test/api/v2/permissions/manage_asset/",
          label: "Manage project",
        },
        {
          user: "https://example.test/api/v2/users/analista/",
          permission: "https://example.test/api/v2/permissions/view_submissions/",
          label: "View submissions",
        },
      ],
      has_deployment: true,
      deployment__active: true,
      deployment__submission_count: 3,
      deployment__uuid: "deploy-uuid-1",
      deployment__links: {
        url: "https://ee.example.test/x/proj-1",
        single_url: "https://ee.example.test/single/proj-1",
        preview_url: "https://ee.example.test/preview/proj-1",
        offline_url: "https://ee.example.test/offline/proj-1",
      },
      deployment__data_download_links: {
        csv_legacy: "https://kc.example.test/analista/exports/proj-1/csv/",
      },
      version_id: "version-1",
      date_created: "2026-01-01T00:00:00.000Z",
      date_modified: "2026-01-02T00:00:00.000Z",
      settings: {
        description: "Proyecto de salud",
        sector: "Salud",
        country: "SV",
      },
      tag_string: "meal,salud",
      content: {
        survey: [
          { type: "text", name: "nombre", label: "Nombre", required: "true" },
          { type: "text", name: "region", label: "Región" },
          { type: "select_one yes_no", name: "tiene_hijos", label: "¿Tiene hijos?" },
        ],
        choices: [
          { list_name: "yes_no", name: "yes", label: "Sí" },
          { list_name: "yes_no", name: "no", label: "No" },
        ],
        settings: {
          form_title: "Encuesta Salud Materna",
          form_id: "encuesta_salud_materna",
          default_language: "Spanish",
          version: "20260418120000",
        },
      },
    },
    {
      uid: "proj-2",
      name: "Encuesta Salud Infantil",
      asset_type: "survey",
      status: "archived",
      owner: "https://example.test/api/v2/users/analista/",
      owner__username: "analista",
      permissions: [
        {
          user: "https://example.test/api/v2/users/analista/",
          permission: "https://example.test/api/v2/permissions/manage_asset/",
          label: "Manage project",
        },
      ],
      has_deployment: false,
      deployment__active: false,
      deployment__submission_count: 1,
      deployment__uuid: "deploy-uuid-2",
      deployment__links: {},
      deployment__data_download_links: {
        csv_legacy: "https://kc.example.test/analista/exports/proj-2/csv/",
      },
      version_id: "version-2",
      date_created: "2026-01-03T00:00:00.000Z",
      date_modified: "2026-01-04T00:00:00.000Z",
      settings: {
        description: "Proyecto alterno",
      },
      content: {
        survey: [],
        choices: [],
        settings: {
          form_title: "Encuesta Salud Infantil",
          form_id: "encuesta_salud_infantil",
          default_language: "Spanish",
          version: "20260418120001",
        },
      },
    },
  ];

  let submissions: KoboSubmission[] = [
    {
      _id: 1,
      _submission_time: "2026-04-01T10:00:00.000Z",
      _submitted_by: "encuestador_norte",
      _validation_status: {
        label: "approved",
      },
      nombre: "Maria Garcia",
      region: "Norte",
    },
    {
      _id: 2,
      _submission_time: "2026-04-02T10:00:00.000Z",
      _submitted_by: "encuestador_sur",
      _validation_status: {
        label: "pending",
      },
      nombre: "Maria Perez",
      region: "Sur",
      foto: "https://example.test/media/maria-perez.jpg",
    },
    {
      _id: 3,
      _submission_time: "2026-04-03T10:00:00.000Z",
      _submitted_by: "encuestador_sur",
      _validation_status: {
        label: "rejected",
      },
      nombre: "Juan Perez",
      region: "Sur",
    },
  ];
  let nextSubmissionId = 4;

  const permissions: KoboPermissionAssignment[] = [
    {
      id: 1,
      username: "analista",
      user: "https://example.test/api/v2/users/analista/",
      permission: "https://example.test/api/v2/permissions/view_submissions/",
      label: "View submissions",
    },
    {
      id: 2,
      username: "analista",
      user: "https://example.test/api/v2/users/analista/",
      permission: "https://example.test/api/v2/permissions/change_submissions/",
      label: "Edit submissions",
    },
  ];
  let nextPermissionId = 3;

  const logs = [
    {
      id: 1,
      action: "data.update",
      actor: "analista",
      date_created: "2026-04-10T09:00:00.000Z",
      metadata: {
        submissionId: "2",
      },
    },
  ];

  let exportsStore: KoboExportSetting[] = [
    {
      id: "exp-1",
      uid: "exp-1",
      name: "sync-export",
      export_type: "csv",
      status: "complete",
      download_url: "https://example.test/exports/sync-export.csv",
      data_url_csv: "https://example.test/exports/sync-export.csv",
      data_url_xlsx: "https://example.test/exports/sync-export.xlsx",
    },
  ];

  function parseUploadedWorkbook(buffer: Buffer): Record<string, unknown> | undefined {
    try {
      const workbook = XLSX.read(buffer, { type: "buffer" });
      const surveySheet = workbook.Sheets.survey;
      const choicesSheet = workbook.Sheets.choices;
      const settingsSheet = workbook.Sheets.settings;
      if (!surveySheet || !choicesSheet || !settingsSheet) {
        return undefined;
      }

      return {
        survey: XLSX.utils.sheet_to_json<Record<string, unknown>>(surveySheet),
        choices: XLSX.utils.sheet_to_json<Record<string, unknown>>(choicesSheet),
        settings: XLSX.utils.sheet_to_json<Record<string, unknown>>(settingsSheet)[0] ?? {},
      };
    } catch {
      return undefined;
    }
  }

  function getProject(uid: string): KoboProject {
    const project = projects.find((item) => item.uid === uid);
    if (!project) {
      throw new Error("Proyecto no encontrado.");
    }
    return project;
  }

  function getEffectivePermissions(projectUid: string): KoboEffectivePermissions {
    const assignments = permissions.filter(() => true);
    const anonymous = assignments.filter((item) => item.username === "AnonymousUser");
    return {
      currentUser: {
        codes: ["manage_asset", "view_submissions"],
        labels: ["Manage project", "View submissions"],
      },
      anonymousAccess: {
        allowAnonymousSubmission: anonymous.some((item) => String(item.permission).includes("add_submissions")),
        publicForm: anonymous.some((item) => String(item.permission).includes("view_asset")),
        publicSubmissions: anonymous.some((item) => String(item.permission).includes("view_submissions")),
      },
      assignments,
    };
  }

  const apis = {
    client: {
      resolveUrl(pathOrUrl: string) {
        return pathOrUrl.startsWith("http")
          ? pathOrUrl
          : `https://example.test${pathOrUrl}`;
      },
      async getBinary() {
        return Buffer.from("fake-media");
      },
    },
    projects: {
      async listProjects(params: { status?: string; search?: string; limit?: number } = {}) {
        const filtered = projects.filter((project) => {
          if (params.status === "active") {
            return project.status !== "archived";
          }
          if (params.status === "archived") {
            return project.status === "archived";
          }
          return true;
        });
        const searched = params.search
          ? filtered.filter((project) =>
              project.name.toLowerCase().includes(params.search!.toLowerCase()),
            )
          : filtered;
        return searched.slice(0, params.limit ?? 50);
      },
      async getProject(uid: string) {
        return getProject(uid);
      },
      async createProject(data: { name: string }) {
        const project: KoboProject = {
          uid: `proj-${projects.length + 1}`,
          name: data.name,
          asset_type: "survey",
          status: "deployed",
          owner: "https://example.test/api/v2/users/analista/",
          owner__username: "analista",
          permissions: [
            {
              user: "https://example.test/api/v2/users/analista/",
              permission: "https://example.test/api/v2/permissions/manage_asset/",
              label: "Manage project",
            },
          ],
          has_deployment: true,
          deployment__active: true,
          deployment__submission_count: 0,
          deployment__uuid: `deploy-uuid-${projects.length + 1}`,
          deployment__links: {
            url: `https://ee.example.test/x/proj-${projects.length + 1}`,
            single_url: `https://ee.example.test/single/proj-${projects.length + 1}`,
          },
          deployment__data_download_links: {
            csv_legacy: `https://kc.example.test/analista/exports/proj-${projects.length + 1}/csv/`,
          },
          version_id: `version-${projects.length + 1}`,
          date_created: "2026-04-18T12:00:00.000Z",
          date_modified: "2026-04-18T12:00:00.000Z",
          settings: {},
          content: {
            survey: [],
            choices: [],
            settings: {
              form_title: data.name,
              form_id: data.name.toLowerCase().replace(/\s+/g, "_"),
              default_language: "Spanish",
              version: "20260418120002",
            },
          },
        };
        projects.push(project);
        return project;
      },
      async patchProject(uid: string, data: Record<string, unknown>) {
        const project = getProject(uid);
        Object.assign(project, data);
        return project;
      },
      async updateProject(uid: string, data: Record<string, unknown>) {
        const project = getProject(uid);
        Object.assign(project, {
          ...(data.name ? { name: data.name } : {}),
          ...(data.tags ? { tag_string: (data.tags as string[]).join(",") } : {}),
          settings: {
            ...(project.settings ?? {}),
            ...(typeof data.description === "string" ? { description: data.description } : {}),
            ...(typeof data.sector === "string" ? { sector: data.sector } : {}),
            ...(typeof data.country === "string" ? { country: data.country } : {}),
          },
        });
        return project;
      },
      async cloneProject(uid: string, newName: string) {
        const original = getProject(uid);
        const clone = {
          ...original,
          uid: `proj-${projects.length + 1}`,
          name: newName,
        };
        projects.push(clone);
        return clone;
      },
      async transferOwnership() {},
    },
    forms: {
      async getXlsForm() {
        return Buffer.from("xlsx");
      },
      async uploadXlsForm(projectUid: string, _fileName: string, buffer?: Buffer) {
        const project = getProject(projectUid);
        const parsed = buffer ? parseUploadedWorkbook(buffer) : undefined;
        if (parsed) {
          project.content = parsed;
          project.date_modified = "2026-04-19T12:00:00.000Z";
        }
        return project;
      },
      async deployForm() {
        return { active: true };
      },
      async redeployForm() {
        return { active: true };
      },
      async getDeployment(projectUid: string) {
        const project = getProject(projectUid);
        return {
          active: project.deployment__active,
          identifier: project.deployment__uuid,
          url: project.deployment__links?.url,
          single_url: project.deployment__links?.single_url,
          preview_url: project.deployment__links?.preview_url,
          offline_url: project.deployment__links?.offline_url,
          submission_count: project.deployment__submission_count,
        };
      },
      async getDeploymentSummary(projectUid: string) {
        const project = getProject(projectUid);
        return {
          active: Boolean(project.deployment__active),
          deploymentId: project.deployment__uuid,
          submissionCount: project.deployment__submission_count,
          links: {
            formUrl: project.deployment__links?.url,
            singleSubmissionUrl: project.deployment__links?.single_url,
            previewUrl: project.deployment__links?.preview_url,
            offlineUrl: project.deployment__links?.offline_url,
            raw: project.deployment__links as Record<string, string>,
          },
          raw: {},
        };
      },
      async getLiveLinks(projectUid: string) {
        const project = getProject(projectUid);
        return {
          formUrl: project.deployment__links?.url,
          singleSubmissionUrl: project.deployment__links?.single_url,
          previewUrl: project.deployment__links?.preview_url,
          offlineUrl: project.deployment__links?.offline_url,
          raw: project.deployment__links as Record<string, string>,
        };
      },
      async getFormDefinition(projectUid: string) {
        const project = getProject(projectUid);
        return {
          project,
          schema: buildProjectSchema(project),
          content: (project.content ?? {}) as Record<string, unknown>,
        };
      },
      async listFields(projectUid: string) {
        return buildProjectSchema(getProject(projectUid)).fields;
      },
      async getProjectSchema(projectUid: string) {
        return buildProjectSchema(getProject(projectUid));
      },
    },
    submissions: {
      async createSubmission(_projectUid: string, record: Record<string, unknown>) {
        const submission = createSubmissionRecord(nextSubmissionId, record);
        nextSubmissionId += 1;
        submissions = [...submissions, submission];
        return submission;
      },
      async listSubmissions(
        _projectUid: string,
        params: {
          query?: string;
          filters?: Record<string, unknown>;
          dateRange?: { gte?: string; lte?: string };
          validationStatus?: string;
          limit?: number;
          offset?: number;
        } = {},
      ) {
        const result = applySubmissionQuery(submissions, {
          query: params.query,
          filters: params.filters,
          dateRange: params.dateRange,
          validationStatus: params.validationStatus as any,
          limit: params.limit,
          offset: params.offset,
        });
        return {
          count: applySubmissionQuery(submissions, {
            query: params.query,
            filters: params.filters,
            dateRange: params.dateRange,
            validationStatus: params.validationStatus as any,
          }).length,
          results: result,
        };
      },
      async listAllSubmissions(
        _projectUid: string,
        params: {
          query?: string;
          filters?: Record<string, unknown>;
          dateRange?: { gte?: string; lte?: string };
          validationStatus?: string;
          limit?: number;
          offset?: number;
        } = {},
      ) {
        return applySubmissionQuery(submissions, {
          query: params.query,
          filters: params.filters,
          dateRange: params.dateRange,
          validationStatus: params.validationStatus as any,
          limit: params.limit,
          offset: params.offset,
        });
      },
      async getSubmission(_projectUid: string, submissionId: string) {
        const submission = submissions.find((item) => String(item._id) === submissionId);
        if (!submission) {
          throw new Error("Registro no encontrado.");
        }
        return submission;
      },
      async editSubmission(_projectUid: string, submissionId: string, changes: Record<string, unknown>) {
        const submission = submissions.find((item) => String(item._id) === submissionId);
        if (!submission) {
          throw new Error("Registro no encontrado.");
        }
        Object.assign(submission, changes);
        return submission;
      },
      async deleteSubmission(_projectUid: string, submissionId: string) {
        submissions = submissions.filter((item) => String(item._id) !== submissionId);
      },
      async duplicateSubmission(_projectUid: string, submissionId: string, overrides: Record<string, unknown> = {}) {
        const submission = submissions.find((item) => String(item._id) === submissionId);
        if (!submission) {
          throw new Error("Registro no encontrado.");
        }
        const duplicated = createSubmissionRecord(
          nextSubmissionId,
          {
            ...Object.fromEntries(Object.entries(submission).filter(([key]) => !key.startsWith("_"))),
            ...overrides,
          },
        );
        nextSubmissionId += 1;
        submissions = [...submissions, duplicated];
        return duplicated;
      },
      async detectDuplicateGroups(
        _projectUid: string,
        params: {
          query?: string;
          filters?: Record<string, unknown>;
          dateRange?: { gte?: string; lte?: string };
          validationStatus?: string;
        },
        matchBy: string[],
      ) {
        const filtered = applySubmissionQuery(submissions, {
          query: params.query,
          filters: params.filters,
          dateRange: params.dateRange,
          validationStatus: params.validationStatus as any,
        });
        return buildDuplicateGroups(filtered, matchBy);
      },
      async mergeDuplicateSubmissions(
        _projectUid: string,
        primarySubmissionId: string,
        secondarySubmissionIds: string[],
        strategy: "fill_blanks_only" | "source_wins",
      ) {
        const primary = submissions.find((item) => String(item._id) === primarySubmissionId);
        if (!primary) {
          throw new Error("Registro principal no encontrado.");
        }
        const secondaries = secondarySubmissionIds.map((submissionId) => {
          const submission = submissions.find((item) => String(item._id) === submissionId);
          if (!submission) {
            throw new Error(`Registro secundario ${submissionId} no encontrado.`);
          }
          return submission;
        });

        const primaryBefore = JSON.parse(JSON.stringify(primary)) as KoboSubmission;
        const patch = mergeSubmissionRecords(primaryBefore, secondaries, strategy);
        Object.assign(primary, patch);
        submissions = submissions.filter(
          (item) => !secondarySubmissionIds.includes(String(item._id)),
        );

        return {
          primaryBefore,
          primaryAfter: primary,
          deletedSubmissions: secondaries,
          appliedChanges: patch,
        };
      },
      async upsertSubmission(_projectUid: string, record: Record<string, unknown>, matchBy: string[]) {
        const matches = submissions.filter((submission) =>
          matchBy.every((field) => {
            const value = record[field];
            if (value == null || value === "") {
              throw new Error(`El campo '${field}' es obligatorio para hacer upsert.`);
            }
            return submission[field] === value;
          }),
        );

        if (matches.length === 0) {
          const created = createSubmissionRecord(nextSubmissionId, record);
          nextSubmissionId += 1;
          submissions = [...submissions, created];
          return {
            mode: "created" as const,
            matchedBy: matchBy,
            matchedCount: 0,
            submission: created,
          };
        }

        if (matches.length === 1) {
          Object.assign(matches[0]!, record);
          return {
            mode: "updated" as const,
            matchedBy: matchBy,
            matchedCount: 1,
            matchedSubmissionId: String(matches[0]!._id),
            submission: matches[0]!,
          };
        }

        return {
          mode: "ambiguous" as const,
          matchedBy: matchBy,
          matchedCount: matches.length,
          candidates: matches,
        };
      },
      async bulkUpsert(_projectUid: string, records: Array<Record<string, unknown>>, matchBy: string[]) {
        let created = 0;
        let updated = 0;
        let ambiguous = 0;
        let failed = 0;
        const failures: string[] = [];
        const results: SubmissionUpsertResult[] = [];

        for (const [index, record] of records.entries()) {
          try {
            const result = await (apis.submissions as any).upsertSubmission(_projectUid, record, matchBy);
            results.push(result);
            if (result.mode === "created") {
              created += 1;
            } else if (result.mode === "updated") {
              updated += 1;
            } else {
              ambiguous += 1;
              failures.push(
                `Fila ${index + 2}: encontré ${result.matchedCount} coincidencias para ${matchBy.join(", ")}.`,
              );
            }
          } catch (error) {
            failed += 1;
            failures.push(
              `Fila ${index + 2}: ${error instanceof Error ? error.message : "error desconocido"}`,
            );
          }
        }

        return { created, updated, ambiguous, failed, failures, results };
      },
      async bulkCreate(_projectUid: string, records: Array<Record<string, unknown>>) {
        const results = records.map((record) => {
          const submission = createSubmissionRecord(nextSubmissionId, record);
          nextSubmissionId += 1;
          return submission;
        });
        submissions = [...submissions, ...results];
        return { created: results.length, failed: 0, failures: [], results };
      },
      async bulkEdit(_projectUid: string, _filter: Record<string, unknown>, _changes: Record<string, unknown>) {
        return { updated: 2, failed: 0, failures: [] };
      },
      async bulkDelete(_projectUid: string, _filter: Record<string, unknown>) {
        return { deleted: 2, failed: 0, failures: [] };
      },
      async setValidationStatus(_projectUid: string, submissionId: string, status: string) {
        const submission = submissions.find((item) => String(item._id) === submissionId);
        if (!submission) {
          throw new Error("Registro no encontrado.");
        }
        submission._validation_status = { label: status };
        return submission;
      },
    },
    permissions: {
      async listPermissions() {
        return permissions;
      },
      async grantPermission(_projectUid: string, username: string, grantedPermissions: string[]) {
        const created = grantedPermissions.map((permission) => ({
          id: nextPermissionId++,
          username,
          user: `https://example.test/api/v2/users/${username}/`,
          permission: `https://example.test/api/v2/permissions/${permission}/`,
          label: permission,
        }));
        permissions.push(...created);
        return created;
      },
      async revokePermission(_projectUid: string, username: string, permissionCodes?: string[]) {
        const before = permissions.length;
        const remaining = permissions.filter((item) => {
          if (item.username !== username) {
            return true;
          }
          if (!permissionCodes) {
            return false;
          }
          return !permissionCodes.some((code) => String(item.permission).includes(code));
        });
        permissions.splice(0, permissions.length, ...remaining);
        return { removed: before - permissions.length, total: before };
      },
      async copyTeam() {
        return { copied: permissions.length };
      },
      async getEffectivePermissions(projectUid: string) {
        return getEffectivePermissions(projectUid);
      },
      async updateSharingSettings(_projectUid: string, changes: Record<string, boolean | undefined>) {
        const addAnonymousPermission = (code: string, label: string) => {
          if (!permissions.some((item) => item.username === "AnonymousUser" && String(item.permission).includes(code))) {
            permissions.push({
              id: nextPermissionId++,
              username: "AnonymousUser",
              user: "https://example.test/api/v2/users/AnonymousUser/",
              permission: `https://example.test/api/v2/permissions/${code}/`,
              label,
            });
          }
        };

        const removeAnonymousPermission = (code: string) => {
          const remaining = permissions.filter(
            (item) => !(item.username === "AnonymousUser" && String(item.permission).includes(code)),
          );
          permissions.splice(0, permissions.length, ...remaining);
        };

        if (changes.allowAnonymousSubmission === true) {
          addAnonymousPermission("add_submissions", "Add submissions");
        }
        if (changes.allowAnonymousSubmission === false) {
          removeAnonymousPermission("add_submissions");
        }
        if (changes.publicForm === true || changes.publicSubmissions === true) {
          addAnonymousPermission("view_asset", "View form");
        }
        if (changes.publicForm === false && changes.publicSubmissions !== true) {
          removeAnonymousPermission("view_asset");
        }
        if (changes.publicSubmissions === true) {
          addAnonymousPermission("view_submissions", "View submissions");
        }
        if (changes.publicSubmissions === false) {
          removeAnonymousPermission("view_submissions");
        }

        return getEffectivePermissions("proj-1");
      },
    },
    exports: {
      async downloadExportFile(_url: string) {
        return Buffer.from("a,b" + String.fromCharCode(10) + "1,2" + String.fromCharCode(10));
      },
      async listExports() {
        return exportsStore;
      },
      async createExport(
        _projectUid: string,
        payload: {
          format: string;
          name?: string;
          query?: string;
          filters?: Record<string, unknown>;
          dateRange?: { gte?: string; lte?: string };
          validationStatus?: string;
          fields?: string[];
        },
      ) {
        const created: KoboExportSetting = {
          id: `exp-${exportsStore.length + 1}`,
          uid: `exp-${exportsStore.length + 1}`,
          name: payload.name ?? `export-${payload.format}`,
          export_type: payload.format,
          status: "complete",
          download_url: `https://example.test/exports/export-${payload.format}`,
          data_url_csv: "https://example.test/exports/export.csv",
          data_url_xlsx: "https://example.test/exports/export.xlsx",
          data: {
            query: payload.query,
            filters: payload.filters,
            fields: payload.fields,
          },
        };
        exportsStore = [...exportsStore, created];
        return created;
      },
      async getExport(_projectUid: string, exportId: string | number) {
        const exportSetting = exportsStore.find((item) => String(item.uid ?? item.id) === String(exportId));
        if (!exportSetting) {
          throw new Error("Exportación no encontrada.");
        }
        return exportSetting;
      },
      async deleteExport(_projectUid: string, exportId: string | number) {
        exportsStore = exportsStore.filter((item) => String(item.uid ?? item.id) !== String(exportId));
      },
      async waitForExport(_projectUid: string, exportId: string | number) {
        const exportSetting = exportsStore.find((item) => String(item.uid ?? item.id) === String(exportId));
        if (!exportSetting) {
          throw new Error("Exportación no encontrada.");
        }
        return exportSetting;
      },
      async getOrCreateSyncExport(_projectUid: string, format: "xls" | "csv") {
        return {
          exportSetting: exportsStore[0],
          url: `https://example.test/exports/sync.${format === "xls" ? "xlsx" : format}`,
        };
      },
    },
    logs: {
      async getProjectActivity(_projectUid: string, params: { limit?: number; action?: string; actor?: string } = {}) {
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
          .slice(0, params.limit ?? 20);
      },
      async getProjectLogs() {
        return logs;
      },
      async getAccountLogs() {
        return logs;
      },
    },
    media: {
      async listSubmissionMedia(_projectUid: string, submissionId: string) {
        const submission = submissions.find((item) => String(item._id) === submissionId);
        if (!submission || !submission.foto) {
          return [];
        }
        return [
          {
            fieldName: "foto",
            url: String(submission.foto),
            fileName: "maria-perez.jpg",
            mimeType: "image/jpeg",
          },
        ];
      },
      async getMediaFile() {
        return Buffer.from("fake-media");
      },
      extractMediaReferences() {
        return [];
      },
    },
  };

  const baseConfig = createBaseConfig();
  const services = {
    config: baseConfig,
    apis: apis as unknown as ServerServices["apis"],
    core: createCore(baseConfig, apis as unknown as ServerServices["apis"]),
    formBuilder: createFormBuilder(),
  };

  return services;
}
