import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { createKoboExportDataTool } from "../../src/tools/exports/kobo_export_data.js";
import { createMockServices } from "../fixtures/mockServices.js";

describe("kobo_export_data localPath", () => {
  it("descarga el archivo listo a la ruta pedida", async () => {
    const services = createMockServices();
    const tool = createKoboExportDataTool(services);
    const target = join(mkdtempSync(join(tmpdir(), "kobo-exp-")), "sub", "datos.csv");
    const result = (await tool.handler(tool.inputSchema.parse({ projectUid: "proj-1", format: "csv", localPath: target }), { sessionId: "e" } as never)) as {
      success: boolean;
      message: string;
    };
    expect(result.success).toBe(true);
    expect(existsSync(target)).toBe(true);
    expect(readFileSync(target, "utf8")).toBe("a,b\n1,2\n");
    expect(result.message).toContain("Archivo guardado en");
  });

  it("sin localPath no descarga nada", async () => {
    const services = createMockServices();
    const tool = createKoboExportDataTool(services);
    const result = (await tool.handler(tool.inputSchema.parse({ projectUid: "proj-1", format: "csv" }), { sessionId: "e" } as never)) as { message: string };
    expect(result.message).not.toContain("Archivo guardado");
  });
});
