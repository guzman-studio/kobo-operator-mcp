import { describe, expect, it } from "vitest";

import { applyXmlEdits } from "../../src/utils/submissionXml.js";

const XML = `<data><g><m><k>A</k><n>Ana</n></m><m><k>B</k><n>Beto</n></m></g><otro><x/></otro><meta><instanceID>uuid:1</instanceID></meta></data>`;

describe("applyXmlEdits: añadir filas", () => {
  it("inserta tras la última fila respetando el orden de campos de la existente", () => {
    const result = applyXmlEdits(XML, {}, undefined, undefined, { path: "g/m", rows: [{ n: "Carla", k: "C" }] });
    expect(result.addedRows).toBe(1);
    expect(result.xml).toContain("<m><k>B</k><n>Beto</n></m><m><k>C</k><n>Carla</n></m></g>");
  });

  it("escapa valores y respeta el orden de varias filas", () => {
    const result = applyXmlEdits(XML, {}, undefined, undefined, { path: "g/m", rows: [{ k: "C", n: "A&B" }, { k: "D", n: "<x>" }] });
    expect(result.xml).toContain("<m><k>C</k><n>A&amp;B</n></m><m><k>D</k><n>&lt;x&gt;</n></m></g>");
  });

  it("uniqueBy omite las filas que ya existen (también entre las nuevas)", () => {
    const result = applyXmlEdits(XML, {}, undefined, undefined, {
      path: "g/m",
      rows: [{ k: "A", n: "otra" }, { k: "C", n: "Carla" }, { k: "C", n: "Carla 2" }],
      uniqueBy: ["k"],
    });
    expect(result.addedRows).toBe(1);
    expect(result.skippedRows).toBe(2);
    expect(result.xml.match(/<m>/gu)).toHaveLength(3);
  });

  it("crea la primera fila de un grupo vacío y soporta subgrupos", () => {
    const result = applyXmlEdits(XML, {}, undefined, undefined, { path: "otro/fila", rows: [{ "sub/a": "1", "sub/b": "2" }] });
    expect(result.xml).toContain("<otro><x/><fila><sub><a>1</a><b>2</b></sub></fila></otro>");
  });

  it("si el contenedor no existe lo informa y no cambia nada", () => {
    const result = applyXmlEdits(XML, {}, undefined, undefined, { path: "nada/fila", rows: [{ a: "1" }] });
    expect(result.missing).toEqual(["nada/fila"]);
    expect(result.xml).toBe(XML);
  });

  it("combina con quitar filas sin pisarse", () => {
    const result = applyXmlEdits(XML, {}, undefined, { path: "g/m", indices: [2] }, { path: "g/m", rows: [{ k: "Z", n: "Zoe" }] });
    expect(result.xml).toContain("<g><m><k>A</k><n>Ana</n></m><m><k>Z</k><n>Zoe</n></m></g>");
  });
});
