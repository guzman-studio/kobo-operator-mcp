import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it, vi } from "vitest";

import { createKoboRestoreFromBackupTool } from "../../src/tools/submissions/kobo_restore_from_backup.js";
import { createMockServices } from "../fixtures/mockServices.js";

const BACKUP_XML =
  "<data><campo>original</campo><meta><instanceID>uuid:respaldado</instanceID><rootUuid>uuid:raiz</rootUuid></meta></data>";
const LIVE_XML = "<data><campo>editado</campo><meta><instanceID>uuid:vigente</instanceID></meta></data>";

function setup(existing: boolean) {
  const services = createMockServices();
  const dir = mkdtempSync(join(tmpdir(), "kobo-restore-"));
  const submitted: Array<{ xml: string; files: Array<{ name: string }> }> = [];
  const setStatus = vi.fn(async () => ({}));
  Object.assign(services.apis.submissions, {
    getBackupDir: () => dir,
    getSubmission: vi.fn(async () => {
      if (!existing) {
        throw new Error("no existe");
      }
      return { _id: 5, _validation_status: { uid: "validation_status_approved" } };
    }),
    getSubmissionXml: vi.fn(async () => LIVE_XML),
    submitEditedInstance: vi.fn(async (_p: string, xml: string, files: Array<{ name: string }>) => {
      submitted.push({ xml, files });
    }),
    setValidationStatus: setStatus,
    listSubmissions: vi.fn(async () => ({ count: 1, results: [{ _id: 99 }] })),
  });
  const tool = createKoboRestoreFromBackupTool(services);
  const context = { sessionId: "s1" } as never;
  return { tool, context, dir, submitted, setStatus };
}

async function run(tool: ReturnType<typeof createKoboRestoreFromBackupTool>, context: never, input: Record<string, unknown>) {
  const preview = (await tool.handler({ projectUid: "proj-1", ...input } as never, context)) as {
    requiresConfirmation?: { token: string };
  };
  expect(preview.requiresConfirmation?.token).toBeTruthy();
  return (await tool.handler(
    { projectUid: "proj-1", ...input, confirmationToken: preview.requiresConfirmation!.token } as never,
    context,
  )) as { success: boolean; message: string; data: { submissionId: string } };
}

describe("kobo_restore_from_backup", () => {
  it("deshace una edición: reenvía el XML respaldado encadenado al instanceID vigente y conserva la validación", async () => {
    const { tool, context, dir, submitted, setStatus } = setup(true);
    writeFileSync(join(dir, "respaldo-antes-editar-5-1700000000000.xml"), BACKUP_XML);
    const result = await run(tool, context, { submissionId: 5 });
    expect(result.success).toBe(true);
    expect(submitted).toHaveLength(1);
    expect(submitted[0]!.xml).toContain("<campo>original</campo>");
    expect(submitted[0]!.xml).toContain("<deprecatedID>uuid:vigente</deprecatedID>");
    expect(setStatus).toHaveBeenCalledWith("proj-1", "5", "approved");
  });

  it("recrea un envío eliminado con sus adjuntos y sin deprecatedID ni rootUuid", async () => {
    const { tool, context, dir, submitted } = setup(false);
    const root = join(dir, "eliminados-1");
    mkdirSync(join(root, "xml"), { recursive: true });
    mkdirSync(join(root, "adjuntos", "5"), { recursive: true });
    writeFileSync(join(root, "xml", "5.xml"), BACKUP_XML);
    writeFileSync(join(root, "adjuntos", "5", "foto.jpg"), "binario");
    const result = await run(tool, context, { submissionId: "5" });
    expect(result.success).toBe(true);
    expect(result.data.submissionId).toBe("99");
    expect(submitted[0]!.files.map((f) => f.name)).toEqual(["foto.jpg"]);
    expect(submitted[0]!.xml).not.toContain("deprecatedID");
    expect(submitted[0]!.xml).not.toContain("rootUuid");
  });

  it("si no hay respaldo, avisa con claridad", async () => {
    const { tool, context } = setup(true);
    const result = (await tool.handler({ projectUid: "proj-1", submissionId: 12345 } as never, context)) as { success: boolean; message: string };
    expect(result.success).toBe(false);
    expect(result.message).toContain("No encontré un respaldo");
  });
});
