import {
  buildDataDictionaryEntries,
  dataDictionaryToCsv,
  dataDictionaryToMarkdown,
} from "../../src/utils/projectSchemaDictionary.js";

describe("projectSchemaDictionary", () => {
  const schema = {
    projectUid: "proj-1",
    projectName: "Registro MEAL",
    settings: {},
    fields: [
      {
        name: "nombre",
        label: "Nombre",
        type: "text",
        isRequired: true,
        hint: "Nombre completo",
      },
      {
        name: "region",
        label: "Región",
        type: "select_one region",
        options: [
          { name: "norte", label: "Norte" },
          { name: "sur", label: "Sur" },
        ],
      },
    ],
    groups: [],
    repeats: [],
    choices: {},
    metadata: {
      totalQuestions: 2,
      languages: ["Spanish"],
    },
  } as any;

  it("arma entradas de diccionario y formatos exportables", () => {
    const entries = buildDataDictionaryEntries(schema);
    const markdown = dataDictionaryToMarkdown(schema, entries);
    const csv = dataDictionaryToCsv(entries).toString("utf8");

    expect(entries).toHaveLength(2);
    expect(entries[0]?.required).toBe(true);
    expect(markdown).toContain("Diccionario de datos");
    expect(csv).toContain("name,label,type");
    expect(csv).toContain("region");
  });
});
