import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import * as XLSX from "xlsx";
import { describe, expect, it, vi } from "vitest";

import type { ServerServices } from "../../src/services.js";
import type { KoboSubmission } from "../../src/types.js";
import { createKoboCopyBetweenSubmissionsTool } from "../../src/tools/submissions/kobo_copy_between_submissions.js";
import { applyXmlEdits } from "../../src/utils/submissionXml.js";

const dir = mkdtempSync(join(tmpdir(), "kobo-copy-"));
const ctx = { sessionId: "s" };

describe("applyXmlEdits", () => {
  const xml = `<?xml version='1.0'?><data id="f"><nombre>Ana</nombre><g><edad/><foto>a.jpg</foto></g><meta><instanceID>uuid:old</instanceID></meta></data>`;

  it("reemplaza hojas, rellena autocerradas, escapa y añade deprecatedID", () => {
    const result = applyXmlEdits(xml, { "g/edad": "7 & 8", "g/foto": "b.jpg" }, "uuid:new");
    expect(result.missing).toEqual([]);
    expect(result.xml).toContain("<edad>7 &amp; 8</edad>");
    expect(result.xml).toContain("<foto>b.jpg</foto>");
    expect(result.xml).toContain("<instanceID>uuid:new</instanceID><deprecatedID>uuid:old</deprecatedID>");
    expect(result.xml).toContain("<nombre>Ana</nombre>");
    expect(result.previousInstanceId).toBe("uuid:old");
  });

  it("reporta campos inexistentes o estructurados sin tocar nada", () => {
    const result = applyXmlEdits(xml, { nada: "x", g: "y" });
    expect(result.missing.sort()).toEqual(["g", "nada"]);
    expect(result.xml).toBe(xml);
  });
});

describe("applyXmlEdits · eliminar repeticiones", () => {
  const xml = `<data id="f"><g_ident><num_nuevos>0</num_nuevos></g_ident><g_miembros><r_miembro><k>1</k></r_miembro><r_miembro><k>2</k></r_miembro><r_miembro><k>3<x/></k></r_miembro></g_miembros><meta><instanceID>uuid:old</instanceID></meta></data>`;

  it("quita solo la repetición pedida y conserva el resto", () => {
    const result = applyXmlEdits(xml, { "g_ident/num_nuevos": "1" }, "uuid:new", {
      path: "g_miembros/r_miembro",
      indices: [3],
    });
    expect(result.missing).toEqual([]);
    expect(result.removedRows).toEqual(["<r_miembro><k>3<x/></k></r_miembro>"]);
    expect(result.xml).toContain("<r_miembro><k>1</k></r_miembro><r_miembro><k>2</k></r_miembro></g_miembros>");
    expect(result.xml).toContain("<num_nuevos>1</num_nuevos>");
    expect(result.xml).toContain("<deprecatedID>uuid:old</deprecatedID>");
  });

  it("reporta una posición inexistente sin borrar nada", () => {
    const result = applyXmlEdits(xml, {}, undefined, { path: "g_miembros/r_miembro", indices: [9] });
    expect(result.missing).toEqual(["g_miembros/r_miembro[9]"]);
    expect(result.xml).toBe(xml);
  });
});

function withDefaults(tool: ReturnType<typeof createKoboCopyBetweenSubmissionsTool>) {
  return { handler: (input: unknown, c: typeof ctx) => tool.handler(tool.inputSchema.parse(input), c) };
}

function build(records: KoboSubmission[], schemaFields: Array<Record<string, unknown>>) {
  const state = records.map((record) => ({ ...record }));
  const submissions: Record<string, any> = {
    listAllSubmissions: vi.fn(async () => state.map((record) => ({ ...record }))),
    bulkPatchData: vi.fn(async (_p: string, ids: string[], data: Record<string, unknown>) => {
      for (const record of state) {
        if (ids.includes(String(record._id))) Object.assign(record, data);
      }
      return { succeeded: ids, failed: [] };
    }),
    getSubmissionXml: vi.fn(async () => `<data id="f"><nombre>Ana</nombre><edad/><foto/><meta><instanceID>uuid:t</instanceID></meta></data>`),
    downloadFile: vi.fn(async () => Buffer.from("img")),
    submitEditedInstance: vi.fn(async (_p: string, xml: string, files: Array<{ name: string }>) => {
      const target = state.find((record) => record._id === 2)!;
      Object.assign(target, { edad: "30", foto: "foto1.jpg", _attachments: files.map((f) => ({ download_url: `u/${f.name}`, media_file_basename: f.name })) });
      void xml;
    }),
    // La capa real (respaldo + validación conservada) se prueba en writeLayer.test; aquí solo se reenvía la instancia.
    editViaOpenRosa: vi.fn(async (_p: string, id: string, values: Record<string, string>, options: { files?: Array<{ name: string }> } = {}) => {
      const xml = await submissions.getSubmissionXml();
      const edited = applyXmlEdits(xml, values, "uuid:new");
      await submissions.submitEditedInstance(_p, edited.xml, options.files ?? []);
      return { submission: state.find((record) => String(record._id) === id), instanceId: "uuid:new" };
    }),
    bulkSetValidationStatus: vi.fn(async (_p: string, ids: string[]) => ({ succeeded: ids, failed: [] })),
  };
  const services = {
    config: { KOBO_LOCAL_STATE_DIR: dir },
    apis: { submissions, forms: { getProjectSchema: vi.fn(async () => ({ fields: schemaFields })) } },
    core: {
      contextManager: { setActiveProject: vi.fn(), getContext: vi.fn(() => ({})) },
      responseFormatter: { formatError: (e: unknown) => String((e as Error)?.message ?? e) },
      confirmationGuard: {
        requireConfirmation: vi.fn((_s: string, request: { message: string }) => ({ success: false, requiresConfirmation: { token: "t" }, message: request.message })),
        assertConfirmed: vi.fn(),
      },
      auditStore: { createBatchId: () => "b1", saveBatch: vi.fn(async () => undefined) },
    },
  } as unknown as ServerServices;
  return { services, submissions, state };
}

const fields = [
  { name: "nombre", type: "text", xpath: "nombre" },
  { name: "edad", type: "integer", xpath: "edad" },
  { name: "foto", type: "image", xpath: "foto" },
];

describe("kobo_copy_between_submissions", () => {
  it("rellena solo los vacíos del destino y no sobrescribe conflictos", async () => {
    const { services, submissions, state } = build(
      [
        { _id: 1, nombre: "Ana", edad: "30" } as unknown as KoboSubmission,
        { _id: 2, nombre: "Anita" } as unknown as KoboSubmission,
      ],
      fields,
    );
    const tool = withDefaults(createKoboCopyBetweenSubmissionsTool(services));
    const base = { pairs: [{ source: "1", target: "2" }], projectUid: "p", autoLabel: false, outputPath: join(dir, "r.xlsx") };
    const preview = await tool.handler(base as never, ctx);
    expect(preview.requiresConfirmation).toBeDefined();
    expect(submissions.bulkPatchData).not.toHaveBeenCalled();

    const done = await tool.handler({ ...base, confirmationToken: "t" } as never, ctx);
    expect(done.success).toBe(true);
    expect(state[1]).toMatchObject({ nombre: "Anita", edad: "30" }); // nombre en conflicto: intacto
    expect((done.data as { fieldsCopied: number }).fieldsCopied).toBe(1);
  });

  it("lee instrucciones por fila del Excel y mapea campos con otro nombre; valida el tipo", async () => {
    const { services, state } = build(
      [
        { _id: 1, nombre: "Ana", edad: "abc", foto: "" } as unknown as KoboSubmission,
        { _id: 2, nombre: "", edad: "" } as unknown as KoboSubmission,
      ],
      fields,
    );
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
      { de: 1, para: 2, campo: "nombre;edad", como: "nombre;edad" },
    ]), "H");
    const file = join(dir, "inst.xlsx");
    writeFileSync(file, XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
    const tool = withDefaults(createKoboCopyBetweenSubmissionsTool(services));
    const input = {
      projectUid: "p",
      autoLabel: false,
      outputPath: join(dir, "r2.xlsx"),
      instructions: { filePath: file, sourceColumn: "de", targetColumn: "para", fieldColumn: "campo", targetFieldColumn: "como" },
    };
    await tool.handler(input as never, ctx);
    const done = await tool.handler({ ...input, confirmationToken: "t" } as never, ctx);
    expect(done.success).toBe(true);
    expect(state[1]).toMatchObject({ nombre: "Ana" });
    expect(state[1]!.edad).toBe(""); // 'abc' no es entero: no se escribe
  });

  it("copia fotografías por OpenRosa y verifica el adjunto al releer", async () => {
    const { services, submissions, state } = build(
      [
        {
          _id: 1, nombre: "Ana", edad: "30", foto: "foto1.jpg",
          _attachments: [{ download_url: "https://kc/x/foto1.jpg", media_file_basename: "foto1.jpg", mimetype: "image/jpeg", question_xpath: "foto" }],
        } as unknown as KoboSubmission,
        { _id: 2, nombre: "Ana" } as unknown as KoboSubmission,
      ],
      fields,
    );
    const tool = withDefaults(createKoboCopyBetweenSubmissionsTool(services));
    const input = { projectUid: "p", pairs: [{ source: "1", target: "2" }], autoLabel: false, outputPath: join(dir, "r3.xlsx") };
    await tool.handler(input as never, ctx);
    const done = await tool.handler({ ...input, confirmationToken: "t" } as never, ctx);
    expect(submissions.submitEditedInstance).toHaveBeenCalledTimes(1);
    const [, xml, files] = submissions.submitEditedInstance.mock.calls[0] as unknown as [string, string, Array<{ name: string }>];
    expect(submissions.editViaOpenRosa).toHaveBeenCalledWith("p", "2", expect.any(Object), expect.objectContaining({ files: expect.any(Array) }));
    expect(files.map((f) => f.name)).toEqual(["foto1.jpg"]);
    expect(xml).toContain("<foto>foto1.jpg</foto>");
    expect(xml).toContain("<edad>30</edad>");
    expect(xml).toContain("<deprecatedID>uuid:t</deprecatedID>");
    expect(done.success).toBe(true);
    expect((done.data as { files: number }).files).toBe(1);
    expect(state[1]).toBeDefined();
  });

  it("autoPair detecta envíos repetidos y completa el más completo con los demás", async () => {
    const make = (id: number, extra: Record<string, unknown>) =>
      ({ _id: id, _submission_time: `2026-01-0${id}T10:00:00`, ...extra }) as unknown as KoboSubmission;
    const people = Array.from({ length: 12 }, (_v, i) => make(10 + i, { folio: String(5_000_100 + i * 31), nombre: `P${i}`, edad: "20" }));
    const { services, state } = build(
      [
        ...people,
        make(1, { folio: String(5_000_000), nombre: "P0", edad: "20" }),
        make(2, { folio: String(5_000_000), nombre: "", edad: "", extra: "dato" }),
      ],
      [...fields, { name: "folio", type: "text", xpath: "folio" }, { name: "extra", type: "text", xpath: "extra" }],
    );
    const tool = withDefaults(createKoboCopyBetweenSubmissionsTool(services));
    const input = { projectUid: "p", autoPair: { keep: "most_complete" as const }, autoLabel: false, outputPath: join(dir, "r4.xlsx") };
    const preview = await tool.handler(input as never, ctx);
    expect(String(preview.message)).toContain("folio");
    const applied = await tool.handler({ ...input, confirmationToken: "t" } as never, ctx);
    expect(applied.success).toBe(true);
    const target = state.find((record) => record._id === 1)!;
    expect(target).toMatchObject({ extra: "dato" });
  });
});
