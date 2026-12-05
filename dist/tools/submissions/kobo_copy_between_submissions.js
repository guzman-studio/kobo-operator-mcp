import { readFile } from "node:fs/promises";
import * as XLSX from "xlsx";
import { z } from "zod";
import { normalizeText } from "../../utils/fieldNormalizer.js";
import { DEFAULT_ACTIONS, executeQualityPlan, fetchAll, groupPatches, loadSchema, writeReport, } from "../../utils/qualityActions.js";
import { FieldResolver, text } from "../../utils/qualityEngine.js";
import { detectIdentifier } from "../../utils/autoQuality.js";
import { readTabularFile } from "../../utils/qualityWorkbook.js";
import { applyDecisions, attachmentsOf, completeness, isSystemKey, planCopy, } from "../../utils/submissionCopy.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
import { coerceCell } from "../quality/kobo_excel_update.js";
const statusEnum = z.enum(["approved", "pending", "not_approved"]);
const inputSchema = z.object({
    projectUid: z.string().optional(),
    pairs: z
        .array(z.object({
        source: z.string().describe("Identificador del envío que aporta los datos"),
        target: z.string().describe("Identificador del envío que los recibe"),
        fields: z.array(z.string()).optional().describe("Solo estos campos; vacío = todos los que apliquen"),
    }))
        .optional()
        .describe("Pares explícitos origen → destino"),
    matchField: z
        .string()
        .default("_id")
        .describe("Campo con el que se interpretan los identificadores de pares/Excel (_id, _uuid o cualquier campo)"),
    instructions: z
        .object({
        filePath: z.string(),
        sheet: z.string().optional(),
        sourceColumn: z.string().describe("Columna con el identificador del envío origen"),
        targetColumn: z.string().describe("Columna con el identificador del envío destino"),
        fieldColumn: z.string().optional().describe("Columna con el/los campos a copiar (varios separados por ;). Vacío = todos"),
        targetFieldColumn: z
            .string()
            .optional()
            .describe("Columna con el campo destino cuando el nombre difiere del origen (mismo orden que fieldColumn)"),
        overwriteColumn: z.string().optional().describe("Columna sí/no: sobrescribir el valor del destino en esa fila"),
    })
        .optional()
        .describe("Excel con una instrucción por fila"),
    autoPair: z
        .object({
        keyFields: z.array(z.string()).optional().describe("Campos que identifican a la misma unidad; si se omite se infiere"),
        keep: z
            .enum(["most_complete", "oldest", "newest"])
            .default("most_complete")
            .describe("Cuál envío recibe los datos de los demás"),
    })
        .optional()
        .describe("Detecta envíos repetidos de la misma unidad y rellena el que queda con lo que tengan los otros"),
    fields: z.array(z.string()).optional().describe("Limitar la copia a estos campos"),
    exclude: z.array(z.string()).optional().describe("Campos que nunca se copian"),
    fieldMap: z.record(z.string(), z.string()).optional().describe("campo origen → campo destino cuando se llaman distinto"),
    overwrite: z
        .boolean()
        .default(false)
        .describe("false = solo rellena vacíos del destino; true = reemplaza también valores existentes"),
    includeMedia: z.boolean().default(true).describe("Copiar fotografías, audios, videos y archivos"),
    targetStatus: statusEnum.optional().describe("Estado de validación a asignar al destino tras copiar"),
    sourceStatus: statusEnum.optional().describe("Estado a asignar al origen (p. ej. not_approved para marcarlo como repetido; nunca se elimina)"),
    autoLabel: z
        .boolean()
        .default(true)
        .describe("Re-analiza los destinos tras copiar y les asigna Aprobado / En espera / No aprobado según quede su calidad"),
    confirmationToken: z.string().optional(),
    outputPath: z.string().optional(),
});
const loose = (value) => normalizeText(text(value)).replace(/\s+/gu, "");
const TRUE_WORDS = new Set(["si", "sí", "s", "yes", "y", "true", "1", "x", "sobrescribir", "reemplazar", "siempre"]);
export function createKoboCopyBetweenSubmissionsTool(services) {
    return {
        name: "kobo_copy_between_submissions",
        description: toolDescription("Copia información de un envío a otro del mismo proyecto, adaptada a las preguntas: rellena lo que el destino dejó en blanco (o sobrescribe si se indica) con lo que tiene el origen, incluidas fotografías, audios, videos y archivos. Los pares se indican explícitamente, con un Excel de instrucciones (una fila por cambio: origen, destino, campo, campo destino) o se detectan solos (envíos repetidos de la misma unidad). Muestra primero un reporte campo por campo con conflictos y valores inválidos, pide confirmación, verifica releyendo y etiqueta con los estados de validación de Kobo; nunca elimina nada.", "Copies data between two submissions of the same project, adapted to the questions: fills what the target left blank (or overwrites when asked) with the source's answers, including photos, audio, video and files. Pairs come from explicit ids, an Excel with one instruction per row, or automatic detection of repeated submissions. Dry-run report first, confirmation, read-back verification, native validation labels; never deletes."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
            const records = await fetchAll(services, projectUid);
            const resolver = new FieldResolver(records);
            const schema = await loadSchema(services, projectUid);
            const schemaByKey = new Map();
            for (const field of schema?.fields ?? []) {
                const key = resolver.resolve(field.xpath ?? field.name) ?? resolver.resolve(field.name);
                schemaByKey.set(key ?? field.xpath ?? field.name, field);
            }
            resolver.unresolved.clear();
            const copyContext = {
                resolver,
                schemaByKey,
                validate: (field, raw) => {
                    const result = coerceCell(field, raw);
                    return result.ok ? { ok: true } : { ok: false, reason: result.reason };
                },
            };
            const matchKey = resolver.resolve(input.matchField) ?? input.matchField;
            const index = new Map();
            for (const record of records) {
                const key = loose(record[matchKey]);
                if (key) {
                    index.set(key, [...(index.get(key) ?? []), record]);
                }
            }
            const unresolvedPairs = [];
            const lookup = (value, role, row) => {
                const hits = index.get(loose(value)) ?? [];
                if (hits.length === 1) {
                    return hits[0];
                }
                unresolvedPairs.push({
                    Fila: row,
                    Rol: role,
                    Identificador: value,
                    Motivo: hits.length === 0 ? "No existe en el proyecto" : `Ambiguo: ${hits.length} envíos (${hits.map((hit) => hit._id).join(", ")})`,
                });
                return undefined;
            };
            // ── 1 · Construir los trabajos (destino ← orígenes) ──────────────────────────
            const jobs = new Map();
            const addPair = (source, target, extra = {}) => {
                if (source._id === target._id) {
                    return;
                }
                const job = jobs.get(String(target._id)) ?? { target, sources: [] };
                job.sources.push({ source, ...extra });
                jobs.set(String(target._id), job);
            };
            const notes = [];
            input.pairs?.forEach((pair, position) => {
                const source = lookup(pair.source, "origen", `par ${position + 1}`);
                const target = lookup(pair.target, "destino", `par ${position + 1}`);
                if (source && target) {
                    addPair(source, target, { fields: pair.fields });
                }
            });
            if (input.instructions) {
                const spec = input.instructions;
                const { rows, columns } = readTabularFile(await readFile(spec.filePath), spec.sheet);
                const required = [spec.sourceColumn, spec.targetColumn];
                const missingColumn = required.concat([spec.fieldColumn, spec.targetFieldColumn, spec.overwriteColumn].filter((c) => Boolean(c))).find((column) => !columns.includes(column));
                if (missingColumn) {
                    return { success: false, message: `La columna '${missingColumn}' no existe en el Excel. Columnas: ${columns.join(", ")}.` };
                }
                const grouped = new Map();
                rows.forEach((row, position) => {
                    const sourceValue = text(row[spec.sourceColumn]);
                    const targetValue = text(row[spec.targetColumn]);
                    if (!sourceValue && !targetValue) {
                        return;
                    }
                    const label = `fila ${position + 2}`;
                    const source = lookup(sourceValue, "origen", label);
                    const target = lookup(targetValue, "destino", label);
                    if (!source || !target) {
                        return;
                    }
                    const key = `${source._id}→${target._id}`;
                    const entry = grouped.get(key) ?? { source, target, items: [], all: false };
                    const fromList = spec.fieldColumn ? text(row[spec.fieldColumn]).split(";").map((s) => s.trim()).filter(Boolean) : [];
                    const toList = spec.targetFieldColumn ? text(row[spec.targetFieldColumn]).split(";").map((s) => s.trim()) : [];
                    const overwrite = spec.overwriteColumn ? text(row[spec.overwriteColumn]) : "";
                    if (fromList.length === 0) {
                        entry.all = true;
                    }
                    fromList.forEach((from, k) => entry.items.push({
                        from,
                        to: toList[k] || undefined,
                        overwrite: overwrite ? TRUE_WORDS.has(normalizeText(overwrite)) : undefined,
                    }));
                    grouped.set(key, entry);
                });
                for (const entry of grouped.values()) {
                    addPair(entry.source, entry.target, { instructions: entry.all || entry.items.length === 0 ? undefined : entry.items });
                }
            }
            if (input.autoPair) {
                const keys = (input.autoPair.keyFields ?? []).map((field) => resolver.resolve(field)).filter((key) => Boolean(key));
                let keyFields = keys;
                if (keyFields.length === 0) {
                    const candidates = new Map();
                    const names = new Set(records.flatMap((record) => Object.keys(record)).filter((key) => !isSystemKey(key)));
                    for (const name of names) {
                        const values = records.map((record) => text(record[name])).filter(Boolean);
                        if (values.length < 10 || new Set(values.map(loose)).size === values.length) {
                            continue;
                        }
                        if (detectIdentifier(values) !== undefined) {
                            const counts = new Map();
                            values.forEach((value) => counts.set(loose(value), (counts.get(loose(value)) ?? 0) + 1));
                            candidates.set(name, [...counts.values()].filter((count) => count > 1).length);
                        }
                    }
                    const best = [...candidates.entries()].sort((a, b) => b[1] - a[1])[0];
                    if (best) {
                        keyFields = [best[0]];
                        notes.push(`Identificador inferido para detectar repetidos: '${best[0]}' (${best[1]} valores repetidos).`);
                    }
                    else {
                        notes.push("No se encontró un identificador con repetidos; indica autoPair.keyFields o usa pares/Excel.");
                    }
                }
                if (keyFields.length > 0) {
                    const groups = new Map();
                    for (const record of records) {
                        const parts = keyFields.map((key) => loose(record[key]));
                        if (parts.every(Boolean)) {
                            const id = parts.join("|");
                            groups.set(id, [...(groups.get(id) ?? []), record]);
                        }
                    }
                    for (const members of groups.values()) {
                        if (members.length < 2) {
                            continue;
                        }
                        const time = (record) => text(record._submission_time);
                        const ordered = [...members].sort((a, b) => input.autoPair.keep === "oldest"
                            ? time(a).localeCompare(time(b))
                            : input.autoPair.keep === "newest"
                                ? time(b).localeCompare(time(a))
                                : completeness(b) - completeness(a) || time(a).localeCompare(time(b)));
                        const target = ordered[0];
                        const others = ordered.slice(1).sort((a, b) => completeness(b) - completeness(a));
                        others.forEach((source) => addPair(source, target));
                    }
                }
            }
            if (jobs.size === 0) {
                return {
                    success: false,
                    message: ["No se formó ningún par origen → destino. Indica `pairs`, `instructions` (Excel) o `autoPair`.", ...notes, ...unresolvedPairs.slice(0, 10).map((row) => `  ${row.Fila}: ${row.Rol} ${row.Identificador} · ${row.Motivo}`)].join("\n"),
                };
            }
            // ── 2 · Planificar campo por campo ───────────────────────────────────────────
            const decisionsByTarget = new Map();
            for (const [targetId, job] of jobs) {
                let working = job.target;
                const all = [];
                for (const entry of job.sources) {
                    const decisions = planCopy(entry.source, working, copyContext, {
                        instructions: entry.instructions,
                        fields: entry.fields ?? input.fields,
                        exclude: input.exclude,
                        fieldMap: input.fieldMap,
                        overwrite: input.overwrite,
                        includeMedia: input.includeMedia,
                    });
                    all.push(...decisions);
                    working = applyDecisions(working, decisions);
                }
                decisionsByTarget.set(targetId, all);
            }
            const flat = [...decisionsByTarget.values()].flat();
            const toCopy = flat.filter((decision) => decision.action === "copiar");
            const countOf = (action) => flat.filter((decision) => decision.action === action).length;
            const targetsWithChanges = [...decisionsByTarget.entries()].filter(([, list]) => list.some((d) => d.action === "copiar"));
            const mediaCount = toCopy.filter((decision) => decision.media).length;
            const buildReport = (log) => {
                const wb = XLSX.utils.book_new();
                const add = (name, rows, headers) => XLSX.utils.book_append_sheet(wb, rows.length ? XLSX.utils.json_to_sheet(rows) : XLSX.utils.aoa_to_sheet([headers]), name);
                const view = (decision) => ({
                    Origen_id: decision.sourceId,
                    Destino_id: decision.targetId,
                    Campo_origen: decision.sourceKey,
                    Campo_destino: decision.targetKey,
                    Valor_origen: decision.sourceValue,
                    Valor_destino_actual: decision.targetValue,
                    Tipo: decision.media ? "archivo" : "dato",
                    Motivo: decision.reason ?? "",
                });
                add("Resumen", [
                    { Concepto: "Envíos destino", Valor: jobs.size },
                    { Concepto: "Destinos con cambios", Valor: targetsWithChanges.length },
                    { Concepto: "Campos a copiar", Valor: toCopy.length },
                    { Concepto: "…de ellos archivos (fotos, audio, etc.)", Valor: mediaCount },
                    { Concepto: "Conflictos (destino ya tenía otro valor)", Valor: countOf("conflicto") },
                    { Concepto: "Valores inválidos para la pregunta", Valor: countOf("invalido") },
                    { Concepto: "Archivos sin adjunto en el origen", Valor: countOf("medio_sin_archivo") },
                    { Concepto: "Grupos repetidos no copiados", Valor: countOf("grupo_repetido") },
                    { Concepto: "Pares sin resolver", Valor: unresolvedPairs.length },
                    ...notes.map((note) => ({ Concepto: "Nota", Valor: note })),
                ], ["Concepto", "Valor"]);
                add("Copiar", toCopy.map(view), ["Origen_id", "Destino_id", "Campo_origen", "Campo_destino", "Valor_origen", "Valor_destino_actual", "Tipo", "Motivo"]);
                add("Conflictos", flat.filter((d) => d.action === "conflicto").map(view), ["Origen_id", "Destino_id"]);
                add("Invalidos", flat.filter((d) => d.action === "invalido" || d.action === "no_existe").map(view), ["Origen_id", "Destino_id"]);
                add("Archivos_omitidos", flat.filter((d) => d.action === "medio_sin_archivo" || d.action === "medio_omitido").map(view), ["Origen_id", "Destino_id"]);
                add("Pares_sin_resolver", unresolvedPairs, ["Fila", "Rol", "Identificador", "Motivo"]);
                if (log) {
                    add("Resultado", log, ["_id", "Operación", "Resultado"]);
                }
                return XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
            };
            const summaryLines = [
                `Destinos: ${jobs.size} · con cambios: ${targetsWithChanges.length} · campos a copiar: ${toCopy.length} (archivos: ${mediaCount})`,
                `Conflictos sin sobrescribir: ${countOf("conflicto")} · inválidos: ${countOf("invalido")} · archivos sin adjunto: ${countOf("medio_sin_archivo")} · pares sin resolver: ${unresolvedPairs.length}`,
                ...notes,
            ];
            const params = {
                projectUid,
                pairs: input.pairs ?? [],
                instructionsFile: input.instructions?.filePath ?? "",
                autoPair: input.autoPair ?? null,
                fields: input.fields ?? [],
                exclude: input.exclude ?? [],
                overwrite: input.overwrite,
                includeMedia: input.includeMedia,
                targetStatus: input.targetStatus ?? "",
                sourceStatus: input.sourceStatus ?? "",
                toCopy: toCopy.length,
                targets: targetsWithChanges.length,
            };
            if (!input.confirmationToken) {
                const reportPath = await writeReport(services, `copia-vista-previa-${Date.now()}.xlsx`, buildReport(), input.outputPath);
                if (toCopy.length === 0 && !input.sourceStatus && !input.targetStatus) {
                    return { success: true, data: { reportPath }, message: [...summaryLines, `Nada que copiar. Reporte: ${reportPath}`].join("\n") };
                }
                return services.core.confirmationGuard.requireConfirmation(context.sessionId, {
                    toolName: "kobo_copy_between_submissions",
                    params,
                    summary: `Copiar ${toCopy.length} campos en ${targetsWithChanges.length} envíos`,
                    destructive: false,
                    affectedCount: targetsWithChanges.length,
                    message: [...summaryLines, `Vista previa campo por campo: ${reportPath}`, "Confirma con el token para aplicar."].join("\n"),
                });
            }
            services.core.confirmationGuard.assertConfirmed(context.sessionId, "kobo_copy_between_submissions", params, input.confirmationToken);
            // ── 3 · Aplicar ──────────────────────────────────────────────────────────────
            const submissions = services.apis.submissions;
            const log = [];
            const failed = new Set();
            const textPatches = [];
            const mediaJobs = [];
            const batchId = services.core.auditStore.createBatchId();
            await services.core.auditStore.saveBatch({
                batchId,
                toolName: "kobo_copy_between_submissions",
                projectUid,
                summary: `Copia entre envíos (${toCopy.length} campos en ${targetsWithChanges.length} destinos)`,
                createdAt: new Date().toISOString(),
                entries: targetsWithChanges.map(([targetId, list]) => {
                    const copied = list.filter((d) => d.action === "copiar");
                    return {
                        submissionId: targetId,
                        action: "update",
                        before: Object.fromEntries(copied.map((d) => [d.targetKey, d.targetValue])),
                        after: Object.fromEntries(copied.map((d) => [d.targetKey, d.sourceValue])),
                    };
                }),
            });
            for (const [targetId, list] of targetsWithChanges) {
                const copied = list.filter((d) => d.action === "copiar");
                if (copied.some((d) => d.media)) {
                    mediaJobs.push({ id: targetId, decisions: copied });
                }
                else {
                    textPatches.push({ id: targetId, patch: Object.fromEntries(copied.map((d) => [d.targetKey, d.sourceValue])) });
                }
            }
            for (const group of groupPatches(textPatches)) {
                const outcome = await submissions.bulkPatchData(projectUid, group.ids, group.patch);
                for (const failure of outcome.failed) {
                    failed.add(failure.id);
                    log.push({ _id: failure.id, Operación: "Copia de datos", Resultado: `ERROR: ${failure.error}` });
                }
            }
            const mediaFailed = new Set();
            for (const job of mediaJobs) {
                const textOnly = job.decisions.filter((d) => !d.media);
                try {
                    const values = Object.fromEntries(job.decisions.map((d) => [d.targetKey, d.sourceValue]));
                    const files = [];
                    for (const d of job.decisions.filter((x) => x.media && x.attachment)) {
                        files.push({ name: d.attachment.name, data: await submissions.downloadFile(d.attachment.url), mimeType: d.attachment.mimeType });
                    }
                    // Misma capa que el resto de escrituras: respalda el XML y conserva la validación del destino.
                    await submissions.editViaOpenRosa(projectUid, job.id, values, { files });
                    log.push({ _id: job.id, Operación: "Copia con archivos", Resultado: `Reenviado por OpenRosa con ${files.length} archivo(s) y ${job.decisions.length} campo(s)` });
                }
                catch (error) {
                    mediaFailed.add(job.id);
                    const reason = error instanceof Error ? error.message : String(error);
                    log.push({ _id: job.id, Operación: "Copia con archivos", Resultado: `ERROR: ${reason}` });
                    if (textOnly.length > 0) {
                        const outcome = await submissions.bulkPatchData(projectUid, [job.id], Object.fromEntries(textOnly.map((d) => [d.targetKey, d.sourceValue])));
                        for (const failure of outcome.failed) {
                            failed.add(failure.id);
                            log.push({ _id: failure.id, Operación: "Copia de datos (sin archivos)", Resultado: `ERROR: ${failure.error}` });
                        }
                        if (outcome.succeeded.length > 0) {
                            log.push({ _id: job.id, Operación: "Copia de datos (sin archivos)", Resultado: `Se copiaron ${textOnly.length} campo(s) de texto; los archivos NO se copiaron` });
                        }
                    }
                }
            }
            // ── 4 · Verificar releyendo ──────────────────────────────────────────────────
            const after = await fetchAll(services, projectUid);
            const afterById = new Map(after.map((record) => [String(record._id), record]));
            let verified = 0;
            for (const [targetId, list] of targetsWithChanges) {
                if (failed.has(targetId)) {
                    continue;
                }
                const saved = afterById.get(targetId);
                const mismatches = [];
                for (const d of list.filter((x) => x.action === "copiar")) {
                    if (d.media && mediaFailed.has(targetId)) {
                        mismatches.push(`${d.targetKey} (archivo no copiado)`);
                        continue;
                    }
                    if (text(saved?.[d.targetKey]) !== d.sourceValue) {
                        mismatches.push(`${d.targetKey}: esperado '${d.sourceValue}', Kobo tiene '${text(saved?.[d.targetKey])}'`);
                    }
                    else if (d.media && d.attachment && saved && !attachmentsOf(saved).some((a) => a.name === d.attachment.name)) {
                        mismatches.push(`${d.targetKey}: el valor quedó pero el archivo '${d.attachment.name}' no aparece adjunto`);
                    }
                }
                if (mismatches.length > 0) {
                    failed.add(targetId);
                    log.push({ _id: targetId, Operación: "Verificación", Resultado: `NO COINCIDE: ${mismatches.join(" · ")}` });
                }
                else {
                    verified += 1;
                }
            }
            // ── 5 · Etiquetar (nunca eliminar) ───────────────────────────────────────────
            const touched = new Set(targetsWithChanges.map(([id]) => id).filter((id) => !failed.has(id)));
            const counts = { approved: 0, pending: 0, not_approved: 0 };
            if (input.autoLabel && touched.size > 0) {
                const outcome = await executeQualityPlan(services, projectUid, {}, {
                    actions: DEFAULT_ACTIONS,
                    allowDowngrade: true,
                    toolName: "kobo_copy_between_submissions",
                    summary: "Verificación posterior a la copia entre envíos",
                    onlyIds: touched,
                });
                log.push(...outcome.log);
                counts.approved += outcome.stats.approved;
                counts.pending += outcome.stats.held;
                counts.not_approved += outcome.stats.notApproved;
            }
            if (failed.size > 0) {
                const hold = await submissions.bulkSetValidationStatus(projectUid, [...failed], "pending");
                hold.succeeded.forEach((id) => log.push({ _id: id, Operación: "Estado", Resultado: "→ pending (la copia no se verificó completa)" }));
            }
            const sourceIds = [...new Set([...jobs.values()].flatMap((job) => job.sources.map((entry) => String(entry.source._id))))].filter((id) => !jobs.has(id));
            const setAll = async (ids, status, why) => {
                if (ids.length === 0) {
                    return;
                }
                const outcome = await submissions.bulkSetValidationStatus(projectUid, ids, status);
                counts[status] += outcome.succeeded.length;
                outcome.succeeded.forEach((id) => log.push({ _id: id, Operación: why, Resultado: `→ ${status}` }));
                outcome.failed.forEach((f) => log.push({ _id: f.id, Operación: why, Resultado: `ERROR: ${f.error}` }));
            };
            if (input.targetStatus) {
                await setAll([...touched].filter((id) => !failed.has(id)), input.targetStatus, "Estado del destino");
            }
            if (input.sourceStatus) {
                // Solo los orígenes cuyos destinos quedaron bien copiados.
                const safeSources = sourceIds.filter((sid) => [...jobs.entries()].every(([tid, job]) => !job.sources.some((e) => String(e.source._id) === sid) || !failed.has(tid)));
                await setAll(safeSources, input.sourceStatus, "Estado del origen");
            }
            const reportPath = await writeReport(services, `copia-resultado-${Date.now()}.xlsx`, buildReport(log), input.outputPath);
            const errors = log.filter((entry) => String(entry["Resultado"] ?? "").startsWith("ERROR") || String(entry["Resultado"] ?? "").startsWith("NO COINCIDE")).length;
            return {
                success: errors === 0,
                data: { targets: targetsWithChanges.length, fieldsCopied: toCopy.length, files: mediaCount, verified, errors, approved: counts.approved, held: counts.pending, notApproved: counts.not_approved, reportPath, batchId },
                message: [
                    `Copiados ${toCopy.length} campos (${mediaCount} archivos) en ${targetsWithChanges.length} envíos; verificados releyendo: ${verified}.`,
                    `Estados → Aprobado: ${counts.approved} · En espera: ${counts.pending} · No aprobado: ${counts.not_approved}`,
                    errors ? `Con problemas: ${errors} (ver hoja Resultado).` : "Sin errores.",
                    `Reporte: ${reportPath}`,
                    `Deshacer valores: kobo_audit_log { batchId: "${batchId}" }`,
                ].join("\n"),
            };
        }),
    };
}
//# sourceMappingURL=kobo_copy_between_submissions.js.map