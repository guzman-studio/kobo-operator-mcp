import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it, vi } from "vitest";

import { createKoboApplyChangesTool } from "../../src/tools/submissions/kobo_apply_changes.js";
import { createMockServices } from "../fixtures/mockServices.js";

describe("kobo_apply_changes", () => {
  it("aplica, omite lo ya aplicado (reanudación), respeta condiciones previas, respalda y audita", async () => {
    const services = createMockServices();
    const dir = mkdtempSync(join(tmpdir(), "kobo-plan-"));
    const state: Record<string, string> = { "7": "viejo", "8": "nuevo", "9": "cambiado-por-otro" };
    const submitted: string[] = [];
    Object.assign(services.apis.submissions, {
      getBackupDir: () => dir,
      getSubmission: vi.fn(async (_p: string, id: string) => ({
        _id: Number(id),
        "g/campo": state[id],
        _validation_status: { uid: "validation_status_on_hold" },
      })),
      getSubmissionXml: vi.fn(
        async (_p: string, id: string) =>
          `<data><g><campo>${state[id]}</campo></g><meta><instanceID>uuid:i${id}</instanceID></meta></data>`,
      ),
      submitEditedInstance: vi.fn(async (_p: string, xml: string) => {
        const id = /uuid:i(\d+)<\/deprecatedID>/u.exec(xml)?.[1] ?? "";
        state[id] = /<campo>([^<]*)<\/campo>/u.exec(xml)?.[1] ?? "";
        submitted.push(id);
      }),
      setValidationStatus: vi.fn(async () => ({})),
    });

    const planFile = join(dir, "plan.json");
    writeFileSync(
      planFile,
      JSON.stringify([
        { submissionId: "7", changes: { "g/campo": "nuevo" }, expect: { "g/campo": "viejo" } },
        { submissionId: "8", changes: { "g/campo": "nuevo" } },
        { submissionId: "9", changes: { "g/campo": "nuevo" }, expect: { "g/campo": "viejo" } },
      ]),
    );

    const tool = createKoboApplyChangesTool(services);
    const context = { sessionId: "s1" } as never;
    const input = { projectUid: "proj-1", file: planFile, stopOnError: false };
    const preview = (await tool.handler(input as never, context)) as { requiresConfirmation?: { token: string } };
    const result = (await tool.handler({ ...input, confirmationToken: preview.requiresConfirmation!.token } as never, context)) as {
      success: boolean;
      data: { aplicados: number; fallidos: Array<{ submissionId: string; error?: string }>; auditoria: string | null };
    };

    expect(submitted).toEqual(["7"]); // el 8 ya tenía el valor; el 9 tenía otro valor distinto al esperado
    expect(state).toEqual({ "7": "nuevo", "8": "nuevo", "9": "cambiado-por-otro" });
    expect(result.data.aplicados).toBe(2); // 7 aplicado + 8 sin cambios
    expect(result.data.fallidos).toHaveLength(1);
    expect(result.data.fallidos[0]!.error).toContain("conflicto");
    expect(result.data.auditoria).toBeTruthy();
    expect(readdirSync(dir).filter((f) => f.startsWith("respaldo-antes-editar-7-"))).toHaveLength(1);
    expect(existsSync(`${planFile}.resultados.json`)).toBe(true);
    expect(JSON.parse(readFileSync(`${planFile}.resultados.json`, "utf8"))).toHaveLength(3);
  });

  it("acepta la lista de cambios directamente, sin archivo, y devuelve los resultados en la respuesta", async () => {
    const services = createMockServices();
    const dir = mkdtempSync(join(tmpdir(), "kobo-inline-"));
    const state: Record<string, string> = { "1": "a" };
    Object.assign(services.apis.submissions, {
      getBackupDir: () => dir,
      getSubmission: vi.fn(async (_p: string, id: string) => ({ _id: Number(id), "g/campo": state[id] })),
      getSubmissionXml: vi.fn(async (_p: string, id: string) => `<data><g><campo>${state[id]}</campo></g><meta><instanceID>uuid:i${id}</instanceID></meta></data>`),
      submitEditedInstance: vi.fn(async (_p: string, xml: string) => {
        state["1"] = /<campo>([^<]*)<\/campo>/u.exec(xml)?.[1] ?? "";
      }),
      setValidationStatus: vi.fn(async () => ({})),
    });
    const tool = createKoboApplyChangesTool(services);
    const context = { sessionId: "s2" } as never;
    const input = tool.inputSchema.parse({ projectUid: "proj-1", changes: [{ submissionId: 1, changes: { "g/campo": "b" } }] });
    const preview = (await tool.handler(input, context)) as { requiresConfirmation?: { token: string } };
    const result = (await tool.handler({ ...input, confirmationToken: preview.requiresConfirmation!.token }, context)) as {
      success: boolean;
      data: { aplicados: number; registro: string | null; resultados?: Array<{ submissionId: string; ok: boolean }> };
    };
    expect(result.success).toBe(true);
    expect(state["1"]).toBe("b");
    expect(result.data.registro).toBeNull();
    expect(result.data.resultados).toEqual([expect.objectContaining({ submissionId: "1", ok: true })]);
  });

  it("sin lista ni archivo explica qué falta", async () => {
    const services = createMockServices();
    const tool = createKoboApplyChangesTool(services);
    const result = (await tool.handler(tool.inputSchema.parse({ projectUid: "proj-1" }), { sessionId: "s3" } as never)) as { success: boolean; message: string };
    expect(result.success).toBe(false);
    expect(result.message).toContain("`changes`");
  });
});
