import { existsSync, mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it, vi } from "vitest";

import { createKoboDeleteSubmissionsByIdsTool } from "../../src/tools/submissions/kobo_delete_submissions_by_ids.js";
import { createMockServices } from "../fixtures/mockServices.js";

function build(statusById: Record<string, string>, options: { deleteWorks?: boolean } = {}) {
  const services = createMockServices();
  const dir = mkdtempSync(join(tmpdir(), "kobo-del-"));
  const alive = new Set(Object.keys(statusById));
  const order: string[] = [];
  Object.assign(services.apis.submissions, {
    getBackupDir: () => dir,
    getSubmission: vi.fn(async (_p: string, id: string) => {
      if (!alive.has(id)) {
        throw new Error("404");
      }
      return {
        _id: Number(id),
        _validation_status: { uid: statusById[id] },
        _attachments: [{ download_url: "http://x/f.jpg", media_file_basename: "f.jpg" }],
      };
    }),
    getSubmissionXml: vi.fn(async (_p: string, id: string) => `<data id="${id}"/>`),
    downloadFile: vi.fn(async () => {
      order.push("download");
      return Buffer.from("img");
    }),
    bulkDeleteByIds: vi.fn(async (_p: string, ids: string[]) => {
      order.push("delete");
      if (options.deleteWorks !== false) {
        ids.forEach((id) => alive.delete(id));
      }
      return { succeeded: ids, failed: [] };
    }),
  });
  const tool = createKoboDeleteSubmissionsByIdsTool(services);
  const context = { sessionId: "del" } as never;
  const parse = (input: Record<string, unknown>) => tool.inputSchema.parse({ projectUid: "p", ...input });
  return { tool, context, parse, dir, order, services };
}

const NOT_APPROVED = "validation_status_not_approved";

describe("kobo_delete_submissions_by_ids", () => {
  it("no borra nada si alguno no está en el estado exigido", async () => {
    const { tool, context, parse, services } = build({ "1": NOT_APPROVED, "2": "validation_status_approved" });
    const result = (await tool.handler(parse({ submissionIds: [1, 2] }), context)) as { success: boolean; message: string };
    expect(result.success).toBe(false);
    expect(result.message).toContain("No se eliminó nada");
    expect(services.apis.submissions.bulkDeleteByIds).not.toHaveBeenCalled();
  });

  it("no borra nada si alguno no existe", async () => {
    const { tool, context, parse, services } = build({ "1": NOT_APPROVED });
    const result = (await tool.handler(parse({ submissionIds: [1, 9] }), context)) as { success: boolean; message: string };
    expect(result.success).toBe(false);
    expect(result.message).toContain("No existen: 9");
    expect(services.apis.submissions.bulkDeleteByIds).not.toHaveBeenCalled();
  });

  it("pide confirmación y no borra sin ella", async () => {
    const { tool, context, parse, services } = build({ "1": NOT_APPROVED });
    const preview = (await tool.handler(parse({ submissionIds: [1] }), context)) as { requiresConfirmation?: { token: string } };
    expect(preview.requiresConfirmation?.token).toBeTruthy();
    expect(services.apis.submissions.bulkDeleteByIds).not.toHaveBeenCalled();
  });

  it("respalda (JSON, XML y adjuntos) ANTES de borrar y verifica que ya no existen", async () => {
    const { tool, context, parse, dir, order } = build({ "1": NOT_APPROVED, "2": NOT_APPROVED });
    const preview = (await tool.handler(parse({ submissionIds: [1, 2] }), context)) as { requiresConfirmation: { token: string } };
    const result = (await tool.handler(
      parse({ submissionIds: [1, 2], confirmationToken: preview.requiresConfirmation.token }),
      context,
    )) as { success: boolean; data: { eliminados: number; siguenExistiendo: string[]; respaldoCarpeta: string; archivosRespaldados: number } };
    expect(result.success).toBe(true);
    expect(result.data.eliminados).toBe(2);
    expect(result.data.siguenExistiendo).toEqual([]);
    expect(result.data.archivosRespaldados).toBe(2);
    expect(order).toEqual(["download", "download", "delete"]);
    const root = result.data.respaldoCarpeta;
    expect(root.startsWith(dir)).toBe(true);
    expect(existsSync(join(root, "respaldo.json"))).toBe(true);
    expect(readdirSync(join(root, "xml")).sort()).toEqual(["1.xml", "2.xml"]);
    expect(existsSync(join(root, "adjuntos", "1", "f.jpg"))).toBe(true);
  });

  it("si Kobo dice borrado pero el envío sigue, lo informa como fallo", async () => {
    const { tool, context, parse } = build({ "1": NOT_APPROVED }, { deleteWorks: false });
    const preview = (await tool.handler(parse({ submissionIds: [1] }), context)) as { requiresConfirmation: { token: string } };
    const result = (await tool.handler(
      parse({ submissionIds: [1], confirmationToken: preview.requiresConfirmation.token }),
      context,
    )) as { success: boolean; data: { eliminados: number; siguenExistiendo: string[] } };
    expect(result.success).toBe(false);
    expect(result.data.siguenExistiendo).toEqual(["1"]);
    expect(result.data.eliminados).toBe(0);
  });

  it("la confirmación no vale para otra lista de ids", async () => {
    const { tool, context, parse } = build({ "1": NOT_APPROVED, "2": NOT_APPROVED });
    const preview = (await tool.handler(parse({ submissionIds: [1] }), context)) as { requiresConfirmation: { token: string } };
    const result = (await tool.handler(
      parse({ submissionIds: [1, 2], confirmationToken: preview.requiresConfirmation.token }),
      context,
    )) as { success: boolean };
    expect(result.success).toBe(false);
  });
});
