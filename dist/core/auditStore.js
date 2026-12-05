import { randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
function isJsonFile(fileName) {
    return fileName.toLowerCase().endsWith(".json");
}
export class AuditStore {
    stateDir;
    batchesDir;
    constructor(stateDir) {
        this.stateDir = stateDir;
        this.batchesDir = join(stateDir, "audit-batches");
    }
    createBatchId() {
        return randomUUID();
    }
    async saveBatch(batch) {
        await mkdir(this.batchesDir, { recursive: true });
        await writeFile(join(this.batchesDir, `${batch.batchId}.json`), JSON.stringify(batch, null, 2), "utf8");
        return batch;
    }
    async getBatch(batchId) {
        try {
            const raw = await readFile(join(this.batchesDir, `${batchId}.json`), "utf8");
            return JSON.parse(raw);
        }
        catch {
            return undefined;
        }
    }
    async listBatchesForSubmission(projectUid, submissionId) {
        const batches = await this.listAllBatches();
        return batches.filter((batch) => batch.projectUid === projectUid &&
            batch.entries.some((entry) => entry.submissionId === submissionId));
    }
    async listBatchesForProject(projectUid) {
        const batches = await this.listAllBatches();
        return batches.filter((batch) => batch.projectUid === projectUid);
    }
    async listAllBatches() {
        try {
            const files = await readdir(this.batchesDir);
            const batches = await Promise.all(files
                .filter(isJsonFile)
                .map(async (fileName) => {
                const raw = await readFile(join(this.batchesDir, fileName), "utf8");
                return JSON.parse(raw);
            }));
            return batches.sort((left, right) => right.createdAt.localeCompare(left.createdAt));
        }
        catch {
            return [];
        }
    }
}
//# sourceMappingURL=auditStore.js.map