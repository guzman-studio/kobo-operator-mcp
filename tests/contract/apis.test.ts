import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import MockAdapter from "axios-mock-adapter";
import { vi } from "vitest";
import { join } from "node:path";

import type { KoboRuntimeConfig } from "../../src/config.js";
import { KoboApiClient } from "../../src/api/client.js";
import { ExportsApi } from "../../src/api/exports.api.js";
import { FormsApi } from "../../src/api/forms.api.js";
import { MediaApi } from "../../src/api/media.api.js";
import { PermissionsApi } from "../../src/api/permissions.api.js";
import { ProjectsApi } from "../../src/api/projects.api.js";
import { SubmissionsApi } from "../../src/api/submissions.api.js";

function createConfig(): KoboRuntimeConfig {
  return {
    KOBO_API_URL: "https://example.test",
    KOBO_TOKEN: "token",
    KOBO_DEFAULT_PROJECT_UID: "",
    KOBO_ENABLE_LEGACY_TOOLS: false,
    KOBO_ENABLE_DELETE_TOOLS: false,
    KOBO_CONFIRM_ONCE: false,
    KOBO_WRITE_ROUTE: "auto" as const,
    KOBO_BACKUP_DIR: "respaldos-kobo-test",
    KOBO_REQUEST_TIMEOUT_MS: 5_000,
    KOBO_MAX_RETRIES: 0,
    KOBO_CACHE_TTL_SECONDS: 0,
    KOBO_CONFIRMATION_TTL_MS: 300_000,
    KOBO_SESSION_TTL_MS: 1_800_000,
    KOBO_LOCAL_STATE_DIR: mkdtempSync(join(tmpdir(), "kobo-state-contract-")),
  };
}

describe("API contracts", () => {
  it("filtra proyectos por búsqueda", async () => {
    const client = new KoboApiClient(createConfig());
    const mock = new MockAdapter((client as any).axios);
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
    const mock = new MockAdapter((client as any).axios);
    mock.onGet("/api/v2/assets/proj-1/data/").reply(200, { count: 0, results: [] });

    const api = new SubmissionsApi(client);
    await api.listSubmissions("proj-1", {
      filters: { region: "Norte" },
      validationStatus: "approved",
    });

    expect(JSON.parse(mock.history.get[0]?.params.query)["_validation_status.uid"]).toBe(
      "validation_status_approved",
    );
    expect(mock.history.get[0]?.params.query).toContain("region");
  });

  it("crea registros por OpenRosa cuando la API v2 no acepta POST /data", async () => {
    const client = new KoboApiClient(createConfig());
    const mock = new MockAdapter((client as any).axios);
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue({
      ok: true,
      status: 201,
      text: async () => "<message>Successful submission.</message>",
    } as Response);

    mock.onPost("/api/v2/assets/proj-1/data/").reply(405, {
      detail: "Method not allowed",
    });
    mock.onGet("/api/v2/assets/proj-1/").reply(200, {
      uid: "proj-1",
      name: "Registro",
      asset_type: "survey",
      status: "deployed",
      owner__username: "analista",
      has_deployment: true,
      deployment__active: true,
      deployment__submission_count: 0,
      deployment__uuid: "deploy-1",
      version_id: "version-1",
      deployment__data_download_links: {
        csv_legacy: "https://kc.example.test/analista/exports/proj-1/csv/",
      },
      date_created: "",
      date_modified: "",
      settings: {},
      content: {
        survey: [
          { type: "text", name: "nombre", label: "Nombre", required: true, $xpath: "nombre" },
        ],
        settings: {
          id_string: "registro",
          version: "20260418120000",
        },
      },
    });
    mock.onGet("/api/v2/assets/proj-1/data/").reply((config) => {
      if (String(config.params?.query ?? "").includes("_uuid")) {
        return [
          200,
          {
            count: 1,
            results: [
              {
                _id: 10,
                _uuid: "uuid-created",
                nombre: "Eladio",
              },
            ],
          },
        ];
      }

      return [200, { count: 0, results: [] }];
    });

    const api = new SubmissionsApi(client, new ProjectsApi(client), fetchMock);
    const result = await api.createSubmission("proj-1", {
      nombre: "Eladio",
    });

    expect((result as any)._id).toBe(10);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://kc.example.test/submission",
      expect.objectContaining({
        method: "POST",
      }),
    );
  });

  it("hace upsert actualizando cuando encuentra una coincidencia única", async () => {
    const client = new KoboApiClient(createConfig());
    const mock = new MockAdapter((client as any).axios);
    mock.onGet("/api/v2/assets/proj-1/data/").reply(200, {
      count: 1,
      results: [
        {
          _id: 22,
          nombre: "Eladio",
          region: "Norte",
        },
      ],
    });
    mock.onPatch("/api/v2/assets/proj-1/data/22/").reply(200, {
      _id: 22,
      nombre: "Eladio",
      region: "Sur",
    });

    const api = new SubmissionsApi(client);
    const result = await api.upsertSubmission(
      "proj-1",
      { nombre: "Eladio", region: "Sur" },
      ["nombre"],
    );

    expect(result.mode).toBe("updated");
    expect((result.submission as any).region).toBe("Sur");
    expect(mock.history.patch[0]?.url).toContain("/api/v2/assets/proj-1/data/22/");
  });

  it("envía payloads de permisos con filtros de fila", async () => {
    const client = new KoboApiClient(createConfig());
    const mock = new MockAdapter((client as any).axios);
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

  it("resume permisos efectivos y acceso anónimo", async () => {
    const client = new KoboApiClient(createConfig());
    const mock = new MockAdapter((client as any).axios);
    mock.onGet("/api/v2/assets/proj-1/").reply(200, {
      uid: "proj-1",
      name: "Proyecto",
      asset_type: "survey",
      status: "deployed",
      has_deployment: true,
      deployment__submission_count: 0,
      date_created: "",
      date_modified: "",
      settings: {},
      permissions: [
        {
          permission: "https://example.test/api/v2/permissions/manage_asset/",
          label: "Manage project",
        },
      ],
    });
    mock.onGet("/api/v2/assets/proj-1/permission-assignments/").reply(200, {
      results: [
        {
          id: 1,
          username: "AnonymousUser",
          permission: "https://example.test/api/v2/permissions/view_asset/",
        },
      ],
      next: null,
    });

    const api = new PermissionsApi(client, "https://example.test");
    const summary = await api.getEffectivePermissions("proj-1");
    expect(summary.currentUser.codes).toContain("manage_asset");
    expect(summary.anonymousAccess.publicForm).toBe(true);
  });

  it("genera URLs síncronas de exportación", async () => {
    const client = new KoboApiClient(createConfig());
    const mock = new MockAdapter((client as any).axios);
    mock.onGet("/api/v2/assets/proj-1/export-settings/").reply(200, {
      results: [],
      next: null,
    });
    mock.onPost("/api/v2/assets/proj-1/export-settings/").reply(200, {
      uid: "exp-1",
      name: "sync-export",
      data_url_csv: "https://example.test/api/v2/assets/proj-1/export-settings/exp-1/data.csv",
      export_settings: {
        type: "csv",
      },
    });

    const api = new ExportsApi(client);
    const result = await api.getOrCreateSyncExport("proj-1", "csv", "sync-export");
    expect(result.url).toContain("/api/v2/assets/proj-1/export-settings/exp-1/data.csv");
  });

  it("elimina exportaciones con fallback a export-settings", async () => {
    const client = new KoboApiClient(createConfig());
    const mock = new MockAdapter((client as any).axios);
    mock.onDelete("/api/v2/assets/proj-1/exports/exp-1/").reply(404, {});
    mock.onDelete("/api/v2/assets/proj-1/export-settings/exp-1/").reply(204);

    const api = new ExportsApi(client);
    await api.deleteExport("proj-1", "exp-1");

    expect(mock.history.delete).toHaveLength(2);
    expect(mock.history.delete[1]?.url).toContain("/export-settings/exp-1/");
  });

  it("crea exportaciones asíncronas en el endpoint correcto", async () => {
    const client = new KoboApiClient(createConfig());
    const mock = new MockAdapter((client as any).axios);
    mock.onPost("/api/v2/assets/proj-1/exports/").reply(201, {
      uid: "job-1",
      status: "created",
      data: {
        type: "csv",
      },
    });

    const api = new ExportsApi(client);
    const result = await api.createExport("proj-1", {
      format: "csv",
      includeMedia: false,
      validationStatus: "all",
    });

    const body = JSON.parse(mock.history.post[0]?.data ?? "{}");
    expect(result.uid).toBe("job-1");
    expect(body.type).toBe("csv");
    expect(body.include_media_url).toBe(false);
  });

  it("incluye filtros compuestos en el body de exportación", async () => {
    const client = new KoboApiClient(createConfig());
    const mock = new MockAdapter((client as any).axios);
    mock.onPost("/api/v2/assets/proj-1/exports/").reply(201, {
      uid: "job-2",
      status: "created",
      data: {
        type: "csv",
      },
    });

    const api = new ExportsApi(client);
    await api.createExport("proj-1", {
      format: "csv",
      query: "maria",
      filters: {
        region: "Norte",
      },
      dateRange: {
        gte: "2026-04-01",
        lte: "2026-04-30",
      },
      validationStatus: "pending",
      fields: ["nombre", "region"],
    });

    const body = JSON.parse(mock.history.post[0]?.data ?? "{}");
    expect(body.query.$text).toBe("maria");
    expect(body.query.region).toBe("Norte");
    expect(body.query._submission_time.$gte).toBe("2026-04-01");
    expect(body.query["_validation_status.uid"]).toBe("validation_status_on_hold");
    expect(body.fields).toEqual(["nombre", "region"]);
  });

  it("fusiona duplicados y elimina registros secundarios", async () => {
    const client = new KoboApiClient(createConfig());
    const mock = new MockAdapter((client as any).axios);
    mock.onGet("/api/v2/assets/proj-1/data/10/").reply(200, {
      _id: 10,
      nombre: "Eladio",
      telefono: "",
      region: "Norte",
    });
    mock.onGet("/api/v2/assets/proj-1/data/11/").reply(200, {
      _id: 11,
      nombre: "Eladio",
      telefono: "7000-0001",
      region: "Norte",
    });
    mock.onPatch("/api/v2/assets/proj-1/data/10/").reply(200, {
      _id: 10,
      nombre: "Eladio",
      telefono: "7000-0001",
      region: "Norte",
    });
    mock.onDelete("/api/v2/assets/proj-1/data/11/").reply(204);

    const api = new SubmissionsApi(client);
    const result = await api.mergeDuplicateSubmissions(
      "proj-1",
      "10",
      ["11"],
      "fill_blanks_only",
    );

    expect(result.primaryAfter.telefono).toBe("7000-0001");
    expect(result.deletedSubmissions).toHaveLength(1);
    expect(mock.history.delete[0]?.url).toContain("/api/v2/assets/proj-1/data/11/");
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

  it("arma schema enriquecido del formulario", async () => {
    const client = new KoboApiClient(createConfig());
    const mock = new MockAdapter((client as any).axios);
    mock.onGet("/api/v2/assets/proj-1/").reply(200, {
      uid: "proj-1",
      name: "Registro",
      asset_type: "survey",
      status: "deployed",
      has_deployment: true,
      deployment__active: true,
      deployment__submission_count: 0,
      date_created: "",
      date_modified: "",
      settings: {},
      content: {
        survey: [
          { type: "text", name: "nombre", label: { Spanish: "Nombre", English: "Name" }, required: "true" },
        ],
        choices: [],
        settings: {
          form_title: "Registro",
          form_id: "registro",
          default_language: "Spanish",
          version: "1",
        },
      },
    });

    const api = new FormsApi(client, new ProjectsApi(client));
    const schema = await api.getProjectSchema("proj-1");
    expect(schema.fields[0]?.labelByLanguage?.English).toBe("Name");
    expect(schema.fields[0]?.isRequired).toBe(true);
  });
});
