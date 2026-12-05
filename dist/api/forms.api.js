import { describeLocalizedText } from "../utils/bulkSubmissions.js";
import { ProjectsApi } from "./projects.api.js";
function buildChoiceLookup(project) {
    const content = (project.content ?? {});
    const rawChoices = Array.isArray(content.choices)
        ? content.choices
        : [];
    return rawChoices.reduce((accumulator, choice) => {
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
    }, {});
}
function extractChoiceList(type) {
    const match = type.match(/^select_(?:one|multiple)\s+(.+)$/u);
    return match?.[1];
}
function flattenLinkCandidates(...records) {
    const collected = {};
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
function toLiveLinks(project, deployment = {}) {
    const raw = flattenLinkCandidates(project.deployment__links, deployment);
    return {
        formUrl: raw.url ??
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
    client;
    projectsApi;
    constructor(client, projectsApi) {
        this.client = client;
        this.projectsApi = projectsApi ?? new ProjectsApi(client);
    }
    async getXlsForm(projectUid) {
        return this.client.getBinary(`/api/v2/assets/${projectUid}/xls/`);
    }
    async uploadXlsForm(projectUid, fileName, buffer, mimeType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet") {
        const importJob = await this.client.post("/api/v2/imports/", this.buildImportFormData(projectUid, fileName, buffer, mimeType), {
            headers: {},
            skipCache: true,
        });
        const completed = await this.waitForImport(importJob);
        if (completed.status && completed.status !== "complete") {
            throw new Error(completed.messages?.join("\n") ||
                `La importación del XLSForm no finalizó correctamente. Estado: ${completed.status}`);
        }
        return this.projectsApi.getProject(projectUid);
    }
    async deployForm(projectUid) {
        return this.client.post(`/api/v2/assets/${projectUid}/deployment/`, {
            active: true,
        });
    }
    async redeployForm(projectUid) {
        return this.client.patch(`/api/v2/assets/${projectUid}/deployment/`, {
            active: true,
        });
    }
    async getDeployment(projectUid) {
        return this.client.get(`/api/v2/assets/${projectUid}/deployment/`);
    }
    async getDeploymentSummary(projectUid) {
        const project = await this.projectsApi.getProject(projectUid);
        const deployment = project.has_deployment || project.deployment__active
            ? await this.getDeployment(projectUid).catch(() => ({}))
            : {};
        return {
            active: Boolean(deployment.active ??
                project.deployment__active ??
                project.has_deployment),
            deploymentId: String(deployment.identifier ??
                deployment.uid ??
                project.deployment__uuid ??
                "") || undefined,
            submissionCount: Number(deployment.submission_count ??
                project.deployment__submission_count ??
                0) || 0,
            lastSubmissionTime: typeof deployment.last_submission_time === "string"
                ? String(deployment.last_submission_time)
                : undefined,
            links: toLiveLinks(project, deployment),
            raw: deployment,
        };
    }
    async getLiveLinks(projectUid) {
        const summary = await this.getDeploymentSummary(projectUid);
        return summary.links;
    }
    async getFormDefinition(projectUid) {
        const project = await this.projectsApi.getProject(projectUid);
        const schema = await this.getProjectSchema(projectUid);
        return {
            project,
            schema,
            content: (project.content ?? {}),
        };
    }
    async listFields(projectUid) {
        const schema = await this.getProjectSchema(projectUid);
        return schema.fields;
    }
    async getProjectSchema(projectUid) {
        const project = await this.projectsApi.getProject(projectUid);
        const content = (project.content ?? {});
        const rawSurvey = Array.isArray(content.survey)
            ? content.survey
            : [];
        const settings = typeof content.settings === "object" && content.settings !== null
            ? content.settings
            : {
                form_title: project.name,
                form_id: project.uid,
                default_language: "Spanish",
                version: "",
            };
        const choices = buildChoiceLookup(project);
        const groups = [];
        const repeats = [];
        const fields = [];
        const groupStack = [];
        const repeatStack = [];
        const languages = new Set([settings.default_language].filter(Boolean));
        for (const row of rawSurvey) {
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
                ...(typeof row.$xpath === "string"
                    ? { xpath: String(row.$xpath) }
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
    buildImportFormData(projectUid, fileName, buffer, mimeType) {
        const formData = new FormData();
        const assetUrl = this.client.resolveUrl(`/api/v2/assets/${projectUid}/`);
        formData.set("destination", assetUrl);
        formData.set("assetUid", projectUid);
        formData.set("name", fileName);
        formData.set("base64Encoded", `data:${mimeType};base64,${buffer.toString("base64")}`);
        return formData;
    }
    async waitForImport(importJob, maxAttempts = 30, intervalMs = 2_000) {
        if (!importJob.url) {
            return importJob;
        }
        for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
            const current = await this.client.get(importJob.url);
            if (current.status === "complete" || current.status === "error") {
                return current;
            }
            await new Promise((resolve) => setTimeout(resolve, intervalMs));
        }
        return this.client.get(importJob.url);
    }
}
//# sourceMappingURL=forms.api.js.map