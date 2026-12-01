import { describe, expect, it } from "vitest";

import { buildNewInstanceXml } from "../../src/utils/submissionXml.js";

const base = {
  rootName: "abc",
  formId: "abc",
  version: "v1",
  formhubUuid: "u-1",
  instanceId: "uuid:new",
};

describe("buildNewInstanceXml", () => {
  it("arma grupos, escapa texto y agrega formhub y meta", () => {
    const xml = buildNewInstanceXml({
      ...base,
      values: { "g_ident/idficha": "4865176", "g_capital/g_mcs1/mcs_1_1": "si", "g_cierre/obs": "a & b < c" },
    });
    expect(xml).toContain('<abc id="abc" version="v1">');
    expect(xml).toContain("<formhub><uuid>u-1</uuid></formhub>");
    expect(xml).toContain("<g_ident><idficha>4865176</idficha></g_ident>");
    expect(xml).toContain("<g_capital><g_mcs1><mcs_1_1>si</mcs_1_1></g_mcs1></g_capital>");
    expect(xml).toContain("<obs>a &amp; b &lt; c</obs>");
    expect(xml).toContain("<meta><instanceID>uuid:new</instanceID></meta></abc>");
  });

  it("rechaza rutas inválidas y choques campo/grupo", () => {
    expect(() => buildNewInstanceXml({ ...base, values: { "a/<x>": "1" } })).toThrow();
    expect(() => buildNewInstanceXml({ ...base, values: { "a/b": "1", "a/b/c": "2" } })).toThrow();
    expect(() => buildNewInstanceXml({ ...base, values: { "a/b/c": "2", "a/b": "1" } })).toThrow();
  });
});
