import { createCore } from "../../src/core/index.js";
import { createFormBuilder } from "../../src/formBuilder/index.js";
const baseConfig = {
    KOBO_API_URL: "https://example.test",
    KOBO_TOKEN: "test-token",
    KOBO_DEFAULT_PROJECT_UID: "",
    KOBO_REQUEST_TIMEOUT_MS: 5_000,
    KOBO_MAX_RETRIES: 0,
    KOBO_CACHE_TTL_SECONDS: 60,
    KOBO_CONFIRMATION_TTL_MS: 50,
    KOBO_SESSION_TTL_MS: 60_000,
};
export function createMockServices() {
    const projects = [
        {
            uid: "proj-1",
            name: "Encuesta Salud Materna",
            asset_type: "survey",
            status: "deployed",
            has_deployment: true,
            deployment__submission_count: 3,
            date_created: "2026-01-01T00:00:00.000Z",
            date_modified: "2026-01-02T00:00:00.000Z",
            settings: {
                description: "Proyecto de salud",
            },
            content: {
                survey: [
                    { type: "text", name: "nombre", label: "Nombre" },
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
            has_deployment: false,
            deployment__submission_count: 1,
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
    let submissions = [
        {
            _id: 1,
            _submission_time: "2026-04-01T10:00:00.000Z",
            _submitted_by: "encuestador_norte",
            nombre: "Maria Garcia",
            region: "Norte",
        },
        {
            _id: 2,
            _submission_time: "2026-04-02T10:00:00.000Z",
            _submitted_by: "encuestador_sur",
            nombre: "Maria Perez",
            region: "Sur",
            foto: "https://example.test/media/maria-perez.jpg",
        },
        {
            _id: 3,
            _submission_time: "2026-04-03T10:00:00.000Z",
            _submitted_by: "encuestador_sur",
            nombre: "Juan Perez",
            region: "Sur",
        },
    ];
    const permissions = [
        {
            id: 1,
            username: "analista",
            permission: "view_submissions",
        },
    ];
    const logs = [
        {
            id: 1,
            action: "data.update",
            actor: "analista",
            date_created: "2026-04-10T09:00:00.000Z",
        },
    ];
    const exports = [
        {
            id: "exp-1",
            name: "sync-export",
            export_type: "csv",
            status: "complete",
            download_url: "https://example.test/exports/sync-export.csv",
        },
    ];
    const apis = {
        client: {
            resolveUrl(pathOrUrl) {
                return pathOrUrl.startsWith("http")
                    ? pathOrUrl
                    : `https://example.test${pathOrUrl}`;
            },
            async getBinary() {
                return Buffer.from("fake-media");
            },
        },
        projects: {
            async listProjects(params = {}) {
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
                    ? filtered.filter((project) => project.name.toLowerCase().includes(params.search.toLowerCase()))
                    : filtered;
                return searched.slice(0, params.limit ?? 50);
            },
            async getProject(uid) {
                const project = projects.find((item) => item.uid === uid);
                if (!project) {
                    throw new Error("Proyecto no encontrado.");
                }
                return project;
            },
            async createProject(data) {
                const project = {
                    uid: `proj-${projects.length + 1}`,
                    name: data.name,
                    asset_type: "survey",
                    status: "deployed",
                    has_deployment: true,
                    deployment__submission_count: 0,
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
            async patchProject(uid, data) {
                const project = projects.find((item) => item.uid === uid);
                if (!project) {
                    throw new Error("Proyecto no encontrado.");
                }
                Object.assign(project, data);
                return project;
            },
            async cloneProject(uid, newName) {
                const original = projects.find((item) => item.uid === uid);
                if (!original) {
                    throw new Error("Proyecto no encontrado.");
                }
                const clone = {
                    ...original,
                    uid: `proj-${projects.length + 1}`,
                    name: newName,
                };
                projects.push(clone);
                return clone;
            },
            async transferOwnership() { },
        },
        forms: {
            async getXlsForm() {
                return Buffer.from("xlsx");
            },
            async uploadXlsForm(projectUid) {
                const project = projects.find((item) => item.uid === projectUid);
                if (!project) {
                    throw new Error("Proyecto no encontrado.");
                }
                return project;
            },
            async deployForm() {
                return { active: true };
            },
            async redeployForm() {
                return { active: true };
            },
            async getDeployment() {
                return { active: true };
            },
            async getProjectSchema(projectUid) {
                const project = projects.find((item) => item.uid === projectUid);
                if (!project) {
                    throw new Error("Proyecto no encontrado.");
                }
                return {
                    projectUid,
                    projectName: project.name,
                    settings: project.content?.settings ?? {},
                    fields: [
                        {
                            name: "nombre",
                            label: "Nombre",
                            type: "text",
                        },
                    ],
                    groups: [],
                    repeats: [],
                    choices: {
                        yes_no: [
                            { name: "yes", label: "Sí" },
                            { name: "no", label: "No" },
                        ],
                    },
                    metadata: {
                        totalQuestions: 1,
                        languages: ["Spanish"],
                    },
                };
            },
        },
        submissions: {
            async listSubmissions(_projectUid, params = {}) {
                let result = [...submissions];
                if (params.query) {
                    result = result.filter((item) => String(item.nombre ?? "").toLowerCase().includes(params.query.toLowerCase()));
                }
                if (params.filters) {
                    for (const [field, value] of Object.entries(params.filters)) {
                        result = result.filter((item) => item[field] === value);
                    }
                }
                return {
                    count: result.length,
                    results: result,
                };
            },
            async getSubmission(_projectUid, submissionId) {
                const submission = submissions.find((item) => String(item._id) === submissionId);
                if (!submission) {
                    throw new Error("Registro no encontrado.");
                }
                return submission;
            },
            async editSubmission(_projectUid, submissionId, changes) {
                const submission = submissions.find((item) => String(item._id) === submissionId);
                if (!submission) {
                    throw new Error("Registro no encontrado.");
                }
                Object.assign(submission, changes);
                return submission;
            },
            async deleteSubmission(_projectUid, submissionId) {
                submissions = submissions.filter((item) => String(item._id) !== submissionId);
            },
            async bulkEdit(_projectUid, _filter, _changes) {
                return { updated: 2, failed: 0, failures: [] };
            },
            async bulkDelete(_projectUid, _filter) {
                return { deleted: 2, failed: 0, failures: [] };
            },
            async setValidationStatus(_projectUid, submissionId, status) {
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
            async grantPermission() {
                return permissions;
            },
            async revokePermission() {
                return { removed: 1, total: permissions.length };
            },
            async copyTeam() {
                return { copied: permissions.length };
            },
        },
        exports: {
            async listExports() {
                return exports;
            },
            async createExport(_projectUid, payload) {
                return {
                    id: "exp-new",
                    name: `export-${payload.format}`,
                    export_type: payload.format,
                    status: "complete",
                    download_url: `https://example.test/exports/export-${payload.format}`,
                };
            },
            async getExport() {
                return exports[0];
            },
            async waitForExport(_projectUid, _exportId) {
                return exports[0];
            },
            async getOrCreateSyncExport(_projectUid, format) {
                return {
                    exportSetting: exports[0],
                    url: `https://example.test/exports/sync.${format}`,
                };
            },
        },
        logs: {
            async getProjectLogs() {
                return logs;
            },
            async getAccountLogs() {
                return logs;
            },
        },
        media: {
            async listSubmissionMedia(_projectUid, submissionId) {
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
    const services = {
        config: baseConfig,
        apis: apis,
        core: createCore(baseConfig, apis),
        formBuilder: createFormBuilder(),
    };
    return services;
}
//# sourceMappingURL=mockServices.js.map