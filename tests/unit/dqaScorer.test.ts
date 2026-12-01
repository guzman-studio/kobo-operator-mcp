import { describe, it, expect } from "vitest";
import { evaluateDqa, DEFAULT_WEIGHTS } from "../../src/utils/dqaScorer.js";
import type { ProjectSchema, KoboSubmission } from "../../src/types.js";

describe("dqaScorer - Motor de Tensor y Score Escalar Qi", () => {
  const schema: ProjectSchema = {
    projectUid: "proj_eval",
    projectName: "Evaluación DQA",
    settings: {},
    groups: [],
    repeats: [],
    choices: {},
    metadata: { totalQuestions: 5, languages: ["es"] },
    fields: [
      { name: "codigo", label: "Código", type: "text", isRequired: true },
      { name: "edad", label: "Edad", type: "integer", isRequired: true },
      { name: "ingreso", label: "Ingreso", type: "decimal", isRequired: false },
      { name: "p1", label: "Pregunta 1", type: "select_one esc", choiceList: "esc" },
      { name: "p2", label: "Pregunta 2", type: "select_one esc", choiceList: "esc" },
      { name: "p3", label: "Pregunta 3", type: "select_one esc", choiceList: "esc" },
      { name: "start", label: "Start", type: "start" },
      { name: "end", label: "End", type: "end" },
    ],
  };

  it("calcula score perfecto para registro limpio", () => {
    const submissions: KoboSubmission[] = [
      {
        _id: 1,
        codigo: "ID-001",
        edad: 30,
        ingreso: 1500,
        p1: "op_a",
        p2: "op_b",
        p3: "op_c",
        start: "2026-10-30T10:00:00Z",
        end: "2026-10-30T10:15:00Z",
      },
      {
        _id: 2,
        codigo: "ID-002",
        edad: 35,
        ingreso: 1800,
        p1: "op_b",
        p2: "op_c",
        p3: "op_a",
        start: "2026-10-30T11:00:00Z",
        end: "2026-10-30T11:20:00Z",
      },
      {
        _id: 3,
        codigo: "ID-003",
        edad: 40,
        ingreso: 2000,
        p1: "op_c",
        p2: "op_a",
        p3: "op_b",
        start: "2026-10-30T12:00:00Z",
        end: "2026-10-30T12:20:00Z",
      },
      {
        _id: 4,
        codigo: "ID-004",
        edad: 28,
        ingreso: 1600,
        p1: "op_a",
        p2: "op_a",
        p3: "op_c",
        start: "2026-10-30T13:00:00Z",
        end: "2026-10-30T13:18:00Z",
      },
    ];

    const result = evaluateDqa(schema, submissions, DEFAULT_WEIGHTS);
    expect(result.summary.totalRecords).toBe(4);
    expect(result.summary.approvedCount).toBe(4);
    expect(result.evaluations[0]?.score).toBeGreaterThanOrEqual(0.85);
    expect(result.evaluations[0]?.status).toBe("approved");
  });

  it("penaliza duplicados exactos y straightlining (entropia=0)", () => {
    const submissions: KoboSubmission[] = [
      {
        _id: 101,
        codigo: "DUP-1",
        edad: 25,
        p1: "A",
        p2: "A",
        p3: "A", // straightlining
        start: "2026-10-30T10:00:00Z",
        end: "2026-10-30T10:05:00Z",
      },
      {
        _id: 102,
        codigo: "DUP-1", // duplicate key!
        edad: 25,
        p1: "A",
        p2: "A",
        p3: "A", // duplicate payload + straightlining
        start: "2026-10-30T10:00:00Z",
        end: "2026-10-30T10:05:00Z",
      },
      {
        _id: 103,
        codigo: "UNIQUE-3",
        edad: 45,
        p1: "A",
        p2: "B",
        p3: "C",
        start: "2026-10-30T11:00:00Z",
        end: "2026-10-30T11:20:00Z",
      },
    ];

    const result = evaluateDqa(schema, submissions);
    const sub101 = result.evaluations.find((e) => e.submissionId === "101");
    const sub102 = result.evaluations.find((e) => e.submissionId === "102");

    expect(sub101?.tensor.unicidad).toBe(1.0);
    expect(sub102?.tensor.unicidad).toBe(1.0);
    expect(sub101?.tensor.entropia).toBeGreaterThan(0.5);
    expect(sub101?.score).toBeLessThan(0.85);
  });
});
