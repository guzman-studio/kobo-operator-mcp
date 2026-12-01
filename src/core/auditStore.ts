import { randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import type { AuditSnapshotBatch } from "../types.js";

function isJsonFile(fileName: string): boolean {
  return fileName.toLowerCase().endsWith(".json");
}

export class AuditStore {
  private readonly batchesDir: string;

  public constructor(private readonly stateDir: string) {
    this.batchesDir = join(stateDir, "audit-batches");
  }

  public createBatchId(): string {
    return randomUUID();
  }

  public async saveBatch(batch: AuditSnapshotBatch): Promise<AuditSnapshotBatch> {
    await mkdir(this.batchesDir, { recursive: true });
    await writeFile(
      join(this.batchesDir, `${batch.batchId}.json`),
      JSON.stringify(batch, null, 2),
      "utf8",
    );
    return batch;
  }

  public async getBatch(batchId: string): Promise<AuditSnapshotBatch | undefined> {
    try {
      const raw = await readFile(join(this.batchesDir, `${batchId}.json`), "utf8");
      return JSON.parse(raw) as AuditSnapshotBatch;
    } catch {
      return undefined;
    }
  }

  public async listBatchesForSubmission(
    projectUid: string,
    submissionId: string,
  ): Promise<AuditSnapshotBatch[]> {
    const batches = await this.listAllBatches();
    return batches.filter(
      (batch) =>
        batch.projectUid === projectUid &&
        batch.entries.some((entry) => entry.submissionId === submissionId),
    );
  }

  public async listBatchesForProject(projectUid: string): Promise<AuditSnapshotBatch[]> {
    const batches = await this.listAllBatches();
    return batches.filter((batch) => batch.projectUid === projectUid);
  }

  private async listAllBatches(): Promise<AuditSnapshotBatch[]> {
    try {
      const files = await readdir(this.batchesDir);
      const batches = await Promise.all(
        files
          .filter(isJsonFile)
          .map(async (fileName) => {
            const raw = await readFile(join(this.batchesDir, fileName), "utf8");
            return JSON.parse(raw) as AuditSnapshotBatch;
          }),
      );

      return batches.sort((left, right) => right.createdAt.localeCompare(left.createdAt));
    } catch {
      return [];
    }
  }
}
