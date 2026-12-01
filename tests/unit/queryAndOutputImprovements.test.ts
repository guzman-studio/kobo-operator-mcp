import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { ExportsApi, normalizeMultipleSelect } from "../../src/api/exports.api.js";
import { createKoboExportDataTool } from "../../src/tools/exports/kobo_export_data.js";
import { createKoboGetFormTool } from "../../src/tools/forms/kobo_get_form.js";
import { createKoboListFieldsTool } from "../../src/tools/forms/kobo_list_fields.js";
import { createKoboGetSubmissionTool } from "../../src/tools/submissions/kobo_get_submission.js";
import { createKoboSearchSubmissionsTool } from "../../src/tools/submissions/kobo_search_submissions.js";
import type { ProjectFieldSchema } from "../../src/types.js";
import {
  expandFilterValue,
  expandFilters,
  resolveFieldNames,
} from "../../src/utils/filterResolver.js";
import { limitToolOutput } from "../../src/utils/outputLimit.js";
import { createMockServices } from "../fixtures/mockServices.js";

const FIELDS: ProjectFieldSchema[] = [
  { name: "idficha", label: "ID-Ficha", type: "select_one_from_file", groupPath: ["g_ident"], xpath: "g_ident/idficha" },
  { name: "mcs_1_1", label: "Titular", type: "select_one si_no", groupPath: ["g_capital", "g_mcs1"] },
  { name: "ahorro_total", label: "Ahorro", type: "decimal", groupPath: ["g_capital", "g_mcs7"] },
  { name: "ahorro_total", label: "Ahorro (otro)", type: "decimal", groupPath: ["g_otro"] },
];

describe("resolveFieldNames", () => {
  it("traduce un nombre corto a su ruta completa", () => {
    const { resolved, ambiguous } = resolveFieldNames(["idficha", "mcs_1_1"], FIELDS);
    expect(resolved.idficha).toBe("g_ident/idficha");
    expect(resolved.mcs_1_1).toBe("g_capital/g_mcs1/mcs_1_1");
    expect(ambiguous).toEqual({});
  });

  it("deja igual rutas completas, campos de sistema y nombres desconocidos", () => {
    const { resolved } = resolveFieldNames(["g_ident/idficha", "_id", "no_existe"], FIELDS);
    expect(resolved).toEqual({ "g_ident/idficha": "g_ident/idficha", _id: "_id", no_existe: "no_existe" });
  });

  it("marca como ambiguo un nombre que existe en varios grupos", () => {
    const { ambiguous } = resolveFieldNames(["ahorro_total"], FIELDS);
    expect(ambiguous.ahorro_total).toEqual(["g_capital/g_mcs7/ahorro_total", "g_otro/ahorro_total"]);
  });
});

describe("expandFilterValue", () => {
  it("un número se busca como número y como texto", () => {
    expect(expandFilterValue(4844465)).toEqual({ $in: [4844465, "4844465"] });
  });

  it("un texto se deja exacto y una lista es 'cualquiera de'", () => {
    expect(expandFilterValue("4844465")).toBe("4844465");
    expect(expandFilterValue(["a", 2])).toEqual({ $in: ["a", 2, "2"] });
  });

  it("traduce operadores amigables y respeta los que ya son de consulta", () => {
    expect(expandFilterValue({ contains: "a.b" })).toEqual({ $regex: "a\\.b", $options: "i" });
    expect(expandFilterValue({ gte: "2026-01-01", lte: "2026-02-01" })).toEqual({ $gte: "2026-01-01", $lte: "2026-02-01" });
    expect(expandFilterValue({ $regex: "^48" })).toEqual({ $regex: "^48" });
  });

  it("expandFilters aplica la traducción de nombres y de valores juntas", () => {
    const { filters } = expandFilters({ idficha: 4844465, "g_ident/otro": "x" }, FIELDS);
    expect(filters).toEqual({ "g_ident/idficha": { $in: [4844465, "4844465"] }, "g_ident/otro": "x" });
  });
});

describe("exportaciones", () => {
  it("normaliza multipleSelect a los valores que acepta Kobo", () => {
    expect(normalizeMultipleSelect(undefined)).toBe("both");
    expect(normalizeMultipleSelect("both")).toBe("both");
    expect(normalizeMultipleSelect("details")).toBe("details");
    expect(normalizeMultipleSelect("names")).toBe("summary");
    expect(normalizeMultipleSelect("labels")).toBe("summary");
  });

  it("useLabels=false pide los nombres técnicos (_xml) y multipleSelect válido", async () => {
    let body: Record<string, unknown> | undefined;
    const api = new ExportsApi({
      post: async (_path: string, payload: Record<string, unknown>) => {
        body = payload;
        return { uid: "e1" };
      },
    } as never);
    await api.createExport("p1", { format: "csv", useLabels: false, multipleSelect: "names" });
    expect(body?.lang).toBe("_xml");
    expect(body?.multiple_select).toBe("summary");

    await api.createExport("p1", { format: "csv" });
    expect(body?.lang).toBe("_default");
    expect(body?.multiple_select).toBe("both");

    await api.createExport("p1", { format: "csv", useLabels: false, lang: "Spanish" });
    expect(body?.lang).toBe("Spanish");
  });

  it("la herramienta acepta los valores nativos de Kobo", () => {
    const tool = createKoboExportDataTool(createMockServices());
    expect(() => tool.inputSchema.parse({ format: "csv", multipleSelect: "summary" })).not.toThrow();
    expect(() => tool.inputSchema.parse({ format: "csv", multipleSelect: "details" })).not.toThrow();
    expect(() => tool.inputSchema.parse({ format: "csv", multipleSelect: "names" })).not.toThrow();
  });
});

describe("kobo_search_submissions", () => {
  it("si el índice de texto no encuentra nada, busca el texto en los envíos y lo avisa", async () => {
    const services = createMockServices();
    (services.apis.submissions as unknown as { listSubmissions: unknown }).listSubmissions = async () => ({
      count: 0,
      next: null,
      previous: null,
      results: [],
    });
    const tool = createKoboSearchSubmissionsTool(services);
    const result = (await tool.handler(
      tool.inputSchema.parse({ projectUid: "proj-1", query: "Maria Garcia" }),
      { sessionId: "s" } as never,
    )) as { success: boolean; message: string };
    expect(result.success).toBe(true);
    expect(result.message).toContain("Maria Garcia");
    expect(result.message).toContain("sin índice");
  });

  it("sin coincidencias en ningún lado sigue diciendo que no encontró nada", async () => {
    const services = createMockServices();
    const tool = createKoboSearchSubmissionsTool(services);
    const result = (await tool.handler(
      tool.inputSchema.parse({ projectUid: "proj-1", query: "texto-que-no-existe-xyz" }),
      { sessionId: "s" } as never,
    )) as { message: string };
    expect(result.message).toContain("No encontré");
  });
});

describe("kobo_get_submission con fields", () => {
  it("devuelve solo los campos pedidos más el _id", async () => {
    const services = createMockServices();
    const tool = createKoboGetSubmissionTool(services);
    const result = (await tool.handler(
      tool.inputSchema.parse({ projectUid: "proj-1", submissionId: 1, fields: ["nombre"] }),
      { sessionId: "s" } as never,
    )) as { data: Record<string, unknown> };
    expect(Object.keys(result.data).sort()).toEqual(["_id", "nombre"]);
  });
});

describe("kobo_list_fields", () => {
  it("pagina, filtra y devuelve la lista solo en data", async () => {
    const services = createMockServices();
    const tool = createKoboListFieldsTool(services);
    const all = (await tool.handler(tool.inputSchema.parse({ projectUid: "proj-1", limit: 2 }), { sessionId: "s" } as never)) as {
      data: { total: number; returned: number; nextOffset?: number; fields: Array<{ name: string; xpath: string }> };
      message: string;
    };
    expect(all.data.returned).toBeLessThanOrEqual(2);
    expect(all.data.fields.every((field) => typeof field.xpath === "string")).toBe(true);
    expect(all.message).not.toContain("- ");
    if (all.data.total > 2) {
      expect(all.data.nextOffset).toBe(2);
    }

    const none = (await tool.handler(
      tool.inputSchema.parse({ projectUid: "proj-1", search: "zzz-no-existe" }),
      { sessionId: "s" } as never,
    )) as { data: { total: number } };
    expect(none.data.total).toBe(0);
  });
});

describe("kobo_get_form", () => {
  it("por defecto no incluye el contenido completo; view=full sí", async () => {
    const services = createMockServices();
    const tool = createKoboGetFormTool(services);
    const summary = (await tool.handler(tool.inputSchema.parse({ projectUid: "proj-1" }), { sessionId: "s" } as never)) as {
      data: { project: Record<string, unknown>; schema: Record<string, unknown> };
    };
    expect(summary.data.project.content).toBeUndefined();
    expect(summary.data.schema.fields).toBeUndefined();
    expect(typeof summary.data.schema.fieldCount).toBe("number");

    const full = (await tool.handler(
      tool.inputSchema.parse({ projectUid: "proj-1", view: "full" }),
      { sessionId: "s" } as never,
    )) as { data: { content: unknown; schema: { fields: unknown[] } } };
    expect(Array.isArray(full.data.schema.fields)).toBe(true);
  });
});

describe("limitToolOutput", () => {
  it("recorta listas y textos largos hasta que la respuesta quepa, sin caer en un extracto de texto", () => {
    const result = {
      success: true,
      data: { filas: Array.from({ length: 200 }, (_, index) => ({ n: index, texto: "x".repeat(500) })) },
      message: "ok",
    };
    process.env.KOBO_MAX_OUTPUT_CHARS = "6000";
    try {
      const text = limitToolOutput("kobo_prueba", result as never, mkdtempSync(join(tmpdir(), "kobo-out-")));
      expect(text.length).toBeLessThanOrEqual(6000);
      const parsed = JSON.parse(text) as { data: { filas?: unknown[]; extracto?: string } };
      expect(parsed.data.extracto).toBeUndefined();
      expect(Array.isArray(parsed.data.filas)).toBe(true);
    } finally {
      delete process.env.KOBO_MAX_OUTPUT_CHARS;
    }
  });
});
