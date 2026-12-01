import { describe, expect, it } from "vitest";

import { evaluateRules, type Rule } from "../../src/utils/qualityRules.js";

// Formulario inventado: hogares con integrantes (nada que ver con ningún proyecto real).
const records = [
  {
    _id: 1,
    "h/codigo": "H-1",
    "h/base": "2",
    "h/nuevos": "1",
    "h/total": "3",
    "h/integrantes": [
      { "h/integrantes/doc": "1234567890123", "h/integrantes/nac": "1990-05-02", "h/integrantes/activo": "si" },
      { "h/integrantes/doc": "0000000000000", "h/integrantes/nac": "1900-01-01", "h/integrantes/activo": "si" },
      { "h/integrantes/doc": "", "h/integrantes/nac": "2999-01-01", "h/integrantes/activo": "no" },
    ],
  },
  {
    _id: 2,
    "h/codigo": "H-1",
    "h/base": "2",
    "h/nuevos": "0",
    "h/total": "2",
    "h/integrantes": [{ "h/integrantes/doc": "98x", "h/integrantes/nac": "2001-01-01", "h/integrantes/activo": "si" }],
  },
];

describe("evaluateRules", () => {
  it("required con condición sobre la misma fila de la repetición", () => {
    const rules: Rule[] = [
      { type: "required", field: "h/integrantes[*]/doc", when: { field: "h/integrantes[*]/activo", equals: "si" } },
    ];
    const result = evaluateRules(records, rules);
    // la fila 3 del envío 1 no está activa y por eso no cuenta aunque esté vacía
    expect(result.findings).toHaveLength(0);
    const sinCondicion = evaluateRules(records, [{ type: "required", field: "h/integrantes[*]/doc" }]);
    expect(sinCondicion.findings.map((f) => f.path)).toEqual(["h/integrantes[3]/doc"]);
  });

  it("placeholder detecta ceros repetidos y valores indicados", () => {
    const result = evaluateRules(records, [{ type: "placeholder", field: "h/integrantes[*]/doc", values: ["98x"] }]);
    expect(result.findings.map((f) => `${f.submissionId}:${f.path}`).sort()).toEqual([
      "1:h/integrantes[2]/doc",
      "2:h/integrantes[1]/doc",
    ]);
  });

  it("pattern exige 13 dígitos y se puede invertir", () => {
    const result = evaluateRules(records, [{ type: "pattern", field: "h/integrantes[*]/doc", pattern: "^[0-9]{13}$" }]);
    expect(result.findings.map((f) => f.value)).toEqual(["98x"]);
    const inverse = evaluateRules(records, [
      { type: "pattern", field: "h/integrantes[*]/doc", pattern: "^0+$", mode: "must_not_match" },
    ]);
    expect(inverse.findings).toHaveLength(1);
  });

  it("date marca fechas futuras y marcadores sin dato", () => {
    const result = evaluateRules(
      records,
      [{ type: "date", field: "h/integrantes[*]/nac", max: "today", invalidAs: ["1900-01-01"] }],
      { today: "2026-11-06" },
    );
    expect(result.findings.map((f) => f.message)).toEqual(["Fecha marcador (sin dato).", "Fecha posterior a 2026-11-06."]);
  });

  it("count compara partes, total y número de repeticiones", () => {
    const result = evaluateRules(records, [
      { type: "count", parts: ["h/base", "h/nuevos"], total: "h/total", repeat: "h/integrantes" },
    ]);
    // envío 1: suma 3, total 3, repeticiones 3 -> bien; envío 2: suma 2, total 2, repeticiones 1 -> mal
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]!.submissionId).toBe("2");
    expect(result.findings[0]!.value).toBe("suma=2, total=2, repeticiones=1");
  });

  it("duplicate agrupa por clave y muestra la etiqueta", () => {
    const result = evaluateRules(records, [{ type: "duplicate", fields: ["h/codigo"] }], { labelField: "h/codigo" });
    expect(result.findings).toHaveLength(2);
    expect(result.findings[0]!.label).toBe("H-1");
    expect(result.summary["duplicate:h/codigo"]).toEqual({ type: "duplicate", findings: 2, submissions: 2 });
  });

  it("incluye en el resumen las reglas sin hallazgos", () => {
    const result = evaluateRules(records, [{ id: "limpia", type: "required", field: "h/codigo" }]);
    expect(result.summary.limpia).toEqual({ type: "required", findings: 0, submissions: 0 });
    expect(result.evaluated).toBe(2);
  });
});
