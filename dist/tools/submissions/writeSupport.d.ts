import type { ServerServices } from "../../services.js";
import type { AuditSnapshotEntry } from "../../types.js";
/**
 * Campos `calculate` del formulario que dependen de lo que se va a editar. Kobo no los recalcula
 * al reenviar la instancia, así que se avisa al usuario. Nunca falla: sin definición, devuelve [].
 */
export declare function calculationWarnings(services: ServerServices, projectUid: string, editedPaths: string[]): Promise<string[]>;
export declare function calculationWarningText(names: string[]): string;
/** Registra un lote en la auditoría local (consultable con kobo_audit_log). Devuelve el batchId. */
export declare function recordAudit(services: ServerServices, input: {
    toolName: string;
    projectUid: string;
    summary: string;
    entries: AuditSnapshotEntry[];
    metadata?: Record<string, unknown>;
}): Promise<string>;
