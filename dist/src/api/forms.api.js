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
        accumulator[listName].push({
            name: String(choice.name ?? ""),
            label: String(choice.label ?? choice.name ?? ""),
        });
        return accumulator;
    }, {});
}
function extractChoiceList(type) {
    const match = type.match(/^select_(?:one|multiple)\s+(.+)$/u);
    return match?.[1];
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
        const importJob = await this.client.post("/api/v2/imports/", undefined, {
            data: this.buildImportFormData(projectUid, fileName, buffer, mimeType),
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
        for (const row of rawSurvey) {
            const type = String(row.type ?? "");
            const name = String(row.name ?? "");
            const label = String(row.label ?? name);
            if (type.startsWith("begin_group")) {
                groupStack.push({ name, label });
                groups.push({
                    name,
                    label,
                    path: groupStack.map((item) => item.name),
                });
                continue;
            }
            if (type.startsWith("end_group")) {
                groupStack.pop();
                continue;
            }
            if (type.startsWith("begin_repeat")) {
                repeatStack.push({ name, label });
                repeats.push({
                    name,
                    label,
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
            fields.push({
                name,
                label,
                type,
                ...(groupStack.length ? { groupPath: groupStack.map((item) => item.name) } : {}),
                ...(repeatStack.length ? { repeatPath: repeatStack.map((item) => item.name) } : {}),
                ...(row.required ? { required: row.required } : {}),
                ...(row.relevant ? { relevant: row.relevant } : {}),
                ...(row.constraint ? { constraint: row.constraint } : {}),
                ...(choiceList ? { choiceList, options: choices[choiceList] ?? [] } : {}),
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
                languages: [settings.default_language].filter(Boolean),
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