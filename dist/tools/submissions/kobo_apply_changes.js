import { createHash, randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { z } from "zod";
import { writeBackupFile } from "../../utils/backups.js";
import { applyXmlEdits } from "../../utils/submissionXml.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
import { finishOpenRosaEdit, readSavedValue } from "./kobo_edit_submission.js";
import { calculationWarningText, calculationWarnings, recordAudit } from "./writeSupport.js";
const planItemSchema = z.object({
    submissionId: z.union([z.string().min(1), z.number().int().positive()]),
    changes: z.record(z.string(), z.unknown()).default({}),
    /** Condiciones previas: solo se escribe si el valor actual de cada campo es el indicado. */
    expect: z.record(z.string(), z.string()).optional(),
    removeRepeatRows: z
        .object({
        path: z.string().min(1),
        indices: z.array(z.number().int().positive()).min(1),
        expectContainsEach: z.array(z.string()).optional(),
    })
        .optional(),
    /** Añade filas nuevas a un grupo repetible (campo → valor por fila). `uniqueBy` evita duplicar si se repite la operación. */
    addRepeatRows: z
        .object({
        path: z.string().min(1),
        rows: z.array(z.record(z.string(), z.string())).min(1).max(500),
        uniqueBy: z.array(z.string().min(1)).optional(),
    })
        .optional(),
    attachFiles: z
        .array(z.object({
        field: z.string().min(1),
        fromSubmissionId: z.union([z.string().min(1), z.number().int().positive()]),
        fromField: z.string().min(1),
    }))
        .default([]),
});
const planSchema = z.array(planItemSchema).min(1).max(20_000);
/**
 * Aplica una lista de cambios a muchos envíos, venga de donde venga (lista directa, archivo JSON o el
 * resultado de otra herramienta). Cada cambio: `submissionId`, `changes` (campo → valor, con rutas de
 * repetición por posición o clave), `expect` (condiciones previas), `attachFiles`, `addRepeatRows` y `removeRepeatRows`.
 * Una sola confirmación para toda la lista; por cada envío respalda el XML, reenvía por OpenRosa, restaura
 * la validación y verifica releyendo. Es reanudable (lo que ya tiene los valores se omite).
 */
export function createKoboApplyChangesTool(services) {
    const inputSchema = z.object({
        projectUid: z.string().optional(),
        /** Lista de cambios directa (alternativa a `file`). */
        changes: z.array(planItemSchema).max(20_000).optional(),
        /** Archivo JSON con la misma lista (alternativa a `changes`). */
        file: z.string().min(1).optional(),
        only: z.array(z.union([z.string().min(1), z.number().int().positive()])).optional(),
        stopOnError: z.boolean().default(true),
        confirmationToken: z.string().optional(),
    });
    return {
        name: "kobo_apply_changes",
        description: toolDescription("Aplica una lista de cambios a muchos envíos (directa, desde un archivo JSON o del resultado de otra herramienta): campos, también dentro de repeticiones, fotos copiadas de otros envíos y retiro de filas. Con condiciones previas, respaldo por envío, validación conservada, verificación y una sola confirmación.", "Apply a list of changes to many submissions (inline, from a JSON file or from another tool's output): fields, also inside repeat groups, photos copied from other submissions and row removal. With preconditions, per-submission backup, preserved validation, verification and a single confirmation."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
            const source = input.file ? resolve(process.cwd(), input.file) : undefined;
            if (!input.changes && !source) {
                throw new Error("Indica `changes` (lista de cambios) o `file` (archivo JSON con la lista).");
            }
            const parsed = planSchema.parse(input.changes ?? JSON.parse(await readFile(source, "utf8")));
            const planPath = source ?? "los cambios indicados";
            const only = input.only ? new Set(input.only.map(String)) : undefined;
            const items = parsed.filter((item) => !only || only.has(String(item.submissionId)));
            if (items.length === 0) {
                throw new Error("No hay envíos que aplicar con ese filtro.");
            }
            const fieldCount = items.reduce((sum, item) => sum + Object.keys(item.changes).length + item.attachFiles.length, 0);
            const fileCount = items.reduce((sum, item) => sum + item.attachFiles.length, 0);
            const removeCount = items.reduce((sum, item) => sum + (item.removeRepeatRows ? new Set(item.removeRepeatRows.indices).size : 0), 0);
            const addCount = items.reduce((sum, item) => sum + (item.addRepeatRows?.rows.length ?? 0), 0);
            const digest = createHash("sha1").update(JSON.stringify(items)).digest("hex");
            const params = { projectUid, source: planPath, digest, only: input.only?.map(String) ?? null, stopOnError: input.stopOnError };
            if (!input.confirmationToken) {
                return services.core.confirmationGuard.requireConfirmation(context.sessionId, {
                    toolName: "kobo_apply_changes",
                    params,
                    summary: `Aplicar cambios a ${items.length} envíos`,
                    destructive: true,
                    affectedCount: items.length,
                    message: `Voy a editar ${items.length} envío(s) (${fieldCount} campo(s), ${fileCount} foto(s) a copiar, ${removeCount} REPETICIÓN(ES) A RETIRAR del grupo, ${addCount} fila(s) a AÑADIR) según ${planPath}.\n` +
                        `Por cada envío: respaldo del XML, reenvío por OpenRosa (conserva el _id), estado de validación restaurado y verificación releyendo.\n` +
                        `Ejemplo: ${String(items[0].submissionId)}\n\n¿Confirmas?`,
                });
            }
            services.core.confirmationGuard.assertConfirmed(context.sessionId, "kobo_apply_changes", params, input.confirmationToken);
            const api = services.apis.submissions;
            const results = [];
            const auditEntries = [];
            const editedPaths = new Set();
            for (const item of items) {
                const submissionId = String(item.submissionId);
                try {
                    const before = await api.getSubmission(projectUid, submissionId, { skipCache: true });
                    const beforeRecord = before;
                    // Condiciones previas: evita sobrescribir si el envío cambió desde que se preparó el plan.
                    for (const [key, expected] of Object.entries(item.expect ?? {})) {
                        const actual = readSavedValue(beforeRecord, key) ?? "";
                        if (actual !== expected) {
                            throw new Error(`conflicto: '${key}' vale '${actual}' y se esperaba '${expected}'; no se escribió nada`);
                        }
                    }
                    const xml = await api.getSubmissionXml(projectUid, submissionId);
                    const values = Object.fromEntries(Object.entries(item.changes).map(([key, value]) => [key, String(value ?? "")]));
                    const files = [];
                    const sources = new Map();
                    for (const attach of item.attachFiles) {
                        const fromId = String(attach.fromSubmissionId);
                        if (!sources.has(fromId)) {
                            const source = (await api.getSubmission(projectUid, fromId, { skipCache: true }));
                            sources.set(fromId, source._attachments ?? []);
                        }
                        const attachment = sources.get(fromId).find((a) => a.question_xpath === attach.fromField && !a.is_deleted);
                        if (!attachment?.media_file_basename || !attachment.download_url) {
                            throw new Error(`El envío ${fromId} no tiene adjunto en '${attach.fromField}'.`);
                        }
                        values[attach.field] = attachment.media_file_basename;
                        if (!files.some((file) => file.name === attachment.media_file_basename)) {
                            files.push({
                                name: attachment.media_file_basename,
                                data: await api.downloadFile(attachment.download_url),
                                mimeType: attachment.mimetype ?? "image/jpeg",
                            });
                        }
                    }
                    const removal = item.removeRepeatRows;
                    const addition = item.addRepeatRows;
                    // Reanudación: si el envío ya tiene todos los valores, no se reescribe.
                    if (!removal &&
                        !addition &&
                        files.length === 0 &&
                        Object.keys(values).length > 0 &&
                        Object.entries(values).every(([key, value]) => (readSavedValue(beforeRecord, key) ?? "") === value)) {
                        results.push({ submissionId, ok: true, fields: 0, files: 0, error: undefined, backup: "(ya tenía los valores; sin cambios)" });
                        continue;
                    }
                    const edited = applyXmlEdits(xml, values, `uuid:${randomUUID()}`, removal ? { path: removal.path, indices: removal.indices } : undefined, addition);
                    if (edited.missing.length > 0) {
                        throw new Error(`faltan o son ambiguos: ${edited.missing.join(", ")}`);
                    }
                    if (addition &&
                        !removal &&
                        edited.addedRows === 0 &&
                        files.length === 0 &&
                        Object.entries(values).every(([key, value]) => (readSavedValue(beforeRecord, key) ?? "") === value)) {
                        results.push({ submissionId, ok: true, fields: 0, files: 0, backup: "(las filas ya existían; sin cambios)" });
                        continue;
                    }
                    if (removal?.expectContainsEach) {
                        // edited.removedRows sigue el orden de removal.indices (sin repetidos)
                        const unique = [...new Set(removal.indices)];
                        unique.forEach((_, position) => {
                            const expectation = removal.expectContainsEach[removal.indices.indexOf(unique[position])];
                            if (expectation && !edited.removedRows[position]?.includes(expectation)) {
                                throw new Error(`la repetición ${unique[position]} no contiene ${expectation}; no se borró nada`);
                            }
                        });
                    }
                    const backup = await writeBackupFile(api.getBackupDir(), `respaldo-antes-editar-${submissionId}-${Date.now()}.xml`, xml);
                    await api.submitEditedInstance(projectUid, edited.xml, files);
                    const { updated, note } = await finishOpenRosaEdit(services, projectUid, submissionId, before, values);
                    const verification = updated.verificacion ?? [];
                    const bad = verification.filter((entry) => !entry.ok);
                    if (bad.length > 0) {
                        throw new Error(`no coinciden tras guardar: ${bad.map((entry) => entry.campo).join(", ")}${note}`);
                    }
                    if (removal) {
                        // Solo se puede contar de forma fiable un grupo de primer nivel (clave presente en el JSON).
                        const beforeRows = before[removal.path];
                        const actualReps = updated.repeticiones?.[removal.path];
                        if (Array.isArray(beforeRows)) {
                            const expectedReps = beforeRows.length - new Set(removal.indices).size + (addition?.path === removal.path ? edited.addedRows : 0);
                            if (actualReps !== expectedReps) {
                                throw new Error(`tras quitar filas hay ${String(actualReps)} repeticiones en ${removal.path} y se esperaban ${expectedReps}`);
                            }
                        }
                    }
                    if (addition) {
                        const beforeRows = before[addition.path];
                        const actualReps = updated.repeticiones?.[addition.path];
                        if (!removal && Array.isArray(beforeRows) && actualReps !== beforeRows.length + edited.addedRows) {
                            throw new Error(`tras añadir filas hay ${String(actualReps)} repeticiones en ${addition.path} y se esperaban ${beforeRows.length + edited.addedRows}`);
                        }
                    }
                    results.push({ submissionId, ok: true, fields: Object.keys(values).length, files: files.length, backup });
                    auditEntries.push({
                        submissionId,
                        action: "update",
                        before: Object.fromEntries(Object.keys(values).map((key) => [key, readSavedValue(beforeRecord, key) ?? ""])),
                        after: values,
                        details: { backupPath: backup, removedRows: removal?.indices ?? [], addedRows: edited.addedRows },
                    });
                    for (const key of Object.keys(values)) {
                        editedPaths.add(key);
                    }
                }
                catch (error) {
                    results.push({ submissionId, ok: false, fields: 0, files: 0, error: error instanceof Error ? error.message : String(error) });
                    if (input.stopOnError) {
                        break;
                    }
                }
            }
            const warnings = await calculationWarnings(services, projectUid, [...editedPaths]);
            const batchId = auditEntries.length
                ? await recordAudit(services, {
                    toolName: "kobo_apply_changes",
                    projectUid,
                    summary: `Cambios de ${planPath}: ${auditEntries.length} envío(s) editados`,
                    entries: auditEntries,
                    metadata: { source: planPath },
                })
                : undefined;
            const logPath = source ? `${source}.resultados.json` : undefined;
            if (logPath) {
                await writeFile(logPath, JSON.stringify(results, null, 1), "utf8");
            }
            const done = results.filter((result) => result.ok).length;
            const failed = results.filter((result) => !result.ok);
            const pending = items.length - results.length;
            return {
                success: failed.length === 0,
                data: { aplicados: done, fallidos: failed, sinProcesar: pending, registro: logPath ?? null, resultados: logPath ? undefined : results, auditoria: batchId ?? null, camposCalculadosSinRecalcular: warnings },
                message: `Cambios: ${done} de ${items.length} envío(s) aplicados y verificados.` +
                    (failed.length > 0 ? `\nFallaron: ${failed.map((f) => `${f.submissionId} (${f.error})`).join("; ")}` : "") +
                    (pending > 0 ? `\nSin procesar: ${pending} (detenido por error).` : "") +
                    (logPath ? `\nRegistro: ${logPath}` : "") +
                    (batchId ? `\nAuditoría: ${batchId}` : "") +
                    calculationWarningText(warnings),
            };
        }),
    };
}
//# sourceMappingURL=kobo_apply_changes.js.map