import { describe, it, expect } from "vitest";
import { profileSchemaAndData, classifyFieldRole } from "../../src/utils/schemaProfiler.js";
import type { ProjectSchema, KoboSubmission } from "../../src/types.js";

describe("schemaProfiler - Inferencia Agnóstica de Esquemas y Matrices", () => {
  it("clasifica roles funcionales correctamente", () => {
    expect(classifyFieldRole("integer", "edad")).toBe("quantitative");
    expect(classifyFieldRole("decimal", "ingreso")).toBe("quantitative");
    expect(classifyFieldRole("text", "nombre")).toBe("string");
    expect(classifyFieldRole("select_one list_a", "satisfaccion")).toBe("categorical");
    expect(classifyFieldRole("geopoint", "ubicacion")).toBe("spatial");
    expect(classifyFieldRole("start", "start")).toBe("temporal");
    expect(classifyFieldRole("begin_repeat", "miembros")).toBe("repeat");
    expect(classifyFieldRole("image", "foto")).toBe("media");
    expect(classifyFieldRole("string", "_uuid")).toBe("metadata");
  });

  it("calcula ratio de cardinalidad y detecta llaves candidatas y bloques de entropía", () => {
    const mockSchema: ProjectSchema = {
      projectUid: "proj_123",
      projectName: "Test DQA",
      settings: {},
      groups: [],
      repeats: [{ name: "miembros", label: "Miembros del hogar", path: ["miembros"] }],
      choices: {},
      metadata: { totalQuestions: 6, languages: ["es"] },
      fields: [
        { name: "codigo_id", label: "Código Único", type: "text", isRequired: true },
        { name: "edad", label: "Edad", type: "integer", isRequired: false },
        { name: "likert_1", label: "P1", type: "select_one escala", choiceList: "escala" },
        { name: "likert_2", label: "P2", type: "select_one escala", choiceList: "escala" },
        { name: "likert_3", label: "P3", type: "select_one escala", choiceList: "escala" },
        { name: "ubicacion", label: "GPS", type: "geopoint" },
      ],
    };

    const mockSubmissions: KoboSubmission[] = [
      {
        _id: 1,
        codigo_id: "COD-001",
        edad: 25,
        likert_1: "muy_bueno",
        likert_2: "bueno",
        likert_3: "regular",
        ubicacion: "-12.046 77.042 10 5",
      },
      {
        _id: 2,
        codigo_id: "COD-002",
        edad: 30,
        likert_1: "bueno",
        likert_2: "bueno",
        likert_3: "bueno",
        ubicacion: "-12.047 77.043 10 5",
      },
      {
        _id: 3,
        codigo_id: "COD-003",
        edad: 35,
        likert_1: "regular",
        likert_2: "malo",
        likert_3: "muy_malo",
        ubicacion: "-12.048 77.044 10 5",
      },
    ];

    const result = profileSchemaAndData(mockSchema, mockSubmissions);

    expect(result.candidateKeys).toContain("codigo_id");
    expect(result.variables["codigo_id"]?.cardinalityRatio).toBe(1.0);
    expect(result.quantitativeFields).toContain("edad");
    expect(result.categoricalBlocks).toHaveLength(1);
    expect(result.categoricalBlocks[0]?.fieldNames).toEqual(["likert_1", "likert_2", "likert_3"]);
    expect(result.spatialFields).toContain("ubicacion");
    expect(result.repeatGroups).toHaveLength(1);
  });
});
