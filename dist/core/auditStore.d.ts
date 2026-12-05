import type { AuditSnapshotBatch } from "../types.js";
export declare class AuditStore {
    private readonly stateDir;
    private readonly batchesDir;
    constructor(stateDir: string);
    createBatchId(): string;
    saveBatch(batch: AuditSnapshotBatch): Promise<AuditSnapshotBatch>;
    getBatch(batchId: string): Promise<AuditSnapshotBatch | undefined>;
    listBatchesForSubmission(projectUid: string, submissionId: string): Promise<AuditSnapshotBatch[]>;
    listBatchesForProject(projectUid: string): Promise<AuditSnapshotBatch[]>;
    private listAllBatches;
}
