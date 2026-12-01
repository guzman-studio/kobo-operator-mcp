import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it, vi } from "vitest";

import { SubmissionsApi } from "../../src/api/submissions.api.js";

const XML =
  "<data><g><campo>a</campo></g><meta><instanceID>uuid:viejo</instanceID></meta></data>";

function build(route: "auto" | "patch" | "openrosa" = "auto", patchFails = true) {
  const backupDir = mkdtempSync(join(tmpdir(), "kobo-bk-"));
  const calls: string[] = [];
  const serverError = { status: 502, code: "SERVER_ERROR", userMessage: "Kobo 502", message: "bad gateway" };
  const client = {
    patch: vi.fn(async (path: string) => {
      calls.push(`PATCH ${path}`);
      if (path.includes("validation_status")) {
        return {};
      }
      if (patchFails) {
        throw serverError;
      }
      return { _id: 7, "g/campo": "nuevo" };
    }),
    get: vi.fn(async () => ({ _id: 7, "g/campo": "nuevo", _validation_status: { uid: "validation_status_approved" } })),
    getBinary: vi.fn(async () => Buffer.from(XML)),
    resolveUrl: (p: string) => `https://kf.ejemplo.org${p}`,
    invalidateProjectCache: vi.fn(),
    getToken: () => "token",
    getRequestTimeoutMs: () => 1000,
    getWriteRoute: () => route,
    getBackupDir: () => backupDir,
  };
  const projects = {
    getProject: vi.fn(async () => ({ owner__username: "dueno", deployment__data_download_links: {} })),
  };
  const submitted: string[] = [];
  const fetchImpl = vi.fn(async (_url: unknown, init?: { body?: FormData }) => {
    const file = init?.body?.get("xml_submission_file");
    submitted.push(typeof file === "object" && file ? await (file as Blob).text() : "");
    return new Response("", { status: 201 });
  });
  const api = new SubmissionsApi(client as never, projects as never, fetchImpl as never);
  return { api, client, calls, submitted, backupDir };
}

describe("capa de escritura unificada", () => {
  it("si el PATCH da error de servidor, reenvía por OpenRosa, respalda el XML y restaura la validación", async () => {
    const { api, calls, submitted, backupDir } = build();
    const result = await api.editSubmission("uid", "7", { "g/campo": "nuevo" });
    expect(result._id).toBe(7);
    expect(submitted).toHaveLength(1);
    expect(submitted[0]).toContain("<campo>nuevo</campo>");
    expect(submitted[0]).toContain("<deprecatedID>uuid:viejo</deprecatedID>");
    expect(calls.some((c) => c.includes("validation_status"))).toBe(true);
    expect(readdirSync(backupDir).filter((f) => f.startsWith("respaldo-antes-editar-7-"))).toHaveLength(1);
  });

  it("recuerda que el PATCH está averiado y no lo reintenta en el siguiente envío", async () => {
    const { api, calls } = build();
    await api.editSubmission("uid", "7", { "g/campo": "a" });
    await api.editSubmission("uid", "8", { "g/campo": "b" });
    expect(calls.filter((c) => c.includes("/data/8/") && !c.includes("validation_status"))).toHaveLength(0);
  });

  it("con ruta 'patch' propaga el error sin usar OpenRosa", async () => {
    const { api, submitted } = build("patch");
    await expect(api.editSubmission("uid", "7", { "g/campo": "x" })).rejects.toMatchObject({ status: 502 });
    expect(submitted).toHaveLength(0);
  });

  it("con ruta 'openrosa' no intenta el PATCH de datos", async () => {
    const { api, calls, submitted } = build("openrosa");
    await api.editSubmission("uid", "7", { "g/campo": "x" });
    expect(calls.filter((c) => /\/data\/7\/$/u.test(c))).toHaveLength(0);
    expect(submitted).toHaveLength(1);
  });

  it("la edición masiva cae a OpenRosa por cada envío cuando el PATCH masivo falla", async () => {
    const { api, submitted } = build();
    const result = await api.bulkPatchData("uid", ["7", "8"], { "g/campo": "z" });
    expect(result.succeeded.sort()).toEqual(["7", "8"]);
    expect(submitted).toHaveLength(2);
  });
});
