import type { ServerServices } from "../../services.js";
import type { AuditSnapshotEntry } from "../../types.js";
import { findDependentCalculations, type CalculationRow } from "../../utils/calculations.js";

/**
 * Campos `calculate` del formulario que dependen de lo que se va a editar. Kobo no los recalcula
 * al reenviar la instancia, así que se avisa al usuario. Nunca falla: sin definición, devuelve [].
 */
export async function calculationWarnings(
  services: ServerServices,
  projectUid: string,
  editedPaths: string[],
): Promise<string[]> {
  if (editedPaths.length === 0) {
    return [];
  }
  try {
    const definition = await services.apis.forms.getFormDefinition(projectUid);
    const survey = ((definition.content as { survey?: CalculationRow[] }).survey ?? []) as CalculationRow[];
    return findDependentCalculations(survey, editedPaths);
  } catch {
    return [];
  }
}

export function calculationWarningText(names: string[]): string {
  return names.length > 0
    ? `\nAviso: Kobo no recalcula al reenviar estos campos calculados, que dependen de lo editado: ${names.join(", ")}. Revísalos o corrígelos junto.`
    : "";
}

/** Registra un lote en la auditoría local (consultable con kobo_audit_log). Devuelve el batchId. */
export async function recordAudit(
  services: ServerServices,
  input: {
    toolName: string;
    projectUid: string;
    summary: string;
    entries: AuditSnapshotEntry[];
    metadata?: Record<string, unknown>;
  },
): Promise<string> {
  const batchId = services.core.auditStore.createBatchId();
  await services.core.auditStore.saveBatch({
    batchId,
    toolName: input.toolName,
    projectUid: input.projectUid,
    summary: input.summary,
    createdAt: new Date().toISOString(),
    metadata: input.metadata,
    entries: input.entries,
  });
  return batchId;
}
