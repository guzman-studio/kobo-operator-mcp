import { randomUUID } from "node:crypto";
import { readdir, readFile, stat } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import { z } from "zod";
import { extractInstanceId, rebaseInstance } from "../../utils/submissionXml.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
import { recordAudit } from "./writeSupport.js";
const MIME = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".gif": "image/gif",
    ".mp4": "video/mp4",
    ".mp3": "audio/mpeg",
    ".m4a": "audio/mp4",
    ".amr": "audio/amr",
    ".pdf": "application/pdf",
};
const UID_TO_STATUS = {
    validation_status_approved: "approved",
    validation_status_on_hold: "pending",
    validation_status_not_approved: "not_approved",
};
/** Busca, hasta 3 niveles dentro de la carpeta de respaldos, el XML más reciente de un envío. */
async function findBackupXml(dir, submissionId) {
    const wanted = [
        new RegExp(`^${submissionId}\\.xml$`, "u"),
        new RegExp(`^respaldo-antes-(?:editar|borrar-filas)-${submissionId}-\\d+\\.xml$`, "u"),
    ];
    const found = [];
    const walk = async (current, depth) => {
        let entries = [];
        try {
            entries = await readdir(current);
        }
        catch {
            return;
        }
        for (const name of entries) {
            const full = join(current, name);
            const info = await stat(full).catch(() => undefined);
            if (!info) {
                continue;
            }
            if (info.isDirectory()) {
                if (depth < 3) {
                    await walk(full, depth + 1);
                }
            }
            else if (wanted.some((pattern) => pattern.test(name))) {
                found.push({ path: full, time: info.mtimeMs });
            }
        }
    };
    await walk(dir, 0);
    return found.sort((a, b) => b.time - a.time)[0]?.path;
}
async function loadFiles(dir) {
    const names = await readdir(dir).catch(() => []);
    const files = [];
    for (const name of names) {
        const full = join(dir, name);
        const info = await stat(full).catch(() => undefined);
        if (info?.isFile()) {
            files.push({ name, data: await readFile(full), mimeType: MIME[extname(name).toLowerCase()] ?? "application/octet-stream" });
        }
    }
    return files;
}
/**
 * Vuelve a subir un envío desde un respaldo XML: si el envío existe, lo restaura al estado respaldado
 * (conserva el `_id`, restaura la validación); si fue eliminado, lo vuelve a crear (Kobo le asigna un
 * `_id` nuevo) con sus adjuntos si se indica la carpeta.
 */
export function createKoboRestoreFromBackupTool(services) {
    const inputSchema = z.object({
        projectUid: z.string().optional(),
        submissionId: z.union([z.string().min(1), z.number().int().positive()]),
        /** Ruta del XML a restaurar; si se omite se busca el más reciente en KOBO_BACKUP_DIR. */
        xmlPath: z.string().optional(),
        /** Carpeta con los adjuntos a subir (al recrear un envío borrado). Por defecto, `adjuntos/<id>` junto al respaldo. */
        attachmentsDir: z.string().optional(),
        confirmationToken: z.string().optional(),
    });
    return {
        name: "kobo_restore_from_backup",
        description: toolDescription("Restaura un envío desde su respaldo XML: deshace una edición (conserva el _id y la validación) o vuelve a crear un envío eliminado (con adjuntos si hay carpeta). Pide confirmación.", "Restore a submission from its XML backup: undo an edit (keeps _id and validation) or recreate a deleted submission (with attachments if a folder is given). Requires confirmation."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
            const api = services.apis.submissions;
            const submissionId = String(input.submissionId);
            const xmlPath = input.xmlPath
                ? resolve(process.cwd(), input.xmlPath)
                : await findBackupXml(api.getBackupDir(), submissionId);
            if (!xmlPath) {
                throw new Error(`No encontré un respaldo XML del envío ${submissionId} en ${api.getBackupDir()}.`);
            }
            const backupXml = await readFile(xmlPath, "utf8");
            let current;
            try {
                current = (await api.getSubmission(projectUid, submissionId, { skipCache: true }));
            }
            catch {
                current = undefined;
            }
            const mode = current ? "restaurar (el envío existe)" : "recrear (el envío fue eliminado; tendrá un _id nuevo)";
            const params = { projectUid, submissionId, xmlPath, attachmentsDir: input.attachmentsDir ?? null };
            if (!input.confirmationToken) {
                return services.core.confirmationGuard.requireConfirmation(context.sessionId, {
                    toolName: "kobo_restore_from_backup",
                    params,
                    summary: `Restaurar el envío ${submissionId}`,
                    destructive: Boolean(current),
                    message: `Voy a ${mode} el envío ${submissionId} desde ${xmlPath}.\n${current ? "Se sobrescriben los valores actuales con los del respaldo.\n" : ""}\n¿Confirmas?`,
                });
            }
            services.core.confirmationGuard.assertConfirmed(context.sessionId, "kobo_restore_from_backup", params, input.confirmationToken);
            const newId = `uuid:${randomUUID()}`;
            let message;
            let resultId = submissionId;
            if (current) {
                const liveXml = await api.getSubmissionXml(projectUid, submissionId);
                const files = input.attachmentsDir ? await loadFiles(resolve(process.cwd(), input.attachmentsDir)) : [];
                await api.submitEditedInstance(projectUid, rebaseInstance(backupXml, newId, extractInstanceId(liveXml)), files);
                const status = current._validation_status?.uid ? UID_TO_STATUS[current._validation_status.uid] : undefined;
                if (status) {
                    await api.setValidationStatus(projectUid, submissionId, status);
                }
                message = `Envío ${submissionId} restaurado al estado del respaldo${status ? ` (validación conservada: ${status})` : ""}.`;
            }
            else {
                const attachmentsDir = input.attachmentsDir
                    ? resolve(process.cwd(), input.attachmentsDir)
                    : join(xmlPath, "..", "..", "adjuntos", submissionId);
                const files = await loadFiles(attachmentsDir);
                // Al recrear, Kobo asigna otra identidad: se quita el rootUuid original para no chocar.
                const xml = rebaseInstance(backupXml, newId).replace(/<rootUuid>[^<]*<\/rootUuid>/u, "");
                await api.submitEditedInstance(projectUid, xml, files);
                const created = await api
                    .listSubmissions(projectUid, { filters: { "meta/instanceID": newId }, limit: 1 })
                    .catch(() => undefined);
                resultId = String(created?.results?.[0]?._id ?? "(consultar por meta/instanceID)");
                message = `Envío recreado con _id ${resultId} (el original era ${submissionId}); adjuntos subidos: ${files.length}.`;
            }
            const batchId = await recordAudit(services, {
                toolName: "kobo_restore_from_backup",
                projectUid,
                summary: message,
                entries: [{ submissionId: resultId, action: current ? "update" : "create", details: { xmlPath } }],
            });
            return { success: true, data: { submissionId: resultId, modo: mode, auditoria: batchId }, message: `${message}\nAuditoría: ${batchId}` };
        }),
    };
}
//# sourceMappingURL=kobo_restore_from_backup.js.map