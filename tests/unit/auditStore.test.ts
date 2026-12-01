import { tmpdir } from "node:os";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";

import { AuditStore } from "../../src/core/auditStore.js";

describe("AuditStore", () => {
  it("persiste y lee batches por proyecto y submission", async () => {
    const stateDir = mkdtempSync(join(tmpdir(), "kobo-audit-store-"));
    const store = new AuditStore(stateDir);
    const batchId = store.createBatchId();

    await store.saveBatch({
      batchId,
      toolName: "kobo_bulk_edit",
      projectUid: "proj-1",
      summary: "Patch de prueba",
      createdAt: "2026-04-19T10:00:00.000Z",
      entries: [
        {
          submissionId: "10",
          action: "update",
          before: { nombre: "Antes" },
          after: { nombre: "Después" },
        },
      ],
    });

    const loaded = await store.getBatch(batchId);
    const byProject = await store.listBatchesForProject("proj-1");
    const bySubmission = await store.listBatchesForSubmission("proj-1", "10");

    expect(loaded?.batchId).toBe(batchId);
    expect(byProject).toHaveLength(1);
    expect(bySubmission).toHaveLength(1);
  });
});
