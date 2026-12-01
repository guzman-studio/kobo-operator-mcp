import * as XLSX from "xlsx";

import {
  analyzeBulkRecords,
  createTemplateWorkbook,
  parseTabularRecords,
} from "../../src/utils/bulkSubmissions.js";
import type { ProjectSchema } from "../../src/types.js";

describe("bulkSubmissions", () => {
  const schema: ProjectSchema = {
    projectUid: "proj-1",
    projectName: "Registro",
    settings: {},
    fields: [
      {
        name: "nombre",
        label: "Nombre",
        type: "text",
        required: "true",
        isRequired: true,
      },
      {
        name: "tiene_hijos",
        label: "¿Tiene hijos?",
        type: "select_one yes_no",
        choiceList: "yes_no",
        options: [
          { name: "yes", label: "Sí" },
          { name: "no", label: "No" },
        ],
      },
    ],
    groups: [],
    repeats: [],
    choices: {
      yes_no: [
        { name: "yes", label: "Sí" },
        { name: "no", label: "No" },
      ],
    },
    metadata: {
      totalQuestions: 2,
      languages: ["Spanish"],
    },
  };

  it("normaliza labels y detecta faltantes obligatorios", () => {
    const analysis = analyzeBulkRecords(
      schema,
      {
        sourceFormat: "json",
        columns: ["Nombre", "¿Tiene hijos?"],
        rows: [
          { Nombre: "Eladio", "¿Tiene hijos?": "Sí" },
          { Nombre: "", "¿Tiene hijos?": "No" },
        ],
      },
      "registros.json",
      Buffer.from("[]"),
    );

    expect(analysis.records[0]).toEqual({
      nombre: "Eladio",
      tiene_hijos: "yes",
    });
    expect(analysis.errors.some((issue) => issue.field === "nombre")).toBe(true);
  });

  const schemaWithRepeat: ProjectSchema = {
    projectUid: "proj-repeat",
    projectName: "Hogar y Miembros",
    settings: {},
    fields: [
      {
        name: "jefe_hogar",
        label: "Jefe de hogar",
        type: "text",
        required: "true",
        isRequired: true,
      },
      {
        name: "miembro_nombre",
        label: "Nombre miembro",
        type: "text",
        repeatPath: ["r_miembro"],
        required: "true",
        isRequired: true,
      },
      {
        name: "miembro_sexo",
        label: "Sexo",
        type: "select_one sexo",
        repeatPath: ["r_miembro"],
        choiceList: "sexo",
        options: [
          { name: "f", label: "Femenino" },
          { name: "m", label: "Masculino" },
        ],
      },
    ],
    groups: [],
    repeats: [
      {
        name: "r_miembro",
        label: "Integrantes",
        path: ["r_miembro"],
      },
    ],
    choices: {
      sexo: [
        { name: "f", label: "Femenino" },
        { name: "m", label: "Masculino" },
      ],
    },
    metadata: {
      totalQuestions: 3,
      totalRepeats: 1,
      languages: ["Spanish"],
    },
  };

  it("procesa repeat groups anidados en JSON y normaliza opciones hijas", () => {
    const payload = [
      {
        jefe_hogar: "Carlos",
        r_miembro: [
          { "Nombre miembro": "Ana", Sexo: "Femenino" },
          { miembro_nombre: "Luis", miembro_sexo: "Masculino" },
        ],
      },
    ];
    const buffer = Buffer.from(JSON.stringify(payload), "utf8");
    const parsed = parseTabularRecords(buffer, "hogares.json", "application/json");
    const analysis = analyzeBulkRecords(schemaWithRepeat, parsed, "hogares.json", buffer);

    expect(analysis.errors).toHaveLength(0);
    expect(analysis.mappedColumns).toContain("r_miembro");
    expect(analysis.records[0]).toEqual({
      jefe_hogar: "Carlos",
      r_miembro: [
        { miembro_nombre: "Ana", miembro_sexo: "f" },
        { miembro_nombre: "Luis", miembro_sexo: "m" },
      ],
    });
  });

  it("vincula hojas de repeat groups en XLSX multi-hoja usando _index y _parent_index", () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet([
        { _index: 1, "Jefe de hogar": "María" },
        { _index: 2, "Jefe de hogar": "Pedro" },
      ]),
      "data",
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet([
        { _parent_index: 1, "Nombre miembro": "Sofía", Sexo: "Femenino" },
        { _parent_index: 1, "Nombre miembro": "Mateo", Sexo: "Masculino" },
        { _parent_index: 2, "Nombre miembro": "Lucía", Sexo: "Femenino" },
      ]),
      "r_miembro",
    );
    const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;

    const parsed = parseTabularRecords(
      buffer,
      "multihoja.xlsx",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    const analysis = analyzeBulkRecords(schemaWithRepeat, parsed, "multihoja.xlsx", buffer);

    expect(analysis.errors).toHaveLength(0);
    expect(analysis.records[0]).toEqual({
      jefe_hogar: "María",
      r_miembro: [
        { miembro_nombre: "Sofía", miembro_sexo: "f" },
        { miembro_nombre: "Mateo", miembro_sexo: "m" },
      ],
    });
    expect(analysis.records[1]).toEqual({
      jefe_hogar: "Pedro",
      r_miembro: [{ miembro_nombre: "Lucía", miembro_sexo: "f" }],
    });
  });

  it("genera plantilla XLSX con hoja separada para repeat groups y columnas _index/_parent_index", () => {
    const buffer = createTemplateWorkbook(schemaWithRepeat);
    const wb = XLSX.read(buffer, { type: "buffer" });

    expect(wb.SheetNames).toEqual(["data_template", "r_miembro", "instructions"]);
    const mainHeaders = XLSX.utils.sheet_to_json<string[]>(wb.Sheets.data_template!, { header: 1 })[0];
    const repeatHeaders = XLSX.utils.sheet_to_json<string[]>(wb.Sheets.r_miembro!, { header: 1 })[0];

    expect(mainHeaders).toEqual(["_index", "jefe_hogar"]);
    expect(repeatHeaders).toEqual(["_parent_index", "miembro_nombre", "miembro_sexo"]);
  });
});
