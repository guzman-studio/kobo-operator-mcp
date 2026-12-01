import { describe, expect, it, vi } from "vitest";

import type { ServerServices } from "../../src/services.js";
import type { KoboSubmission } from "../../src/types.js";
import { executeQualityPlan } from "../../src/utils/qualityActions.js";
import { analyzeQuality, similarity, type QualityPlan } from "../../src/utils/qualityEngine.js";
import { buildQualityWorkbook } from "../../src/utils/qualityWorkbook.js";

const rec = (id: number, fields: Record<string, unknown>, status?: string): KoboSubmission =>
  ({
    _id: id,
    _uuid: `uuid-${id}`,
    _submission_time: `2026-01-0${id}T10:00:00`,
    ...fields,
    ...(status ? { _validation_status: { uid: status } } : {}),
  }) as KoboSubmission;

const plan: QualityPlan = {
  rules: [
    { kind: "required", field: "dni" },
    {
      kind: "format",
      field: "dni",
      normalize: ["remove_separators"],
      pattern: "^\\d{13}$",
    },
    { kind: "allowed", field: "sexo", values: ["M", "F"], aliases: { masculino: "M", femenino: "F" } },
  ],
  identity: { keyFields: ["dni"], confirmFields: ["nombre"], keep: "most_complete" },
};

describe("similarity", () => {
  it("ignora tildes, orden y mayúsculas", () => {
    expect(similarity("PEREZ LOPEZ JUAN", "Juan Pérez López")).toBeGreaterThan(0.95);
  });
  it("distingue personas distintas", () => {
    expect(similarity("Juan Pérez", "María Gómez")).toBeLessThan(0.5);
  });
});

describe("analyzeQuality", () => {
  const records = [
    rec(1, { dni: "0801199012345", nombre: "Juan Pérez", sexo: "M" }),
    rec(2, { dni: "0801-1991-12346", nombre: "Ana Díaz", sexo: "Femenino" }), // corregible
    rec(3, { dni: "0801199012347", nombre: "Luis Mora", sexo: "M" }),
    rec(4, { dni: "0801199012347", nombre: "LUIS MORA", sexo: "M", extra: "x" }), // duplicado real
    rec(5, { dni: "0801199012348", nombre: "Pedro Sosa", sexo: "M" }),
    rec(6, { dni: "0801199012348", nombre: "Carla Núñez", sexo: "F" }), // misma clave, otra persona
    rec(7, { dni: "123", nombre: "Corto", sexo: "M" }), // formato inválido
    rec(8, { dni: "", nombre: "Sin dni", sexo: "M" }), // falta
  ];
  const analysis = analyzeQuality(records, plan);
  const bucket = (id: number) => analysis.results.find((r) => r.id === String(id))!.bucket;

  it("separa cada registro en su bucket", () => {
    expect(bucket(1)).toBe("aprobar");
    expect(bucket(2)).toBe("corregir");
    expect(bucket(7)).toBe("revision_manual");
    expect(bucket(8)).toBe("revision_manual");
  });

  it("detecta duplicado real y conserva el más completo", () => {
    expect(bucket(4)).toBe("aprobar");
    expect(bucket(3)).toBe("duplicado");
    expect(analysis.results.find((r) => r.id === "3")!.duplicateOf).toBe("4");
  });

  it("no elimina cuando misma clave pero nombre distinto", () => {
    expect(bucket(5)).toBe("revision_manual");
    expect(bucket(6)).toBe("revision_manual");
  });

  it("genera parche solo para corregibles", () => {
    const fixed = analysis.results.find((r) => r.id === "2")!;
    expect(fixed.patch).toEqual({ dni: "0801199112346", sexo: "F" });
    expect(analysis.results.find((r) => r.id === "7")!.patch).toEqual({});
  });

  it("sin estados excluidos cuenta todo; con exclusión saca los aprobados", () => {
    const withApproved = [rec(1, { dni: "123", nombre: "X", sexo: "M" }, "validation_status_approved")];
    const result = analyzeQuality(withApproved, { ...plan, excludeStatuses: ["approved"] });
    expect(result.counts.excluded).toBe(1);
    expect(result.results[0]!.excluded).toBe(true);
  });

  it("avisa de campos pedidos que no existen", () => {
    const result = analyzeQuality(records, { rules: [{ kind: "required", field: "campo_fantasma" }] });
    expect(result.unresolvedFields).toContain("campo_fantasma");
  });

  it("contrasta contra tabla maestra y alinea nombres levemente distintos", () => {
    const withReference: QualityPlan = {
      references: [
        {
          rows: [{ DNI: "0801199012345", Nombre: "Juan Pérez López" }],
          keyColumn: "DNI",
          recordKeyField: "dni",
          compare: [{ recordField: "nombre", referenceColumn: "Nombre", fixFromReference: true }],
        },
      ],
    };
    const near = analyzeQuality([rec(1, { dni: "0801199012345", nombre: "Juan Perez Lopes" })], withReference);
    expect(near.results[0]!.bucket).toBe("corregir");
    const wrong = analyzeQuality([rec(2, { dni: "0801199012345", nombre: "María Gómez" })], withReference);
    expect(wrong.results[0]!.bucket).toBe("revision_manual");
  });

  it("construye el Excel con pestaña por categoría y por estado", () => {
    const buffer = buildQualityWorkbook(analysis, records, { projectLabel: "p", displayFields: ["dni", "nombre"] });
    expect(buffer.length).toBeGreaterThan(1000);
  });
});

describe("executeQualityPlan", () => {
  it("edita, re-analiza y aprueba solo lo limpio", async () => {
    let store: KoboSubmission[] = [
      rec(1, { dni: "0801199012345", nombre: "Juan Pérez", sexo: "M" }),
      rec(2, { dni: "0801-1991-12346", nombre: "Ana Díaz", sexo: "Femenino" }),
      rec(3, { dni: "123", nombre: "Corto", sexo: "M" }),
    ];
    const statusCalls: Array<[string[], string]> = [];
    const services = {
      apis: {
        submissions: {
          listAllSubmissions: vi.fn(async () => store),
          bulkPatchData: vi.fn(async (_p: string, ids: string[], data: Record<string, unknown>) => {
            store = store.map((r) => (ids.includes(String(r._id)) ? ({ ...r, ...data } as KoboSubmission) : r));
            return { succeeded: ids, failed: [] };
          }),
          bulkSetValidationStatus: vi.fn(async (_p: string, ids: string[], status: string) => {
            statusCalls.push([ids, status]);
            return { succeeded: ids, failed: [] };
          }),
                  },
      },
      core: {
        auditStore: { createBatchId: () => "batch-1", saveBatch: vi.fn(async (b: unknown) => b) },
      },
    } as unknown as ServerServices;

    const outcome = await executeQualityPlan(services, "proj", plan, {
      actions: ["fix", "approve", "hold", "not_approve"],
      allowDowngrade: false,
      toolName: "t",
      summary: "s",
    });

    expect(outcome.stats.fixed).toBe(1);
    expect(statusCalls).toContainEqual([["1", "2"], "approved"]);
    expect(statusCalls).toContainEqual([["3"], "pending"]);
    expect(outcome.batchId).toBe("batch-1");
  });
});
