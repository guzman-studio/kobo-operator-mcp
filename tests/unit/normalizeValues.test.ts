import { describe, expect, it } from "vitest";

import { createKoboNormalizeValuesTool } from "../../src/tools/quality/kobo_normalize_values.js";
import { clusterValues } from "../../src/utils/valueClusters.js";
import { createMockServices } from "../fixtures/mockServices.js";

describe("clusterValues", () => {
  it("une mayúsculas, tildes, espacios y errores de tecla; la forma más usada gana", () => {
    const groups = clusterValues(
      new Map([
        ["maria lopez garcia", 1],
        ["MARÍA  LOPEZ  GARCIA", 1],
        ["Maria Lopez Garcia", 5],
        ["Maria Lopez Garcis", 1],
        ["Pedro Ruiz", 2],
      ]),
      { caseMode: "title" },
    );
    expect(groups).toHaveLength(2);
    expect(groups[0]!.canonical).toBe("Maria Lopez Garcia");
    expect(groups[0]!.total).toBe(8);
  });

  it("no mezcla personas distintas ni nombres incompletos salvo que se pida", () => {
    const counts = new Map([["Ana Perez", 1], ["Ana Perez Gomez", 3], ["Luis Perez", 1]]);
    expect(clusterValues(counts)).toHaveLength(3);
    const subset = clusterValues(counts, { allowSubset: true });
    expect(subset).toHaveLength(2);
    expect(subset[0]!.canonical).toBe("Ana Perez Gomez");
  });
});

describe("kobo_normalize_values", () => {
  it("propone cambios con condición previa, también dentro de repeticiones, sin escribir", async () => {
    const services = createMockServices();
    Object.assign(services.apis.submissions, {
      listAllSubmissions: async () => [
        { _id: 1, "g/rep": [{ "g/rep/n": "juan perez" }, { "g/rep/n": "Juan Perez" }] },
        { _id: 2, "g/rep": [{ "g/rep/n": "Juan Perez" }, { "g/rep/n": "Juan Perez" }] },
      ],
    });
    const tool = createKoboNormalizeValuesTool(services);
    const result = (await tool.handler(tool.inputSchema.parse({ projectUid: "p", field: "g/rep[*]/n" }), { sessionId: "n" } as never)) as {
      data: { camposACambiar: number; cambios: Array<{ submissionId: string; changes: Record<string, string>; expect: Record<string, string> }> };
    };
    expect(result.data.camposACambiar).toBe(1);
    expect(result.data.cambios[0]).toEqual({
      submissionId: "1",
      changes: { "g/rep[1]/n": "Juan Perez" },
      expect: { "g/rep[1]/n": "juan perez" },
    });
  });

  it("overrides fuerza el valor final", async () => {
    const services = createMockServices();
    Object.assign(services.apis.submissions, {
      listAllSubmissions: async () => [{ _id: 1, nombre: "marivel gomez" }, { _id: 2, nombre: "Marivel Gomez" }],
    });
    const tool = createKoboNormalizeValuesTool(services);
    const result = (await tool.handler(
      tool.inputSchema.parse({ projectUid: "p", field: "nombre", overrides: { "marivel gomez": "Maribel Gomez", "Marivel Gomez": "Maribel Gomez" } }),
      { sessionId: "n" } as never,
    )) as { data: { camposACambiar: number } };
    expect(result.data.camposACambiar).toBe(2);
  });
});
