import { describe, expect, it } from "vitest";

import { applyXmlEdits } from "../../src/utils/submissionXml.js";

const xml =
  `<data><g><r><k>1</k><nom>A</nom></r><r><k>2</k><nom>B</nom><foto/></r><r><k>3</k><nom>C</nom></r></g>` +
  `<meta><instanceID>uuid:old</instanceID></meta></data>`;

describe("applyXmlEdits con campos de repetición con posición", () => {
  it("edita solo la repetición indicada", () => {
    const result = applyXmlEdits(xml, { "g/r[2]/nom": "Nuevo" });
    expect(result.missing).toEqual([]);
    expect(result.xml).toContain("<r><k>1</k><nom>A</nom></r>");
    expect(result.xml).toContain("<nom>Nuevo</nom>");
    expect(result.xml).toContain("<r><k>3</k><nom>C</nom></r>");
  });

  it("rellena un elemento autocerrado de la repetición", () => {
    const result = applyXmlEdits(xml, { "g/r[2]/foto": "f.jpg" });
    expect(result.missing).toEqual([]);
    expect(result.xml).toContain("<foto>f.jpg</foto>");
  });

  it("crea el campo si no existe en esa repetición", () => {
    const result = applyXmlEdits(xml, { "g/r[3]/foto": "g.jpg" });
    expect(result.missing).toEqual([]);
    expect(result.xml).toContain("<r><k>3</k><nom>C</nom><foto>g.jpg</foto></r>");
  });

  it("reporta una repetición que no existe", () => {
    const result = applyXmlEdits(xml, { "g/r[9]/nom": "X" });
    expect(result.missing).toEqual(["g/r[9]/nom"]);
  });

  it("actualiza un deprecatedID existente a la versión anterior", () => {
    const edited =
      `<data><g><r><nom>A</nom></r></g><meta><instanceID>uuid:v2</instanceID><deprecatedID>uuid:v1</deprecatedID></meta></data>`;
    const result = applyXmlEdits(edited, { "g/r[1]/nom": "Z" }, "uuid:v3");
    expect(result.xml).toContain("<instanceID>uuid:v3</instanceID>");
    expect(result.xml).toContain("<deprecatedID>uuid:v2</deprecatedID>");
    expect(result.xml).not.toContain("uuid:v1");
  });

  it("retira filas y edita campos con nombres de grupo cualquiera (no depende de un formulario)", () => {
    const other = `<form><visita><hijo><id>a</id></hijo><hijo><id>b</id></hijo><hijo><id>c</id></hijo></visita><total>3</total></form>`;
    const result = applyXmlEdits(other, { total: "2", "visita/hijo[3]/id": "z" }, undefined, { path: "visita/hijo", indices: [2] });
    expect(result.removedRows).toEqual(["<hijo><id>b</id></hijo>"]);
    expect(result.xml).toBe(`<form><visita><hijo><id>a</id></hijo><hijo><id>z</id></hijo></visita><total>2</total></form>`);
  });

  it("agrega deprecatedID al editar", () => {
    const result = applyXmlEdits(xml, { "g/r[1]/nom": "Z" }, "uuid:new");
    expect(result.xml).toContain("<instanceID>uuid:new</instanceID><deprecatedID>uuid:old</deprecatedID>");
  });
});
