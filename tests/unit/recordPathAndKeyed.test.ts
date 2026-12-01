import { describe, expect, it } from "vitest";

import { expandPath, getRecordValue, parsePath, repeatLength } from "../../src/utils/recordPath.js";
import { applyXmlEdits } from "../../src/utils/submissionXml.js";

const record = {
  "g/id": "F1",
  "g/miembros": [
    { "g/miembros/clave": "A-1", "g/miembros/nombre": "Ana", "g/miembros/sub": [{ "g/miembros/sub/t": "x" }] },
    { "g/miembros/clave": "A-2", "g/miembros/nombre": "Beto" },
  ],
};

describe("recordPath", () => {
  it("lee valores simples, por posición y por clave", () => {
    expect(getRecordValue(record, "g/id")).toBe("F1");
    expect(getRecordValue(record, "g/miembros[2]/nombre")).toBe("Beto");
    expect(getRecordValue(record, "g/miembros[@clave=A-1]/nombre")).toBe("Ana");
    expect(getRecordValue(record, "g/miembros[@clave=NO]/nombre")).toBeUndefined();
    expect(getRecordValue(record, "g/miembros[9]/nombre")).toBeUndefined();
  });
  it("expande [*] a todas las filas", () => {
    expect(expandPath(record, "g/miembros[*]/nombre")).toEqual([
      { path: "g/miembros[1]/nombre", value: "Ana" },
      { path: "g/miembros[2]/nombre", value: "Beto" },
    ]);
    expect(repeatLength(record, "g/miembros")).toBe(2);
  });
  it("interpreta la sintaxis de segmentos", () => {
    expect(parsePath("a/b[@k=v]/c")[1]).toEqual({ name: "b", key: { field: "k", value: "v" } });
  });
});

describe("applyXmlEdits por clave de repetición", () => {
  const xml =
    "<d><m><clave>A-1</clave><nom>Ana</nom></m><m><clave>A-2</clave><nom>Beto</nom></m><meta><instanceID>u</instanceID></meta></d>";
  it("edita la fila elegida por su clave aunque cambie la posición", () => {
    const out = applyXmlEdits(xml, { "m[@clave=A-2]/nom": "Bruno" });
    expect(out.missing).toEqual([]);
    expect(out.xml).toContain("<nom>Ana</nom>");
    expect(out.xml).toContain("<nom>Bruno</nom>");
  });
  it("si la clave no existe o es ambigua no edita nada y lo informa", () => {
    expect(applyXmlEdits(xml, { "m[@clave=ZZ]/nom": "x" }).missing).toEqual(["m[@clave=ZZ]/nom"]);
    const dup = "<d><m><clave>A</clave><nom>1</nom></m><m><clave>A</clave><nom>2</nom></m></d>";
    expect(applyXmlEdits(dup, { "m[@clave=A]/nom": "x" }).missing).toHaveLength(1);
  });
  it("la clave sigue funcionando tras retirar otra fila en el mismo envío", () => {
    const out = applyXmlEdits(xml, { "m[@clave=A-2]/nom": "Z" }, undefined, { path: "m", indices: [1] });
    expect(out.xml).toContain("<nom>Z</nom>");
    expect(out.xml).not.toContain("Ana");
  });
});
