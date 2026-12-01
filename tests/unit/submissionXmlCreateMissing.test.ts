import { describe, expect, it } from "vitest";

import { applyXmlEdits } from "../../src/utils/submissionXml.js";

const xml =
  '<data id="x"><g_ident><idficha>1</idficha></g_ident><g_capital><g_mcs1/></g_capital><g_cierre><obs>a</obs></g_cierre>' +
  "<meta><instanceID>uuid:old</instanceID></meta></data>";

describe("applyXmlEdits createMissing", () => {
  it("por defecto reporta el campo ausente", () => {
    const result = applyXmlEdits(xml, { "g_capital/g_mcs1/mcs_1_1": "si" });
    expect(result.missing).toEqual(["g_capital/g_mcs1/mcs_1_1"]);
  });

  it("crea campos y grupos que faltan sin duplicar el grupo nuevo", () => {
    const result = applyXmlEdits(
      xml,
      {
        "g_capital/g_mcs1/mcs_1_1": "si",
        "g_capital/g_mcs1/mcs_1_2": "no",
        "g_capital/g_mcs2/mcs_2_1": "hogar",
        "g_capital/g_mcs2/mcs_2_2": "cuenta_propia",
        "g_cierre/obs": "b",
        "g_cierre/resultado": "completa",
      },
      "uuid:new",
      undefined,
      undefined,
      { createMissing: true },
    );
    expect(result.missing).toEqual([]);
    expect(result.xml).toContain("<g_mcs1><mcs_1_1>si</mcs_1_1><mcs_1_2>no</mcs_1_2></g_mcs1>");
    expect(result.xml.match(/<g_mcs2>/gu)).toHaveLength(1);
    expect(result.xml).toContain("<g_mcs2><mcs_2_1>hogar</mcs_2_1><mcs_2_2>cuenta_propia</mcs_2_2></g_mcs2>");
    expect(result.xml).toContain("<obs>b</obs><resultado>completa</resultado></g_cierre>");
    expect(result.xml).toContain("<deprecatedID>uuid:old</deprecatedID>");
  });

  const withRepeats =
    '<data id="x"><g_miembros><r_miembro><key>a</key><g_mcs6><r_ocup><ocup_trabajo>si</ocup_trabajo></r_ocup></g_mcs6></r_miembro>' +
    "<r_miembro><key>b</key></r_miembro></g_miembros><meta><instanceID>uuid:old</instanceID></meta></data>";

  it("crea un grupo y una repetición anidada dentro de la fila indicada, sin tocar las demás", () => {
    const result = applyXmlEdits(
      withRepeats,
      {
        "g_miembros/r_miembro[2]/g_mcs6/r_ocup_count": "2",
        "g_miembros/r_miembro[2]/g_mcs6/r_ocup[1]/ocup_trabajo": "no",
        "g_miembros/r_miembro[2]/g_mcs6/r_ocup[1]/ocup_condicion": "inactivo",
      },
      "uuid:new",
      undefined,
      undefined,
      { createMissing: true },
    );
    expect(result.missing).toEqual([]);
    expect(result.xml).toContain(
      "<key>b</key><g_mcs6><r_ocup_count>2</r_ocup_count><r_ocup><ocup_trabajo>no</ocup_trabajo><ocup_condicion>inactivo</ocup_condicion></r_ocup></g_mcs6></r_miembro>",
    );
    // la fila 1 queda intacta
    expect(result.xml).toContain("<key>a</key><g_mcs6><r_ocup><ocup_trabajo>si</ocup_trabajo></r_ocup></g_mcs6></r_miembro>");
    expect(result.xml.match(/<r_ocup>/gu)).toHaveLength(2);
  });

  it("sin createMissing sigue reportando como ausente el grupo de una fila", () => {
    const result = applyXmlEdits(withRepeats, { "g_miembros/r_miembro[2]/g_mcs6/r_ocup_count": "2" });
    expect(result.missing).toEqual(["g_miembros/r_miembro[2]/g_mcs6/r_ocup_count"]);
  });
});
