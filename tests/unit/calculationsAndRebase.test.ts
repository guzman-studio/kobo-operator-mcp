import { describe, expect, it } from "vitest";

import { findDependentCalculations, fieldNameFromPath } from "../../src/utils/calculations.js";
import { extractInstanceId, rebaseInstance } from "../../src/utils/submissionXml.js";

describe("findDependentCalculations", () => {
  const rows = [
    { name: "edad", type: "calculate", calculation: "int((today() - ${nacimiento}) div 365.25)" },
    { name: "mayor", type: "calculate", calculation: "if(${edad} >= 18, 1, 0)" },
    { name: "nacimiento", type: "date", calculation: "once(${nacimiento_original})" },
    { name: "otro", type: "calculate", calculation: "${total} + 1" },
  ];
  it("detecta calculados que usan el campo editado y no el propio campo", () => {
    expect(findDependentCalculations(rows, ["grupo/rep[2]/nacimiento"])).toEqual(["edad"]);
  });
  it("sin dependencias devuelve lista vacía", () => {
    expect(findDependentCalculations(rows, ["x"])).toEqual([]);
  });
  it("extrae el nombre de la pregunta de una ruta con posición", () => {
    expect(fieldNameFromPath("a/b[12]/c")).toBe("c");
    expect(fieldNameFromPath("a/b[12]")).toBe("b");
  });
});

describe("rebaseInstance", () => {
  const xml = "<data><meta><instanceID>uuid:old</instanceID><deprecatedID>uuid:older</deprecatedID></meta></data>";
  it("cambia el instanceID y encadena el deprecatedID al vigente", () => {
    const out = rebaseInstance(xml, "uuid:new", "uuid:live");
    expect(extractInstanceId(out)).toBe("uuid:new");
    expect(out).toContain("<deprecatedID>uuid:live</deprecatedID>");
    expect(out).not.toContain("uuid:older");
  });
  it("sin deprecatedID lo elimina (para recrear un envío)", () => {
    const out = rebaseInstance(xml, "uuid:new");
    expect(out).not.toContain("deprecatedID");
  });
});
