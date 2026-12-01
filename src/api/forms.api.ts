import type {
  KoboDeploymentSummary,
  KoboLiveLinks,
  KoboProject,
  ProjectFieldSchema,
  ProjectSchema,
  SettingsRow,
  SurveyRow,
} from "../types.js";
import { describeLocalizedText } from "../utils/bulkSubmissions.js";
import type { KoboApiClient } from "./client.js";
import { ProjectsApi } from "./projects.api.js";

interface KoboImportJob {
  uid?: string;
  status?: string;
  url?: string;
  messages?: string[];
  asset_uid?: string;
  uid_asset?: string;
  [key: string]: unknown;
}

function buildChoiceLookup(project: KoboProject): Record<string, Array<{ name: string; label: string }>> {
  const content = (project.content ?? {}) as Record<string, unknown>;
  const rawChoices = Array.isArray(content.choices)
    ? (content.choices as Array<Record<string, unknown>>)
    : [];

  return rawChoices.reduce<Record<string, Array<{ name: string; label: string }>>>(
    (accumulator, choice) => {
      const listName = typeof choice.list_name === "string" ? choice.list_name : "default";
      if (!accumulator[listName]) {
        accumulator[listName] = [];
      }

      const label = describeLocalizedText(choice.label);
      accumulator[listName].push({
        name: String(choice.name ?? ""),
        label: label.text || String(choice.name ?? ""),
      });

      return accumulator;
    },
    {},
  );
}

function extractChoiceList(type: string): string | undefined {
  const match = type.match(/^select_(?:one|multiple)\s+(.+)$/u);
  return match?.[1];
}

function flattenLinkCandidates(...records: Array<Record<string, unknown> | undefined>): Record<string, string> {
  const collected: Record<string, string> = {};

  for (const record of records) {
    if (!record) {
      continue;
    }

    for (const [key, value] of Object.entries(record)) {
      if (typeof value === "string" && /^https?:\/\//u.test(value)) {
        collected[key] = value;
      }
    }
  }

  return collected;
}

function toLiveLinks(project: KoboProject, deployment: Record<string, unknown> = {}): KoboLiveLinks {
  const raw = flattenLinkCandidates(
    project.deployment__links as Record<string, unknown> | undefined,
    deployment,
  );

  return {
    formUrl:
      raw.url ??
      raw.iframe_url ??
      raw.enketo_url,
    singleSubmissionUrl: raw.single_url,
    singleOnceUrl: raw.single_once_url,
    offlineUrl: raw.offline_url,
    previewUrl: raw.preview_url,
    publicFormUrl: raw.url ?? raw.public_url,
    publicSubmissionsUrl: raw.submission_url ?? raw.data_url,
    raw: Object.keys(raw).length > 0 ? raw : undefined,
  };
}

export class FormsApi {
  private readonly projectsApi: ProjectsApi;

  public constructor(
    private readonly client: KoboApiClient,
    projectsApi?: ProjectsApi,
  ) {
    this.projectsApi = projectsApi ?? new ProjectsApi(client);
  }

  public async getXlsForm(projectUid: string): Promise<Buffer> {
    return this.client.getBinary(`/api/v2/assets/${projectUid}/xls/`);
  }

  public async uploadXlsForm(
    projectUid: string,
    fileName: string,
    buffer: Buffer,
    mimeType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ): Promise<KoboProject> {
    const importJob = await this.client.post<KoboImportJob>(
      "/api/v2/imports/",
      this.buildImportFormData(projectUid, fileName, buffer, mimeType),
      {
        headers: {},
        skipCache: true,
      },
    );

    const completed = await this.waitForImport(importJob);
    if (completed.status && completed.status !== "complete") {
      throw new Error(
        completed.messages?.join("\n") ||
          `La importación del XLSForm no finalizó correctamente. Estado: ${completed.status}`,
      );
    }

    return this.projectsApi.getProject(projectUid);
  }

  public async deployForm(projectUid: string): Promise<Record<string, unknown>> {
    return this.client.post(`/api/v2/assets/${projectUid}/deployment/`, {
      active: true,
    });
  }

  public async redeployForm(projectUid: string): Promise<Record<string, unknown>> {
    return this.client.patch(`/api/v2/assets/${projectUid}/deployment/`, {
      active: true,
    });
  }

  public async getDeployment(projectUid: string): Promise<Record<string, unknown>> {
    return this.client.get(`/api/v2/assets/${projectUid}/deployment/`);
  }

  public async getDeploymentSummary(projectUid: string): Promise<KoboDeploymentSummary> {
    const project = await this.projectsApi.getProject(projectUid);
    const deployment =
      project.has_deployment || project.deployment__active
        ? await this.getDeployment(projectUid).catch(() => ({}))
        : {};

    return {
      active: Boolean(
        (deployment as Record<string, unknown>).active ??
          project.deployment__active ??
          project.has_deployment,
      ),
      deploymentId:
        String(
          (deployment as Record<string, unknown>).identifier ??
            (deployment as Record<string, unknown>).uid ??
            project.deployment__uuid ??
            "",
        ) || undefined,
      submissionCount:
        Number(
          (deployment as Record<string, unknown>).submission_count ??
            project.deployment__submission_count ??
            0,
        ) || 0,
      lastSubmissionTime:
        typeof (deployment as Record<string, unknown>).last_submission_time === "string"
          ? String((deployment as Record<string, unknown>).last_submission_time)
          : undefined,
      links: toLiveLinks(project, deployment),
      raw: deployment,
    };
  }

  public async getLiveLinks(projectUid: string): Promise<KoboLiveLinks> {
    const summary = await this.getDeploymentSummary(projectUid);
    return summary.links;
  }

  public async getFormDefinition(projectUid: string): Promise<{
    project: KoboProject;
    schema: ProjectSchema;
    content: Record<string, unknown>;
  }> {
    const project = await this.projectsApi.getProject(projectUid);
    const schema = await this.getProjectSchema(projectUid);
    return {
      project,
      schema,
      content: (project.content ?? {}) as Record<string, unknown>,
    };
  }

  public async listFields(projectUid: string): Promise<ProjectFieldSchema[]> {
    const schema = await this.getProjectSchema(projectUid);
    return schema.fields;
  }

  public async getProjectSchema(projectUid: string): Promise<ProjectSchema> {
    const project = await this.projectsApi.getProject(projectUid);
    const content = (project.content ?? {}) as Record<string, unknown>;
    const rawSurvey = Array.isArray(content.survey)
      ? (content.survey as Array<Record<string, unknown>>)
      : [];
    const settings =
      typeof content.settings === "object" && content.settings !== null
        ? (content.settings as SettingsRow)
        : {
            form_title: project.name,
            form_id: project.uid,
            default_language: "Spanish",
            version: "",
          };
    const choices = buildChoiceLookup(project);

    const groups: Array<{ name: string; label: string; path: string[] }> = [];
    const repeats: Array<{ name: string; label: string; path: string[] }> = [];
    const fields: ProjectFieldSchema[] = [];
    const groupStack: Array<{ name: string; label: string }> = [];
    const repeatStack: Array<{ name: string; label: string }> = [];
    const languages = new Set<string>([settings.default_language].filter(Boolean));

    for (const row of rawSurvey as unknown as SurveyRow[]) {
      const type = String(row.type ?? "");
      const name = String(row.name ?? "");
      const label = describeLocalizedText(row.label);
      const hint = describeLocalizedText(row.hint);
      for (const language of Object.keys(label.byLanguage ?? {})) {
        languages.add(language);
      }
      for (const language of Object.keys(hint.byLanguage ?? {})) {
        languages.add(language);
      }

      if (type.startsWith("begin_group")) {
        groupStack.push({ name, label: label.text || name });
        groups.push({
          name,
          label: label.text || name,
          path: groupStack.map((item) => item.name),
        });
        continue;
      }

      if (type.startsWith("end_group")) {
        groupStack.pop();
        continue;
      }

      if (type.startsWith("begin_repeat")) {
        repeatStack.push({ name, label: label.text || name });
        repeats.push({
          name,
          label: label.text || name,
          path: repeatStack.map((item) => item.name),
        });
        continue;
      }

      if (type.startsWith("end_repeat")) {
        repeatStack.pop();
        continue;
      }

      if (!name) {
        continue;
      }

      const choiceList = extractChoiceList(type);
      const required = row.required ? String(row.required) : undefined;
      fields.push({
        name,
        label: label.text || name,
        ...(label.byLanguage ? { labelByLanguage: label.byLanguage } : {}),
        type,
        ...(groupStack.length ? { groupPath: groupStack.map((item) => item.name) } : {}),
        ...(repeatStack.length ? { repeatPath: repeatStack.map((item) => item.name) } : {}),
        ...(required ? { required, isRequired: ["true", "yes", "1"].includes(required.toLowerCase()) } : {}),
        ...(row.relevant ? { relevant: String(row.relevant) } : {}),
        ...(row.constraint ? { constraint: String(row.constraint) } : {}),
        ...(hint.text ? { hint: hint.text } : {}),
        ...(hint.byLanguage ? { hintByLanguage: hint.byLanguage } : {}),
        ...(row.appearance ? { appearance: String(row.appearance) } : {}),
        ...(row.default ? { defaultValue: String(row.default) } : {}),
        ...(row.readonly ? { readonly: String(row.readonly) } : {}),
        ...(choiceList ? { choiceList, options: choices[choiceList] ?? [] } : {}),
        ...(typeof ((row as unknown) as Record<string, unknown>).$xpath === "string"
          ? { xpath: String(((row as unknown) as Record<string, unknown>).$xpath) }
          : {}),
      });
    }

    return {
      projectUid,
      projectName: project.name,
      settings,
      fields,
      groups,
      repeats,
      choices,
      metadata: {
        totalQuestions: fields.length,
        languages: [...languages].filter(Boolean),
        totalGroups: groups.length,
        totalRepeats: repeats.length,
        version: String(settings.version ?? project.version_id ?? ""),
        deploymentActive: Boolean(project.deployment__active ?? project.has_deployment),
      },
    };
  }

  private buildImportFormData(
    projectUid: string,
    fileName: string,
    buffer: Buffer,
    mimeType: string,
  ): FormData {
    const formData = new FormData();
    const assetUrl = this.client.resolveUrl(`/api/v2/assets/${projectUid}/`);
    formData.set("destination", assetUrl);
    formData.set("assetUid", projectUid);
    formData.set("name", fileName);
    formData.set(
      "base64Encoded",
      `data:${mimeType};base64,${buffer.toString("base64")}`,
    );
    return formData;
  }

  private async waitForImport(
    importJob: KoboImportJob,
    maxAttempts = 30,
    intervalMs = 2_000,
  ): Promise<KoboImportJob> {
    if (!importJob.url) {
      return importJob;
    }

    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const current = await this.client.get<KoboImportJob>(importJob.url);
      if (current.status === "complete" || current.status === "error") {
        return current;
      }
      await new Promise((resolve) => setTimeout(resolve, intervalMs));
    }

    return this.client.get<KoboImportJob>(importJob.url);
  }
}
