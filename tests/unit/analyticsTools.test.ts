import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import * as XLSX from "xlsx";
import { describe, expect, it, vi } from "vitest";

import type { ServerServices } from "../../src/services.js";
import type { KoboSubmission } from "../../src/types.js";
import { createKoboCompareDatasetsTool } from "../../src/tools/analytics/kobo_compare_datasets.js";
import { createKoboIndicatorTool } from "../../src/tools/analytics/kobo_indicator.js";
import { createKoboMonitorProgressTool } from "../../src/tools/analytics/kobo_monitor_progress.js";

const stateDir = mkdtempSync(join(tmpdir(), "kobo-analytics-"));

function servicesWith(records: KoboSubmission[]): ServerServices {
  return {
    config: { KOBO_LOCAL_STATE_DIR: stateDir },
    apis: {
      submissions: { listAllSubmissions: vi.fn(async () => records) },
      forms: { getProjectSchema: vi.fn(async () => { throw new Error("sin esquema"); }) },
    },
    core: {
      contextManager: { setActiveProject: vi.fn(), getContext: vi.fn(() => ({})) },
      responseFormatter: { formatError: (e: unknown) => String((e as Error)?.message ?? e) },
    },
  } as unknown as ServerServices;
}

const ctx = { sessionId: "s" };
const person = (id: number, extra: Record<string, unknown> = {}): KoboSubmission =>
  ({
    _id: id,
    _submission_time: `2026-03-${String(1 + (id % 5)).padStart(2, "0")}T09:00:00`,
    folio: String(4_000_000 + id * 13),
    sexo: id % 2 ? "F" : "M",
    username: id % 3 === 0 ? "ana" : "luis",
    ...extra,
  }) as unknown as KoboSubmission;

describe("kobo_indicator", () => {
  const records = [
    ...Array.from({ length: 10 }, (_v, i) => person(i + 1)),
    person(11, { folio: "4000013" }), // misma unidad que id 1
  ];

  it("calcula con cascada y evidencia por IDs", async () => {
    const tool = createKoboIndicatorTool(servicesWith(records));
    const result = await tool.handler(
      { projectUid: "p", unit: { fields: ["folio"] }, numerator: [{ field: "sexo", op: "eq", value: "F" }] },
      ctx,
    );
    expect(result.success).toBe(true);
    const data = result.data as { numerator: number; denominator: number; waterfall: Array<{ criterio: string; excluidos: number }> };
    expect(data.denominator).toBe(10); // 11 registros, 10 unidades
    expect(data.numerator).toBe(5);
    expect(data.waterfall.some((step) => step.criterio.startsWith("Deduplicar") && step.excluidos === 1)).toBe(true);
  });

  it("concilia: la cifra esperada se explica contando registros en vez de unidades", async () => {
    const tool = createKoboIndicatorTool(servicesWith(records));
    const result = await tool.handler(
      { projectUid: "p", unit: { fields: ["folio"] }, expected: { metric: "denominator", value: 11 } },
      ctx,
    );
    const data = result.data as { explanation: string[] };
    expect(data.explanation.join(" ")).toContain("Contando registros en vez de unidades únicas");
  });

  it("guarda y recupera la definición por nombre", async () => {
    const tool = createKoboIndicatorTool(servicesWith(records));
    await tool.handler({ projectUid: "p", name: "mujeres", numerator: [{ field: "sexo", op: "eq", value: "F" }] }, ctx);
    const again = await tool.handler({ projectUid: "p", name: "mujeres" }, ctx);
    expect((again.data as { numerator: number }).numerator).toBe(6);
  });
});

describe("kobo_compare_datasets", () => {
  it("infiere la clave por solapamiento aunque las columnas se llamen distinto", async () => {
    const dir = mkdtempSync(join(tmpdir(), "kobo-cmp-"));
    const sheet = (rows: Array<Record<string, unknown>>, file: string) => {
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), "H");
      const path = join(dir, file);
      writeFileSync(path, XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
      return path;
    };
    const ids = Array.from({ length: 12 }, (_v, i) => String(1_000_000_000 + i * 977));
    const a = sheet(ids.map((codigo, i) => ({ codigo, nombre: `Persona ${i}` })), "a.xlsx");
    const b = sheet(
      [...ids.slice(0, 9), "9999999111"].map((documento, i) => ({ documento, nombres: `Persona ${i}` })),
      "b.xlsx",
    );
    const tool = createKoboCompareDatasetsTool(servicesWith([]));
    const result = await tool.handler(
      { a: { filePath: a }, b: { filePath: b }, sameThreshold: 0.88, outputPath: join(dir, "out.xlsx") },
      ctx,
    );
    const data = result.data as { keyA: string[]; keyB: string[]; counts: Record<string, number> };
    expect(data.keyA).toEqual(["codigo"]);
    expect(data.keyB).toEqual(["documento"]);
    expect(data.counts.matched).toBe(9);
    expect(data.counts.onlyA).toBe(3);
    expect(data.counts.onlyB).toBe(1);
  });
});

describe("kobo_monitor_progress", () => {
  it("agrupa por encuestador inferido, proyecta cierre y detecta días sin captura", async () => {
    const records = Array.from({ length: 30 }, (_v, i) => person(i + 1));
    const tool = createKoboMonitorProgressTool(servicesWith(records));
    const result = await tool.handler(
      { projectUid: "p", period: "day", target: 60, includeQuality: false, outputPath: join(stateDir, "mon.xlsx") },
      ctx,
    );
    const data = result.data as { total: number; groups: Array<{ Grupo: string; Registros: number }>; pace: number };
    expect(data.total).toBe(30);
    expect(data.groups.map((g) => g.Grupo).sort()).toEqual(["ana", "luis"]);
    expect(data.groups.reduce((s, g) => s + g.Registros, 0)).toBe(30);
    expect(data.pace).toBeGreaterThan(0);
  });
});
