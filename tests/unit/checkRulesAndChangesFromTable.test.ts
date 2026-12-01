import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { createKoboCheckRulesTool } from "../../src/tools/quality/kobo_check_rules.js";
import { createKoboChangesFromTableTool } from "../../src/tools/quality/kobo_changes_from_table.js";
import { createMockServices } from "../fixtures/mockServices.js";

const context = { sessionId: "s1" } as never;

/** Llama a la herramienta como lo hace el servidor: primero valida/aplica valores por defecto con el esquema. */
async function call<T extends { inputSchema: { parse: (input: unknown) => unknown }; handler: (input: never, context: never) => Promise<unknown> }>(
  tool: T,
  input: unknown,
) {
  return tool.handler(tool.inputSchema.parse(input) as never, context);
}

describe("kobo_check_rules", () => {
  it("revisa reglas sobre los envíos y guarda el informe completo en Excel", async () => {
    const services = createMockServices();
    const dir = mkdtempSync(join(tmpdir(), "kobo-rules-"));
    const outputPath = join(dir, "informe.xlsx");
    const tool = createKoboCheckRulesTool(services);
    const result = (await call(tool, {
      projectUid: "proj-1",
      rules: [{ id: "nombre-maria", type: "pattern", field: "nombre", pattern: "^Maria" }],
      outputPath,
    })) as { success: boolean; data: { evaluados: number; hallazgos: number; archivo: string } };
    expect(result.success).toBe(true);
    expect(result.data.evaluados).toBe(3);
    expect(result.data.hallazgos).toBe(1); // "Juan Perez"
    expect(existsSync(outputPath)).toBe(true);
  });

  it("rechaza reglas mal formadas", async () => {
    const services = createMockServices();
    const tool = createKoboCheckRulesTool(services);
    expect(() => tool.inputSchema.parse({ rules: [{ type: "pattern", field: "x" }] })).toThrow();
  });
});

describe("kobo_changes_from_table", () => {
  it("compara con Kobo, omite lo ya igual, avisa de ids inexistentes y añade condiciones previas", async () => {
    const services = createMockServices();
    const dir = mkdtempSync(join(tmpdir(), "kobo-plan-file-"));
    const filePath = join(dir, "correcciones.csv");
    writeFileSync(filePath, "_id,nombre,region\n1,Maria Garcia,Centro\n2,Maria Nueva,\n999,Fantasma,X\n");
    const tool = createKoboChangesFromTableTool(services);
    const result = (await call(tool, { projectUid: "proj-1", filePath })) as {
      success: boolean;
      data: { envios: number; camposACambiar: number; yaIguales: number; enviosNoEncontrados: string[]; cambios: Array<{ submissionId: string; changes: Record<string, string>; expect: Record<string, string> }> };
    };
    expect(result, JSON.stringify(result)).toMatchObject({ success: true });
    expect(result.data.enviosNoEncontrados).toEqual(["999"]);
    expect(result.data.yaIguales).toBe(1); // nombre de 1 ya era "Maria Garcia"
    expect(result.data.envios).toBe(2); // 1 cambia region; 2 cambia nombre
    const plan = result.data.cambios;
    const item2 = plan.find((item) => item.submissionId === "2")!;
    expect(item2.changes).toEqual({ nombre: "Maria Nueva" });
    expect(item2.expect).toEqual({ nombre: "Maria Perez" });
  });

  it("modo repetición: cada fila corrige un integrante por su clave", async () => {
    const services = createMockServices();
    Object.assign(services.apis.submissions, {
      listAllSubmissions: async () => [
        {
          _id: 10,
          "g/miembros": [
            { "g/miembros/clave": "K-1", "g/miembros/nombre": "Ana", "g/miembros/doc": "000" },
            { "g/miembros/clave": "K-2", "g/miembros/nombre": "Beto", "g/miembros/doc": "111" },
          ],
        },
      ],
    });
    const dir = mkdtempSync(join(tmpdir(), "kobo-plan-rep-"));
    const filePath = join(dir, "integrantes.csv");
    writeFileSync(filePath, "_id,clave,doc,nota\n10,K-1,1234567890123,llamar\n10,K-2,111,\n10,K-9,5,\n");
    const tool = createKoboChangesFromTableTool(services);
    const result = (await call(tool, {
      projectUid: "proj-1",
      filePath,
      repeat: { path: "g/miembros", keyField: "clave", keyColumn: "clave" },
      ignoreColumns: ["nota"],
    })) as { data: { camposACambiar: number; yaIguales: number; filasInexistentes: string[]; cambios: Array<{ changes: Record<string, string>; expect: Record<string, string> }> } };
    expect(result.data.camposACambiar).toBe(1);
    expect(result.data.yaIguales).toBe(1);
    expect(result.data.filasInexistentes).toEqual(["10: g/miembros[@clave=K-9]/doc"]);
    const plan = result.data.cambios;
    expect(plan[0]!.changes).toEqual({ "g/miembros[@clave=K-1]/doc": "1234567890123" });
    expect(plan[0]!.expect).toEqual({ "g/miembros[@clave=K-1]/doc": "000" });
  });

  it("con outputFile guarda además la lista en un archivo", async () => {
    const services = createMockServices();
    const dir = mkdtempSync(join(tmpdir(), "kobo-table-out-"));
    const filePath = join(dir, "c.csv");
    const outputFile = join(dir, "cambios.json");
    writeFileSync(filePath, "_id,nombre\n2,Otro Nombre\n");
    const tool = createKoboChangesFromTableTool(services);
    await call(tool, { projectUid: "proj-1", filePath, outputFile });
    expect(JSON.parse(readFileSync(outputFile, "utf8"))).toHaveLength(1);
  });

  it("sin cambios devuelve una lista vacía", async () => {
    const services = createMockServices();
    const dir = mkdtempSync(join(tmpdir(), "kobo-plan-nada-"));
    const filePath = join(dir, "igual.csv");
    writeFileSync(filePath, "_id,nombre\n1,Maria Garcia\n");
    const tool = createKoboChangesFromTableTool(services);
    const result = (await call(tool, { projectUid: "proj-1", filePath })) as {
      data: { envios: number; cambios: unknown[]; archivo: string | null };
    };
    expect(result.data.envios).toBe(0);
    expect(result.data.cambios).toEqual([]);
    expect(result.data.archivo).toBeNull();
  });
});
