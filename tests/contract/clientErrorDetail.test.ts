import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import MockAdapter from "axios-mock-adapter";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { KoboApiClient } from "../../src/api/client.js";
import type { KoboRuntimeConfig } from "../../src/config.js";
import { ensureBulkWithinLimit, getMaxBulkRecords } from "../../src/utils/safetyChecks.js";

function config(extra: Partial<KoboRuntimeConfig> = {}): KoboRuntimeConfig {
  return {
    KOBO_API_URL: "https://example.test",
    KOBO_TOKEN: "token",
    KOBO_DEFAULT_PROJECT_UID: "",
    KOBO_ENABLE_LEGACY_TOOLS: false,
    KOBO_ENABLE_DELETE_TOOLS: false,
    KOBO_CONFIRM_ONCE: false,
    KOBO_WRITE_ROUTE: "auto",
    KOBO_BACKUP_DIR: "respaldos-test",
    KOBO_REQUEST_TIMEOUT_MS: 5_000,
    KOBO_MAX_RETRIES: 0,
    KOBO_CACHE_TTL_SECONDS: 0,
    KOBO_CONFIRMATION_TTL_MS: 300_000,
    KOBO_SESSION_TTL_MS: 1_800_000,
    KOBO_LOCAL_STATE_DIR: mkdtempSync(join(tmpdir(), "kobo-state-detail-")),
    ...extra,
  };
}

describe("errores con causa", () => {
  it("un 502 incluye estado, método, ruta y un trozo del cuerpo", async () => {
    const client = new KoboApiClient(config());
    const mock = new MockAdapter((client as never as { axios: never }).axios);
    mock.onPatch("/api/v2/assets/abc/data/7/").reply(502, "<html><body>Bad  Gateway\n upstream caído</body></html>");
    await expect(client.patch("/api/v2/assets/abc/data/7/", { a: 1 })).rejects.toMatchObject({
      code: "SERVER_ERROR",
      status: 502,
      userMessage: expect.stringMatching(/HTTP 502 PATCH \/api\/v2\/assets\/abc\/data\/7\/ · Bad Gateway upstream caído/u),
    });
  });

  it("un cuerpo JSON se resume y se recorta a 200 caracteres", async () => {
    const client = new KoboApiClient(config());
    const mock = new MockAdapter((client as never as { axios: never }).axios);
    mock.onGet("/api/v2/x/").reply(500, { detail: "x".repeat(500) });
    const error = (await client.get("/api/v2/x/").catch((e: unknown) => e)) as { userMessage: string };
    expect(error.userMessage).toContain("HTTP 500 GET /api/v2/x/");
    expect(error.userMessage.length).toBeLessThan(400);
  });

  it("sin respuesta de red lo dice", async () => {
    const client = new KoboApiClient(config());
    const mock = new MockAdapter((client as never as { axios: never }).axios);
    mock.onGet("/api/v2/y/").networkError();
    const error = (await client.get("/api/v2/y/").catch((e: unknown) => e)) as { userMessage: string };
    expect(error.userMessage).toContain("sin respuesta");
  });

  it("expone la ruta de escritura y la carpeta de respaldos configuradas (con valores por defecto)", () => {
    expect(new KoboApiClient(config({ KOBO_WRITE_ROUTE: "openrosa" })).getWriteRoute()).toBe("openrosa");
    expect(new KoboApiClient(config({ KOBO_BACKUP_DIR: "mis-respaldos" })).getBackupDir()).toBe("mis-respaldos");
    const sinClaves = config() as Partial<KoboRuntimeConfig>;
    delete sinClaves.KOBO_WRITE_ROUTE;
    delete sinClaves.KOBO_BACKUP_DIR;
    const client = new KoboApiClient(sinClaves as KoboRuntimeConfig);
    expect(client.getWriteRoute()).toBe("auto");
    expect(client.getBackupDir()).toMatch(/respaldos-kobo$/u);
  });
});

describe("tope de operaciones masivas", () => {
  it("es 500 por defecto y se cambia con KOBO_MAX_BULK_RECORDS", () => {
    delete process.env.KOBO_MAX_BULK_RECORDS;
    expect(getMaxBulkRecords()).toBe(500);
    expect(() => ensureBulkWithinLimit(501)).toThrow(/KOBO_MAX_BULK_RECORDS/u);
    process.env.KOBO_MAX_BULK_RECORDS = "2000";
    try {
      expect(getMaxBulkRecords()).toBe(2000);
      expect(() => ensureBulkWithinLimit(1500)).not.toThrow();
      expect(() => ensureBulkWithinLimit(2001)).toThrow(/2000/u);
      process.env.KOBO_MAX_BULK_RECORDS = "abc";
      expect(getMaxBulkRecords()).toBe(500);
    } finally {
      delete process.env.KOBO_MAX_BULK_RECORDS;
    }
  });
});
