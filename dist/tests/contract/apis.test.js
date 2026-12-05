import MockAdapter from "axios-mock-adapter";
import { KoboApiClient } from "../../src/api/client.js";
import { ExportsApi } from "../../src/api/exports.api.js";
import { MediaApi } from "../../src/api/media.api.js";
import { PermissionsApi } from "../../src/api/permissions.api.js";
import { ProjectsApi } from "../../src/api/projects.api.js";
import { SubmissionsApi } from "../../src/api/submissions.api.js";
function createConfig() {
    return {
        KOBO_API_URL: "https://example.test",
        KOBO_TOKEN: "token",
        KOBO_DEFAULT_PROJECT_UID: "",
        KOBO_REQUEST_TIMEOUT_MS: 5_000,
        KOBO_MAX_RETRIES: 0,
        KOBO_CACHE_TTL_SECONDS: 0,
        KOBO_CONFIRMATION_TTL_MS: 300_000,
        KOBO_SESSION_TTL_MS: 1_800_000,
    };
}
describe("API contracts", () => {
    it("filtra proyectos por búsqueda", async () => {
        const client = new KoboApiClient(createConfig());
        const mock = new MockAdapter(client.axios);
        mock.onGet("/api/v2/assets/?asset_type=survey").reply(200, {
            results: [
                {
                    uid: "p1",
                    name: "Salud Norte",
                    asset_type: "survey",
                    status: "deployed",
                    has_deployment: true,
                    deployment__submission_count: 1,
                    date_created: "",
                    date_modified: "",
                    settings: {},
                },
                {
                    uid: "p2",
                    name: "Educación",
                    asset_type: "survey",
                    status: "deployed",
                    has_deployment: true,
                    deployment__submission_count: 1,
                    date_created: "",
                    date_modified: "",
                    settings: {},
                },
            ],
            next: null,
        });
        const api = new ProjectsApi(client);
        const projects = await api.listProjects({ search: "salud" });
        expect(projects).toHaveLength(1);
        expect(projects[0]?.uid).toBe("p1");
    });
    it("construye filtros de submissions y estado de validación", async () => {
        const client = new KoboApiClient(createConfig());
        const mock = new MockAdapter(client.axios);
        mock.onGet("/api/v2/assets/proj-1/data/").reply(200, { count: 0, results: [] });
        const api = new SubmissionsApi(client);
        await api.listSubmissions("proj-1", {
            filters: { region: "Norte" },
            validationStatus: "approved",
        });
        expect(mock.history.get[0]?.params.validation_status).toBe("approved");
        expect(mock.history.get[0]?.params.query).toContain("region");
    });
    it("envía payloads de permisos con filtros de fila", async () => {
        const client = new KoboApiClient(createConfig());
        const mock = new MockAdapter(client.axios);
        mock.onPost("/api/v2/assets/proj-1/permission-assignments/").reply(200, {
            id: 1,
        });
        const api = new PermissionsApi(client, "https://example.test");
        await api.grantPermission("proj-1", "analista", ["view_submissions"], {
            type: "by_user",
            usernames: ["analista"],
        });
        const body = JSON.parse(mock.history.post[0]?.data ?? "{}");
        expect(body.partial_permissions[0].filters[0]._submitted_by.$in).toEqual(["analista"]);
    });
    it("genera URLs síncronas de exportación", async () => {
        const client = new KoboApiClient(createConfig());
        const mock = new MockAdapter(client.axios);
        mock.onGet("/api/v2/assets/proj-1/export-settings/").reply(200, {
            results: [],
            next: null,
        });
        mock.onPost("/api/v2/assets/proj-1/export-settings/").reply(200, {
            id: "exp-1",
            name: "sync-export",
            export_type: "csv",
        });
        const api = new ExportsApi(client);
        const result = await api.getOrCreateSyncExport("proj-1", "csv", "sync-export");
        expect(result.url).toContain("/api/v2/assets/proj-1/export-settings/exp-1/data.csv");
    });
    it("extrae referencias de media desde un submission", () => {
        const client = new KoboApiClient(createConfig());
        const api = new MediaApi(client);
        const media = api.extractMediaReferences({
            _id: 1,
            foto: "https://example.test/media/demo.jpg",
        });
        expect(media).toHaveLength(1);
        expect(media[0]?.fileName).toBe("demo.jpg");
    });
});
//# sourceMappingURL=apis.test.js.map