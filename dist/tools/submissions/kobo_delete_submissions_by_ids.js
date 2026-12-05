import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
import { recordAudit } from "./writeSupport.js";
const UID_TO_STATUS = {
    validation_status_approved: "approved",
    validation_status_on_hold: "pending",
    validation_status_not_approved: "not_approved",
};
function safeName(name) {
    return name.replace(/[^\w.-]+/gu, "_");
}
/**
 * Borra permanentemente envíos concretos (lista explícita de `_id`). Es más estricta que
 * `kobo_bulk_delete`: no usa filtros, exige que TODOS estén en el estado de validación esperado
 * (por defecto "No aprobado"), guarda un respaldo completo (JSON + adjuntos) antes de borrar y
 * verifica después que ya no existen. Solo se expone con KOBO_ENABLE_DELETE_TOOLS=true.
 */
export function createKoboDeleteSubmissionsByIdsTool(services) {
    const inputSchema = z.object({
        projectUid: z.string().optional(),
        submissionIds: z.array(z.union([z.string().min(1), z.number().int().positive()])).min(1).max(500),
        requireValidationStatus: z.enum(["approved", "pending", "not_approved"]).default("not_approved"),
        backupAttachments: z.boolean().default(true),
        /** Campo cuyo valor se muestra junto al _id en la vista previa (p. ej. el identificador de la unidad). */
        labelField: z.string().optional(),
        confirmationToken: z.string().optional(),
    });
    return {
        name: "kobo_delete_submissions_by_ids",
        description: toolDescription("Elimina permanentemente envíos Kobo indicados por _id (p. ej. duplicados ya en 'No aprobado'). Verifica el estado de cada uno, respalda JSON y adjuntos antes de borrar y confirma releyendo. Siempre requiere confirmación.", "Permanently delete specific Kobo submissions by _id (e.g. duplicates already 'Not approved'). Checks each one's status, backs up JSON and attachments before deleting, and verifies afterwards. Always requires confirmation."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
            const api = services.apis.submissions;
            const ids = [...new Set(input.submissionIds.map(String))].sort();
            // 1 · Leer cada envío y comprobar existencia y estado de validación.
            const records = [];
            const missing = [];
            const wrongStatus = [];
            for (const id of ids) {
                let record;
                try {
                    record = (await api.getSubmission(projectUid, id, { skipCache: true }));
                }
                catch {
                    missing.push(id);
                    continue;
                }
                const uid = record._validation_status?.uid;
                const status = uid ? UID_TO_STATUS[uid] : undefined;
                if (status !== input.requireValidationStatus) {
                    wrongStatus.push(`${id} (${status ?? "sin estado"})`);
                }
                records.push(record);
            }
            if (missing.length > 0 || wrongStatus.length > 0) {
                throw new Error([
                    "No se eliminó nada.",
                    missing.length > 0 ? `No existen: ${missing.join(", ")}.` : "",
                    wrongStatus.length > 0
                        ? `No están en '${input.requireValidationStatus}': ${wrongStatus.join(", ")}.`
                        : "",
                ]
                    .filter(Boolean)
                    .join(" "));
            }
            const params = {
                projectUid,
                submissionIds: ids,
                requireValidationStatus: input.requireValidationStatus,
                backupAttachments: input.backupAttachments,
            };
            const sample = records
                .slice(0, 5)
                .map((record) => `- ${String(record._id)}${input.labelField ? ` · ${input.labelField}: ${String(record[input.labelField] ?? "?")}` : ""} · ${String(record._submission_time ?? "")}`)
                .join("\n");
            if (!input.confirmationToken) {
                return services.core.confirmationGuard.requireConfirmation(context.sessionId, {
                    toolName: "kobo_delete_submissions_by_ids",
                    params,
                    summary: `Eliminar ${ids.length} envíos`,
                    destructive: true,
                    affectedCount: ids.length,
                    message: `Voy a ELIMINAR PERMANENTEMENTE ${ids.length} envío(s), todos en '${input.requireValidationStatus}'.\n` +
                        `Antes guardo un respaldo en JSON${input.backupAttachments ? " y descargo sus adjuntos" : ""}.\n` +
                        `Muestra:\n${sample}\n\nEsta acción no puede deshacerse. ¿Confirmas?`,
                });
            }
            services.core.confirmationGuard.assertConfirmed(context.sessionId, "kobo_delete_submissions_by_ids", params, input.confirmationToken);
            // 2 · Respaldo en KOBO_BACKUP_DIR/eliminados-<fecha>/ (si algo falla aquí, no se borra nada):
            //     respaldo.json (datos), xml/<id>.xml (reenviables con kobo_restore_from_backup) y adjuntos/<id>/.
            const stamp = Date.now();
            const backupRoot = join(api.getBackupDir(), `eliminados-${stamp}`);
            await mkdir(join(backupRoot, "xml"), { recursive: true });
            const jsonPath = join(backupRoot, "respaldo.json");
            await writeFile(jsonPath, JSON.stringify(records, null, 1), "utf8");
            for (const record of records) {
                const xml = await api.getSubmissionXml(projectUid, String(record._id));
                await writeFile(join(backupRoot, "xml", `${String(record._id)}.xml`), xml, "utf8");
            }
            let filesSaved = 0;
            let attachmentsDir = "";
            if (input.backupAttachments) {
                attachmentsDir = join(backupRoot, "adjuntos");
                for (const record of records) {
                    const attachments = (Array.isArray(record._attachments) ? record._attachments : []);
                    const live = attachments.filter((a) => !a.is_deleted && a.download_url && a.media_file_basename);
                    if (live.length === 0) {
                        continue;
                    }
                    const dir = join(attachmentsDir, String(record._id));
                    await mkdir(dir, { recursive: true });
                    for (const attachment of live) {
                        const data = await api.downloadFile(attachment.download_url);
                        await writeFile(join(dir, safeName(attachment.media_file_basename)), data);
                        filesSaved += 1;
                    }
                }
            }
            // 3 · Borrar y verificar releyendo.
            const outcome = await api.bulkDeleteByIds(projectUid, ids);
            const stillThere = [];
            for (const id of outcome.succeeded) {
                try {
                    await api.getSubmission(projectUid, id, { skipCache: true });
                    stillThere.push(id);
                }
                catch {
                    // 404: ya no existe, es lo esperado.
                }
            }
            const failed = outcome.failed.map((item) => `${item.id}: ${item.error}`);
            const ok = failed.length === 0 && stillThere.length === 0;
            const deletedIds = outcome.succeeded.filter((id) => !stillThere.includes(id));
            const auditBatch = await recordAudit(services, {
                toolName: "kobo_delete_submissions_by_ids",
                projectUid,
                summary: `Eliminados ${deletedIds.length} envío(s) en '${input.requireValidationStatus}'`,
                entries: deletedIds.map((id) => ({
                    submissionId: id,
                    action: "delete",
                    details: { backupXml: join(backupRoot, "xml", `${id}.xml`), backupRoot },
                })),
                metadata: { backupRoot },
            });
            return {
                success: ok,
                data: {
                    solicitados: ids.length,
                    eliminados: outcome.succeeded.length - stillThere.length,
                    fallidos: failed,
                    siguenExistiendo: stillThere,
                    respaldoCarpeta: backupRoot,
                    auditoria: auditBatch,
                    respaldoJson: jsonPath,
                    respaldoAdjuntos: attachmentsDir || null,
                    archivosRespaldados: filesSaved,
                },
                message: `Eliminados ${outcome.succeeded.length - stillThere.length} de ${ids.length} envío(s).` +
                    (failed.length > 0 ? `\nFallaron: ${failed.join("; ")}` : "") +
                    (stillThere.length > 0 ? `\nSiguen existiendo tras borrar: ${stillThere.join(", ")}` : "") +
                    `\nRespaldo (JSON, XML por envío${attachmentsDir ? " y adjuntos" : ""}): ${backupRoot}` +
                    `\nAuditoría: ${auditBatch}. Para volver a subirlos: kobo_restore_from_backup con el XML de cada envío.` +
                    (attachmentsDir ? `\nRespaldo de adjuntos (${filesSaved} archivos): ${attachmentsDir}` : ""),
            };
        }),
    };
}
//# sourceMappingURL=kobo_delete_submissions_by_ids.js.map