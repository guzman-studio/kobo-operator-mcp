import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it, vi } from "vitest";

import { createKoboFetchAttachmentsTool } from "../../src/tools/extras/kobo_fetch_attachments.js";
import { createMockServices } from "../fixtures/mockServices.js";

function build() {
  const services = createMockServices();
  const downloadFile = vi.fn(async () => Buffer.from("img"));
  Object.assign(services.apis.submissions, {
    getBackupDir: () => mkdtempSync(join(tmpdir(), "kobo-att-")),
    downloadFile,
    getSubmission: vi.fn(async (_p: string, id: string) => {
      if (id === "404") {
        throw new Error("no existe");
      }
      return {
        _id: Number(id),
        "g/rep": [
          { "g/rep/nombre": "Ana Lopez", "g/rep/doc": "0123" },
          { "g/rep/nombre": "Beto Ruiz", "g/rep/doc": "0456" },
        ],
        _attachments: [
          { question_xpath: "g/rep[1]/foto", download_url: "http://x/1", media_file_basename: "a.jpg", mimetype: "image/jpeg" },
          { question_xpath: "g/rep[2]/foto", download_url: "http://x/2", media_file_basename: "b.jpg", mimetype: "image/jpeg" },
          { question_xpath: "g/rep[2]/audio", download_url: "http://x/3", media_file_basename: "c.mp3", mimetype: "audio/mpeg" },
          { question_xpath: "g/rep[2]/foto", download_url: "http://x/4", media_file_basename: "d.jpg", mimetype: "image/jpeg", is_deleted: true },
        ],
      };
    }),
  });
  const tool = createKoboFetchAttachmentsTool(services);
  type Out = { success: boolean; data: { archivos: Array<{ campo: string; archivo: string; registrado: Record<string, string | null> }>; errores: string[]; omitidosPorLimite: number } };
  const run = (input: Record<string, unknown>) =>
    tool.handler(tool.inputSchema.parse({ projectUid: "p", ...input }), { sessionId: "a" } as never) as Promise<Out>;
  return { run, downloadFile };
}

describe("kobo_fetch_attachments", () => {
  it("descarga las imágenes y muestra lo registrado en la misma fila de cada una", async () => {
    const { run } = build();
    const result = await run({ submissionIds: [10], compareFields: ["nombre", "doc"] });
    expect(result.success).toBe(true);
    expect(result.data.archivos.map((a) => a.campo)).toEqual(["g/rep[1]/foto", "g/rep[2]/foto"]);
    expect(result.data.archivos[1]!.registrado).toEqual({ nombre: "Beto Ruiz", doc: "0456" });
    expect(readFileSync(result.data.archivos[0]!.archivo, "utf8")).toBe("img");
  });

  it("filtra por campo con [*], por tipo y respeta el tope", async () => {
    const { run } = build();
    const audio = await run({ submissionIds: [10], fields: ["g/rep[*]/audio"], imagesOnly: false });
    expect(audio.data.archivos.map((a) => a.campo)).toEqual(["g/rep[2]/audio"]);
    const limited = await run({ submissionIds: [10, 11], maxFiles: 3 });
    expect(limited.data.archivos).toHaveLength(3);
    expect(limited.data.omitidosPorLimite).toBe(1);
  });

  it("no vuelve a descargar lo que ya está y reporta envíos que fallan", async () => {
    const { run, downloadFile } = build();
    const dir = mkdtempSync(join(tmpdir(), "kobo-att-out-"));
    await run({ submissionIds: [10], outputDir: dir });
    const again = await run({ submissionIds: [10, 404], outputDir: dir });
    expect(downloadFile).toHaveBeenCalledTimes(2);
    expect(again.success).toBe(false);
    expect(again.data.errores[0]).toContain("404");
    expect(existsSync(again.data.archivos[0]!.archivo)).toBe(true);
  });
});
