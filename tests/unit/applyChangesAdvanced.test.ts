import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it, vi } from "vitest";

import { createKoboApplyChangesTool } from "../../src/tools/submissions/kobo_apply_changes.js";
import { createMockServices } from "../fixtures/mockServices.js";

// Mini Kobo en memoria: cada envío tiene una lista de repeticiones `g/m` con clave `k` y foto opcional.
interface Row {
  k: string;
  foto?: string;
}
interface Result {
  success: boolean;
  message: string;
  data: { aplicados: number; sinProcesar: number; fallidos: Array<{ submissionId: string; error?: string }> };
}
function build(rowsById: Record<string, Row[]>, options: { submitRemovesRows?: boolean } = {}) {
  const services = createMockServices();
  const dir = mkdtempSync(join(tmpdir(), "kobo-adv-"));
  const state = structuredClone(rowsById);
  const submitted: Array<{ id: string; xml: string; files: Array<{ name: string }> }> = [];
  const xmlOf = (id: string) =>
    `<data><g>${(state[id] ?? [])
      .map((r) => `<m><k>${r.k}</k>${r.foto ? `<foto>${r.foto}</foto>` : ""}</m>`)
      .join("")}</g><meta><instanceID>uuid:i${id}</instanceID></meta></data>`;
  Object.assign(services.apis.submissions, {
    getBackupDir: () => dir,
    getSubmission: vi.fn(async (_p: string, id: string) => ({
      _id: Number(id),
      "g/m": (state[id] ?? []).map((r) => ({ "g/m/k": r.k, ...(r.foto ? { "g/m/foto": r.foto } : {}) })),
      _attachments: id === "2" ? [{ question_xpath: "g/m[1]/foto", media_file_basename: "a.jpg", download_url: "http://x/a.jpg", mimetype: "image/jpeg" }] : (state[id] ?? [])
        .map((r, index) => (r.foto ? { question_xpath: `g/m[${index + 1}]/foto`, media_file_basename: r.foto } : undefined))
        .filter(Boolean),
      _validation_status: { uid: "validation_status_approved" },
    })),
    getSubmissionXml: vi.fn(async (_p: string, id: string) => xmlOf(id)),
    downloadFile: vi.fn(async () => Buffer.from("img")),
    submitEditedInstance: vi.fn(async (_p: string, xml: string, files: Array<{ name: string }>) => {
      const id = /uuid:i(\d+)<\/deprecatedID>/u.exec(xml)?.[1] ?? "";
      submitted.push({ id, xml, files });
      if (options.submitRemovesRows === false) {
        return; // simula un Kobo que ignora el reenvío
      }
      state[id] = [...xml.matchAll(/<m><k>([^<]*)<\/k>(?:<foto>([^<]*)<\/foto>)?<\/m>/gu)].map((m) => ({ k: m[1]!, foto: m[2] }));
    }),
    setValidationStatus: vi.fn(async () => ({})),
  });
  const tool = createKoboApplyChangesTool(services);
  let session = 0;
  async function run(input: Record<string, unknown>) {
    const parsed = tool.inputSchema.parse({ projectUid: "proj-1", ...input });
    const context = { sessionId: `adv-${(session += 1)}` } as never;
    const preview = (await tool.handler(parsed, context)) as { requiresConfirmation?: { token: string }; message: string };
    if (!preview.requiresConfirmation) {
      return preview as never as Result;
    }
    return (await tool.handler({ ...parsed, confirmationToken: preview.requiresConfirmation.token }, context)) as Result;
  }
  return { run, state, submitted, services };
}

describe("kobo_apply_changes: retiro de filas", () => {
  it("retira la fila por posición verificando su contenido y comprueba el recuento final", async () => {
    const { run, state } = build({ "1": [{ k: "A" }, { k: "B" }, { k: "C" }] });
    const result = await run({
      changes: [{ submissionId: "1", removeRepeatRows: { path: "g/m", indices: [2], expectContainsEach: ["<k>B</k>"] } }],
    });
    expect(result.success).toBe(true);
    expect(state["1"]!.map((r) => r.k)).toEqual(["A", "C"]);
  });

  it("si la fila no contiene lo esperado, no borra nada", async () => {
    const { run, state, submitted } = build({ "1": [{ k: "A" }, { k: "B" }] });
    const result = await run({
      changes: [{ submissionId: "1", removeRepeatRows: { path: "g/m", indices: [1], expectContainsEach: ["<k>Z</k>"] } }],
    });
    expect(result.success).toBe(false);
    expect(result.data.fallidos[0]!.error).toContain("no se borró nada");
    expect(submitted).toHaveLength(0);
    expect(state["1"]).toHaveLength(2);
  });

  it("detecta si Kobo no aplicó el retiro (el recuento no bajó)", async () => {
    const { run } = build({ "1": [{ k: "A" }, { k: "B" }] }, { submitRemovesRows: false });
    const result = await run({
      changes: [{ submissionId: "1", removeRepeatRows: { path: "g/m", indices: [1], expectContainsEach: ["<k>A</k>"] } }],
    });
    expect(result.success).toBe(false);
    expect(result.data.fallidos[0]!.error).toContain("se esperaban 1");
  });
});

describe("kobo_apply_changes: añadir filas", () => {
  it("añade filas nuevas al grupo, verifica el recuento y no duplica si se repite", async () => {
    const { run, state } = build({ "1": [{ k: "A" }] });
    const change = { submissionId: "1", addRepeatRows: { path: "g/m", rows: [{ k: "B" }, { k: "C" }], uniqueBy: ["k"] } };
    const first = await run({ changes: [change] });
    expect(first.success).toBe(true);
    expect(state["1"]!.map((r) => r.k)).toEqual(["A", "B", "C"]);
    const again = await run({ changes: [change] });
    expect(again.success).toBe(true);
    expect(state["1"]!.map((r) => r.k)).toEqual(["A", "B", "C"]);
  });

  it("puede añadir y quitar filas en el mismo envío", async () => {
    const { run, state } = build({ "1": [{ k: "A" }, { k: "B" }] });
    const result = await run({
      changes: [
        {
          submissionId: "1",
          removeRepeatRows: { path: "g/m", indices: [1], expectContainsEach: ["<k>A</k>"] },
          addRepeatRows: { path: "g/m", rows: [{ k: "Z" }] },
        },
      ],
    });
    expect(result.success).toBe(true);
    expect(state["1"]!.map((r) => r.k)).toEqual(["B", "Z"]);
  });
});

describe("kobo_apply_changes: adjuntos por clave", () => {
  it("copia la foto de otro envío a la fila elegida por clave y la verifica", async () => {
    const { run, state, submitted } = build({ "1": [{ k: "A" }, { k: "B" }], "2": [{ k: "A", foto: "a.jpg" }] });
    const result = await run({
      changes: [
        {
          submissionId: "1",
          attachFiles: [{ field: "g/m[@k=B]/foto", fromSubmissionId: "2", fromField: "g/m[1]/foto" }],
        },
      ],
    });
    expect(result.success).toBe(true);
    expect(submitted[0]!.files.map((f) => f.name)).toEqual(["a.jpg"]);
    expect(state["1"]).toEqual([{ k: "A", foto: undefined }, { k: "B", foto: "a.jpg" }]);
  });

  it("si el envío origen no tiene el adjunto, falla con un mensaje claro y no escribe", async () => {
    const { run, submitted } = build({ "1": [{ k: "A" }], "3": [{ k: "A" }] });
    const result = await run({
      changes: [{ submissionId: "1", attachFiles: [{ field: "g/m[@k=A]/foto", fromSubmissionId: "3", fromField: "g/m[1]/foto" }] }],
    });
    expect(result.success).toBe(false);
    expect(result.data.fallidos[0]!.error).toContain("no tiene adjunto");
    expect(submitted).toHaveLength(0);
  });
});

describe("kobo_apply_changes: control del lote", () => {
  const conflict = { submissionId: "1", changes: { "g/m[@k=A]/foto": "x.jpg" }, expect: { "g/m[@k=A]/foto": "otra.jpg" } };
  const ok = { submissionId: "5", changes: { "g/m[@k=A]/foto": "y.jpg" } };

  it("stopOnError (por defecto) se detiene en el primer fallo y cuenta lo no procesado", async () => {
    const { run, submitted } = build({ "1": [{ k: "A" }], "5": [{ k: "A" }] });
    const result = await run({ changes: [conflict, ok] });
    expect(result.data.aplicados).toBe(0);
    expect(result.data.sinProcesar).toBe(1);
    expect(submitted).toHaveLength(0);
  });

  it("con stopOnError=false sigue con los demás", async () => {
    const { run, state } = build({ "1": [{ k: "A" }], "5": [{ k: "A" }] });
    const result = await run({ changes: [conflict, ok], stopOnError: false });
    expect(result.data.aplicados).toBe(1);
    expect(state["5"]![0]!.foto).toBe("y.jpg");
  });

  it("`only` limita a los envíos indicados", async () => {
    const { run, submitted } = build({ "1": [{ k: "A" }], "5": [{ k: "A" }] });
    await run({ changes: [{ ...ok, submissionId: "1" }, ok], only: ["5"] });
    expect(submitted.map((s) => s.id)).toEqual(["5"]);
  });

  it("la confirmación no sirve si cambia la lista de cambios", async () => {
    const { run, services } = build({ "1": [{ k: "A" }], "5": [{ k: "A" }] });
    const tool = createKoboApplyChangesTool(services);
    const context = { sessionId: "digest" } as never;
    const first = tool.inputSchema.parse({ projectUid: "proj-1", changes: [ok] });
    const preview = (await tool.handler(first, context)) as { requiresConfirmation: { token: string } };
    const other = tool.inputSchema.parse({
      projectUid: "proj-1",
      changes: [{ ...ok, changes: { "g/m[@k=A]/foto": "otro.jpg" } }],
      confirmationToken: preview.requiresConfirmation.token,
    });
    const result = (await tool.handler(other, context)) as { success: boolean };
    expect(result.success).toBe(false);
  });
});
