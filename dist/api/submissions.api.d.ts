import type { DuplicateSubmissionGroup, KoboValidationStatus, KoboSubmission, SubmissionQueryInput, SubmissionUpsertResult } from "../types.js";
import type { KoboApiClient } from "./client.js";
import { ProjectsApi } from "./projects.api.js";
export declare const KOBO_VALIDATION_UID: Record<"approved" | "rejected" | "pending" | "not_approved", string>;
/** Opciones de la escritura por OpenRosa. */
export interface OpenRosaEditOptions {
    /** Guarda el XML anterior en KOBO_BACKUP_DIR (por defecto sí). */
    backup?: boolean;
    /** Restaura el estado de validación que tenía el envío (por defecto sí; Kobo lo borra al reenviar). */
    preserveValidation?: boolean;
    files?: Array<{
        name: string;
        data: Buffer;
        mimeType: string;
    }>;
}
export interface OpenRosaEditResult {
    submission: KoboSubmission;
    backupPath?: string;
    restoredStatus?: string;
    instanceId: string;
}
export interface BulkMutationResult {
    succeeded: string[];
    failed: Array<{
        id: string;
        error: string;
    }>;
}
export interface SubmissionListParams extends SubmissionQueryInput {
    validationStatus?: KoboValidationStatus | "all";
}
interface PaginatedSubmissionsResponse {
    count: number;
    results: KoboSubmission[];
}
export declare class SubmissionsApi {
    private readonly client;
    private readonly fetchImpl;
    private readonly projectsApi;
    constructor(client: KoboApiClient, projectsApi?: ProjectsApi, fetchImpl?: typeof fetch);
    listSubmissions(projectUid: string, params?: SubmissionListParams): Promise<PaginatedSubmissionsResponse>;
    listAllSubmissions(projectUid: string, params?: SubmissionListParams): Promise<KoboSubmission[]>;
    getSubmission(projectUid: string, submissionId: string, options?: {
        skipCache?: boolean;
    }): Promise<KoboSubmission>;
    createSubmission(projectUid: string, record: Record<string, unknown>): Promise<KoboSubmission | Record<string, unknown>>;
    /**
     * Crea un envío nuevo reenviando una instancia XML por OpenRosa SIN exigir los campos obligatorios.
     * `record`: ruta completa del campo (p. ej. "g_ident/idficha") → valor. Solo para registros que se
     * levantaron en papel y no tienen todas las respuestas; el llamador debe marcarlos como incompletos.
     */
    createIncompleteViaXml(projectUid: string, record: Record<string, unknown>): Promise<{
        submission?: KoboSubmission;
        instanceId: string;
        xml: string;
    }>;
    /** Marca de tiempo hasta la cual el PATCH de datos se considera averiado para un proyecto. */
    private readonly patchBrokenUntil;
    /** Carpeta de respaldos configurada (KOBO_BACKUP_DIR). */
    getBackupDir(): string;
    private mustUseOpenRosa;
    /** Errores del servidor que justifican reintentar la escritura por OpenRosa. */
    private canFallbackWrite;
    /**
     * Escribe campos de un envío reenviando su instancia por OpenRosa (el mecanismo de Enketo): conserva el
     * `_id`, acepta rutas con posición de repetición (`grupo/rep[2]/campo`), respalda el XML anterior y
     * restaura el estado de validación. Los campos `calculate` NO se recalculan (ver utils/calculations).
     */
    editViaOpenRosa(projectUid: string, submissionId: string, changes: Record<string, unknown>, options?: OpenRosaEditOptions): Promise<OpenRosaEditResult>;
    /**
     * Edita campos de un envío. Con KOBO_WRITE_ROUTE=auto prueba el PATCH de la API y, si Kobo responde con
     * error de servidor, usa OpenRosa (y lo recuerda 10 minutos para no repetir el intento fallido).
     */
    editSubmission(projectUid: string, submissionId: string, changes: Record<string, unknown>): Promise<KoboSubmission>;
    deleteSubmission(projectUid: string, submissionId: string): Promise<void>;
    duplicateSubmission(projectUid: string, submissionId: string, overrides?: Record<string, unknown>): Promise<KoboSubmission | Record<string, unknown>>;
    upsertSubmission(projectUid: string, record: Record<string, unknown>, matchBy: string[]): Promise<SubmissionUpsertResult>;
    bulkEdit(projectUid: string, filter: Record<string, unknown>, changes: Record<string, unknown>): Promise<{
        updated: number;
        failed: number;
        failures: string[];
    }>;
    bulkDelete(projectUid: string, filter: Record<string, unknown>): Promise<{
        deleted: number;
        failed: number;
        failures: string[];
    }>;
    bulkCreate(projectUid: string, records: Array<Record<string, unknown>>): Promise<{
        created: number;
        failed: number;
        failures: string[];
        results: Array<KoboSubmission | Record<string, unknown>>;
    }>;
    bulkUpsert(projectUid: string, records: Array<Record<string, unknown>>, matchBy: string[]): Promise<{
        created: number;
        updated: number;
        ambiguous: number;
        failed: number;
        failures: string[];
        results: SubmissionUpsertResult[];
    }>;
    detectDuplicateGroups(projectUid: string, params: SubmissionListParams, matchBy: string[]): Promise<DuplicateSubmissionGroup[]>;
    mergeDuplicateSubmissions(projectUid: string, primarySubmissionId: string, secondarySubmissionIds: string[], strategy: "fill_blanks_only" | "source_wins"): Promise<{
        primaryBefore: KoboSubmission;
        primaryAfter: KoboSubmission;
        deletedSubmissions: KoboSubmission[];
        appliedChanges: Record<string, unknown>;
    }>;
    setValidationStatus(projectUid: string, submissionId: string, status: "approved" | "rejected" | "pending" | "not_approved"): Promise<KoboSubmission>;
    /**
     * Cambia el estado de validación de miles de registros con llamadas masivas
     * (`data/validation_statuses/`). Si un lote falla, reintenta uno a uno para aislar el error.
     */
    bulkSetValidationStatus(projectUid: string, submissionIds: string[], status: "approved" | "rejected" | "pending" | "not_approved", chunkSize?: number): Promise<BulkMutationResult>;
    /**
     * Aplica el mismo parche a muchos registros con `data/bulk/`. Para parches distintos por
     * registro, el llamador agrupa antes por contenido idéntico.
     */
    bulkPatchData(projectUid: string, submissionIds: string[], data: Record<string, unknown>, chunkSize?: number): Promise<BulkMutationResult>;
    /** Instancia XML original del envío (la que se reenvía al editar con adjuntos). */
    getSubmissionXml(projectUid: string, submissionId: string): Promise<string>;
    downloadFile(url: string): Promise<Buffer>;
    /**
     * Reenvía la instancia editada por OpenRosa (con `deprecatedID`) y los archivos nuevos. Es el mismo
     * mecanismo que usa Enketo al editar: conserva el `_id` y añade los adjuntos al envío.
     */
    submitEditedInstance(projectUid: string, xml: string, files: Array<{
        name: string;
        data: Buffer;
        mimeType: string;
    }>): Promise<void>;
    bulkDeleteByIds(projectUid: string, submissionIds: string[], chunkSize?: number): Promise<BulkMutationResult>;
    private shouldFallbackToOpenRosa;
    private buildMatchFilters;
    private createSubmissionViaOpenRosa;
    private buildOpenRosaSubmission;
    private renderSubmissionTree;
    private resolveFieldValue;
    private waitForCreatedSubmission;
}
export {};
