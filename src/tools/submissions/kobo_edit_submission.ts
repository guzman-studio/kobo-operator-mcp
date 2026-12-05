import { randomUUID } from "node:crypto";
import { z } from "zod";

import type { ServerServices } from "../../services.js";
import { writeBackupFile } from "../../utils/backups.js";
import { getRecordValue } from "../../utils/recordPath.js";
import { isCriticalField } from "../../utils/safetyChecks.js";
import { applyXmlEdits } from "../../utils/submissionXml.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
import { calculationWarningText, calculationWarnings, recordAudit } from "./writeSupport.js";

function buildEditSummary(
  submissionId: string,
  changes: Record<string, unknown>,
): string {
  const diff = Object.entries(changes)
    .map(([field, value]) => `- ${field}: ${String(value)}`)
    .join("\n");
  return `Estoy a punto de actualizar el registro ${submissionId} con estos cambios:\n${diff}\n\n¿Confirmas la edición?`;
}

const UID_TO_STATUS: Record<string, "approved" | "pending" | "not_approved"> = {
  validation_status_approved: "approved",
  validation_status_on_hold: "pending",
  validation_status_not_approved: "not_approved",
};

/** Valor guardado de un campo; soporta posición (`rep[3]/campo`) y clave (`rep[@clave=X]/campo`). */
export function readSavedValue(record: Record<string, unknown>, key: string): string | undefined {
  return getRecordValue(record, key);
}

/**
 * Reenviar la instancia por OpenRosa borra el estado de validación en Kobo. Esta función lo restaura
 * al que tenía antes, relee el envío sin caché y devuelve un resultado COMPACTO (no el envío entero):
 * verificación campo a campo de lo editado, estado y adjuntos.
 */
export async function finishOpenRosaEdit(
  services: ServerServices,
  projectUid: string,
  submissionId: string,
  before: unknown,
  expected: Record<string, string>,
): Promise<{ updated: Record<string, unknown>; note: string }> {
  const previousUid = (before as { _validation_status?: { uid?: string } })?._validation_status?.uid;
  const status = previousUid ? UID_TO_STATUS[previousUid] : undefined;
  const lines: string[] = [];
  if (status) {
    await services.apis.submissions.setValidationStatus(projectUid, submissionId, status);
    lines.push(`Estado de validación restaurado: ${status}.`);
  }
  const saved = (await services.apis.submissions.getSubmission(projectUid, submissionId, {
    skipCache: true,
  })) as unknown as Record<string, unknown>;

  const attachments = Array.isArray(saved._attachments)
    ? (saved._attachments as Array<{ question_xpath?: string; media_file_basename?: string; is_deleted?: boolean }>)
    : [];
  const verification = Object.entries(expected).map(([key, value]) => {
    const actual = readSavedValue(saved, key);
    const isFile = attachments.some((a) => a.question_xpath === key && a.media_file_basename === value && !a.is_deleted);
    return { campo: key, esperado: value, guardado: actual ?? null, ok: actual === value, adjunto: isFile };
  });
  const failed = verification.filter((item) => !item.ok);
  lines.push(
    failed.length === 0
      ? `Verificado releyendo Kobo: ${verification.length} campo(s) coinciden.`
      : `ATENCIÓN: ${failed.length} campo(s) no coinciden: ${failed.map((f) => f.campo).join(", ")}.`,
  );
  const updated = {
    _id: saved._id,
    "meta/instanceID": saved["meta/instanceID"],
    "meta/deprecatedID": saved["meta/deprecatedID"],
    _validation_status: (saved._validation_status as { label?: string } | undefined)?.label ?? null,
    adjuntos: attachments.filter((a) => !a.is_deleted).length,
    // Cuenta de filas de cada grupo repetible de primer nivel (cualquier formulario).
    repeticiones: Object.fromEntries(
      Object.entries(saved)
        .filter(([, value]) => Array.isArray(value) && value.length > 0 && value.every((row) => row !== null && typeof row === "object"))
        .map(([key, value]) => [key, (value as unknown[]).length]),
    ),
    verificacion: verification,
  };
  return { updated, note: `\n${lines.join("\n")}` };
}

export function createKoboEditSubmissionTool(services: ServerServices) {
  const inputSchema = z.object({
    projectUid: z.string().optional(),
    submissionId: z.union([z.string().min(1), z.number().int().positive()]),
    changes: z.record(z.string(), z.unknown()).default({}),
    removeRepeatRows: z
      .object({
        path: z.string().min(1),
        indices: z.array(z.number().int().positive()).min(1),
        expectContains: z.string().optional(),
      })
      .optional(),
    attachFiles: z
      .array(
        z.object({
          /** Campo destino con posición, p. ej. grupo/repeticion[1]/foto */
          field: z.string().min(1),
          fromSubmissionId: z.union([z.string().min(1), z.number().int().positive()]),
          /** question_xpath del adjunto en el envío origen, p. ej. grupo/repeticion[1]/foto */
          fromField: z.string().min(1),
        }),
      )
      .optional(),
    /**
     * Crea en la instancia los campos (y grupos) que aún no existen —p. ej. un bloque que nunca se contestó—.
     * Reenvía el XML por OpenRosa. Por defecto está desactivado y un campo ausente se reporta como error.
     */
    createMissing: z.boolean().default(false),
    skipConfirmation: z.boolean().default(false),
    confirmationToken: z.string().optional(),
  });

  return {
    name: "kobo_edit_submission",
    description: toolDescription(
      "Edita uno o más campos de un registro Kobo; si faltan cambios concretos, inicia una edición guiada.",
      "Edit one or more Kobo submission fields; if changes are missing, start a guided edit session.",
    ),
    inputSchema,
    handler: async (input: z.infer<typeof inputSchema>, context) =>
      safeToolCall(services, async () => {
        const projectUid = await resolveProjectUid(
          services,
          context.sessionId,
          input.projectUid,
        );
        const submissionId = String(input.submissionId);
        const submission = await services.apis.submissions.getSubmission(projectUid, submissionId);
        const changeKeys = Object.keys(input.changes);
        const attachFiles = input.attachFiles ?? [];
        const hasIndexedKeys = changeKeys.some((key) => /\[\d+\]/u.test(key));

        // Edición dentro de repeticiones (campo[n]) y/o con fotos: se reenvía el XML por OpenRosa
        // (como Enketo), porque el PATCH de datos de Kobo no edita repeticiones.
        if (!input.removeRepeatRows && (hasIndexedKeys || attachFiles.length > 0 || input.createMissing)) {
          const params = {
            projectUid,
            submissionId,
            changes: input.changes,
            attachFiles,
            ...(input.createMissing ? { createMissing: true } : {}),
          };
          const submissionsApi = services.apis.submissions;
          const xml = await submissionsApi.getSubmissionXml(projectUid, submissionId);

          const files: Array<{ name: string; data: Buffer; mimeType: string }> = [];
          const values: Record<string, string> = Object.fromEntries(
            Object.entries(input.changes).map(([key, value]) => [key, String(value ?? "")]),
          );
          const attachLines: string[] = [];
          for (const item of attachFiles) {
            const source = (await submissionsApi.getSubmission(projectUid, String(item.fromSubmissionId))) as unknown as {
              _attachments?: Array<{
                question_xpath?: string;
                media_file_basename?: string;
                mimetype?: string;
                download_url?: string;
                is_deleted?: boolean;
              }>;
            };
            const attachment = (source._attachments ?? []).find(
              (candidate) => candidate.question_xpath === item.fromField && !candidate.is_deleted,
            );
            if (!attachment?.media_file_basename || !attachment.download_url) {
              throw new Error(`El envío ${item.fromSubmissionId} no tiene un adjunto en '${item.fromField}'.`);
            }
            values[item.field] = attachment.media_file_basename;
            if (!files.some((file) => file.name === attachment.media_file_basename)) {
              files.push({
                name: attachment.media_file_basename,
                data: await submissionsApi.downloadFile(attachment.download_url),
                mimeType: attachment.mimetype ?? "image/jpeg",
              });
            }
            attachLines.push(`- ${item.field} ← ${attachment.media_file_basename} (de ${item.fromSubmissionId}: ${item.fromField})`);
          }

          const edited = applyXmlEdits(xml, values, `uuid:${randomUUID()}`, undefined, undefined, {
            createMissing: input.createMissing,
          });
          if (edited.missing.length > 0) {
            throw new Error(`No se pudo editar la instancia XML; faltan o son ambiguos: ${edited.missing.join(", ")}`);
          }
          const summary =
            `Voy a editar el registro ${submissionId} y reenviar la instancia por OpenRosa (conserva el _id).\n` +
            Object.entries(values).map(([key, value]) => `- ${key}: ${value}`).join("\n") +
            (attachLines.length > 0 ? `\nArchivos a adjuntar:\n${attachLines.join("\n")}` : "");

          // skipConfirmation: lote ya revisado con el usuario; sigue respaldando el XML y verificando.
          if (!input.confirmationToken && !input.skipConfirmation) {
            return services.core.confirmationGuard.requireConfirmation(context.sessionId, {
              toolName: "kobo_edit_submission",
              params,
              summary: `Editar repeticiones de ${submissionId}`,
              destructive: true,
              message: `${summary}\n\n¿Confirmas?`,
            });
          }
          if (input.confirmationToken) {
            services.core.confirmationGuard.assertConfirmed(
              context.sessionId,
              "kobo_edit_submission",
              params,
              input.confirmationToken,
            );
          }

          const backupPath = await writeBackupFile(
            submissionsApi.getBackupDir(),
            `respaldo-antes-editar-${submissionId}-${Date.now()}.xml`,
            xml,
          );
          await submissionsApi.submitEditedInstance(projectUid, edited.xml, files);
          const { updated, note } = await finishOpenRosaEdit(
            services,
            projectUid,
            submissionId,
            submission,
            values,
          );
          const warnings = calculationWarningText(
            await calculationWarnings(services, projectUid, Object.keys(values)),
          );
          const batchId = await recordAudit(services, {
            toolName: "kobo_edit_submission",
            projectUid,
            summary: `Edición por OpenRosa del envío ${submissionId}`,
            entries: [
              {
                submissionId,
                action: "update",
                before: Object.fromEntries(
                  Object.keys(values).map((key) => [key, readSavedValue(submission as unknown as Record<string, unknown>, key) ?? ""]),
                ),
                after: values,
                details: { backupPath },
              },
            ],
          });
          return {
            success: true,
            data: updated as never,
            message: `${summary}\n\nListo. Respaldo del XML original: ${backupPath}${note}${warnings}\nAuditoría: ${batchId}`,
          };
        }

        if (input.removeRepeatRows) {
          const { path, indices, expectContains } = input.removeRepeatRows;
          const params = { projectUid, submissionId, changes: input.changes, removeRepeatRows: input.removeRepeatRows };
          const xml = await services.apis.submissions.getSubmissionXml(projectUid, submissionId);
          const values = Object.fromEntries(
            Object.entries(input.changes).map(([key, value]) => [key, String(value ?? "")]),
          );
          const edited = applyXmlEdits(xml, values, `uuid:${randomUUID()}`, { path, indices });
          if (edited.missing.length > 0) {
            throw new Error(`No se pudo editar la instancia XML; faltan o son ambiguos: ${edited.missing.join(", ")}`);
          }
          if (expectContains && edited.removedRows.some((row) => !row.includes(expectContains))) {
            throw new Error(
              `La repetición seleccionada no contiene "${expectContains}". No se eliminó nada.`,
            );
          }
          const extra =
            changeKeys.length > 0
              ? "\nCambios adicionales:\n" + changeKeys.map((k) => `- ${k}: ${String(input.changes[k])}`).join("\n")
              : "";
          const rowsText = edited.removedRows
            .map((row) => row.replace(/<[^>]+>/gu, " ").replace(/\s+/gu, " ").trim().slice(0, 200))
            .join("\n");
          const summary =
            `Voy a ELIMINAR ${indices.length} repetición(es) de ${path} (posición ${indices.join(", ")}) ` +
            `del registro ${submissionId} y a reenviar la instancia por OpenRosa.${extra}\nFila(s) a borrar:\n${rowsText}`;

          if (!input.confirmationToken) {
            return services.core.confirmationGuard.requireConfirmation(context.sessionId, {
              toolName: "kobo_edit_submission",
              params,
              summary: `Eliminar repetición de ${path} en ${submissionId}`,
              destructive: true,
              message: `${summary}

¿Confirmas?`,
            });
          }
          services.core.confirmationGuard.assertConfirmed(
            context.sessionId,
            "kobo_edit_submission",
            params,
            input.confirmationToken,
          );

          const backupPath = await writeBackupFile(
            services.apis.submissions.getBackupDir(),
            `respaldo-antes-borrar-filas-${submissionId}-${Date.now()}.xml`,
            xml,
          );
          await services.apis.submissions.submitEditedInstance(projectUid, edited.xml, []);
          const { updated, note } = await finishOpenRosaEdit(
            services,
            projectUid,
            submissionId,
            submission,
            values,
          );
          const batchId = await recordAudit(services, {
            toolName: "kobo_edit_submission",
            projectUid,
            summary: `Retiro de ${indices.length} repetición(es) de ${path} en ${submissionId}`,
            entries: [
              {
                submissionId,
                action: "update",
                details: { backupPath, removedRows: edited.removedRows.length, path, indices },
              },
            ],
          });
          return {
            success: true,
            data: updated as never,
            message: `${summary}

Listo. Respaldo del XML original: ${backupPath}${note}\nAuditoría: ${batchId} (se restaura con kobo_restore_from_backup)`,
          };
        }

        if (changeKeys.length === 0) {
          return services.core.guidedEditWizard.start(
            context.sessionId,
            projectUid,
            submissionId,
            submission,
          );
        }

        const requiresConfirmation =
          !input.skipConfirmation &&
          (changeKeys.length > 3 || changeKeys.some((field) => isCriticalField(field)));
        const params = {
          projectUid,
          submissionId,
          changes: input.changes,
        };

        if (requiresConfirmation && !input.confirmationToken) {
          return services.core.confirmationGuard.requireConfirmation(context.sessionId, {
            toolName: "kobo_edit_submission",
            params,
            summary: `Editar el registro ${submissionId}`,
            destructive: true,
            message: buildEditSummary(submissionId, input.changes),
          });
        }

        if (requiresConfirmation) {
          services.core.confirmationGuard.assertConfirmed(
            context.sessionId,
            "kobo_edit_submission",
            params,
            input.confirmationToken,
          );
        }

        const updated = await services.apis.submissions.editSubmission(
          projectUid,
          submissionId,
          input.changes,
        );

        return {
          success: true,
          data: updated,
          message: services.core.responseFormatter.formatSubmission(updated),
        };
      }),
  };
}
