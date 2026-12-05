import { readFile } from "node:fs/promises";
import * as XLSX from "xlsx";
import { z } from "zod";
import { DEFAULT_ACTIONS, executeQualityPlan, fetchAll, groupPatches, loadPlan, loadSchema, writeReport, } from "../../utils/qualityActions.js";
import { FieldResolver, currentStatusOf, similarity, text, } from "../../utils/qualityEngine.js";
import { readTabularFile } from "../../utils/qualityWorkbook.js";
import { normalizeText } from "../../utils/fieldNormalizer.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
const STATUS_WORDS = {
    approved: "approved",
    aprobado: "approved",
    "en espera": "pending",
    espera: "pending",
    "on hold": "pending",
    pending: "pending",
    pendiente: "pending",
    "not approved": "not_approved",
    "no aprobado": "not_approved",
    rechazado: "not_approved",
    rejected: "not_approved",
};
const inputSchema = z.object({
    projectUid: z.string().optional(),
    filePath: z.string().describe("Excel/CSV con una fila por registro"),
    sheet: z.string().optional(),
    matchColumn: z.string().describe("Columna del Excel con el identificador (p. ej. _id, _uuid, DNI)"),
    matchField: z
        .string()
        .default("_id")
        .describe("Campo de Kobo contra el que se compara matchColumn (_id, _uuid o cualquier campo del formulario)"),
    columnMap: z
        .record(z.string(), z.string())
        .optional()
        .describe("columna Excel → campo Kobo. Sin esto, cada columna se busca por el mismo nombre en el formulario"),
    statusColumn: z
        .string()
        .optional()
        .describe("Columna con el estado deseado (Aprobado / En espera / No aprobado)"),
    setStatus: z
        .enum(["approved", "pending", "not_approved"])
        .optional()
        .describe("Estado para TODAS las filas encontradas (alternativa a statusColumn)"),
    planId: z
        .string()
        .optional()
        .describe("Opcional: reglas extra de un kobo_quality_audit previo para la verificación posterior"),
    autoLabel: z
        .boolean()
        .default(true)
        .describe("Tras editar, re-analiza automáticamente los registros tocados y los etiqueta: Aprobado si quedan limpios, En espera si hay dudas, No aprobado si son duplicados"),
    skipEmptyCells: z.boolean().default(true).describe("Celda vacía = no tocar el campo"),
    allowMultiMatch: z.boolean().default(false).describe("Si un identificador coincide con varios registros, actualizar todos"),
    confirmationToken: z.string().optional(),
    outputPath: z.string().optional(),
});
export function coerceCell(field, raw) {
    if (!field) {
        return { ok: true, value: raw };
    }
    const type = field.type.split(" ")[0] ?? "";
    if (type === "select_one" || type === "select_multiple") {
        const options = field.options ?? [];
        if (options.length === 0) {
            return { ok: true, value: raw };
        }
        const resolve = (token) => {
            const norm = normalizeText(token);
            const hits = options.filter((option) => option.name === token ||
                normalizeText(option.name) === norm ||
                normalizeText(option.label) === norm);
            if (hits.length === 1) {
                return hits[0].name;
            }
            const close = options
                .map((option) => ({ name: option.name, score: similarity(option.label, token) }))
                .sort((a, b) => b.score - a.score)[0];
            return close && close.score >= 0.92 ? close.name : undefined;
        };
        const tokens = type === "select_multiple"
            ? raw.split(/[;,]/u).map((token) => token.trim()).filter(Boolean)
            : [raw];
        const mapped = tokens.map(resolve);
        return mapped.every(Boolean)
            ? { ok: true, value: mapped.join(" ") }
            : { ok: false, reason: `'${raw}' no coincide con las opciones de '${field.name}'` };
    }
    if (type === "integer" || type === "decimal") {
        const n = Number(raw.replace(",", "."));
        if (!Number.isFinite(n) || (type === "integer" && !Number.isInteger(n))) {
            return { ok: false, reason: `'${raw}' no es ${type === "integer" ? "un entero" : "un número"}` };
        }
        return { ok: true, value: String(n) };
    }
    if (type === "date" || type === "datetime") {
        if (/^\d{4}-\d{2}-\d{2}/u.test(raw)) {
            return { ok: true, value: type === "date" ? raw.slice(0, 10) : raw };
        }
        const dmy = raw.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/u);
        if (dmy) {
            const [, d, m, y] = dmy;
            return { ok: true, value: `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}` };
        }
        return { ok: false, reason: `'${raw}' no es una fecha reconocible` };
    }
    return { ok: true, value: raw };
}
const loose = (value) => normalizeText(text(value)).replace(/\s+/gu, "");
export function createKoboExcelUpdateTool(services) {
    return {
        name: "kobo_excel_update",
        description: toolDescription("Actualiza en masa (miles de filas) registros de Kobo a partir de un Excel: cada fila se enlaza por _id, _uuid u otro identificador único, y sus celdas se escriben en los campos indicados. Puede cambiar también el estado de validación (Aprobado / En espera / No aprobado) por fila o global, y aprobar solo lo que quede limpio según un plan de kobo_quality_audit. Primero muestra qué se actualizará, qué no se encontró y qué es ambiguo; luego pide confirmación.", "Bulk-updates Kobo submissions from an Excel file, matching each row by _id, _uuid or any unique field. Can also set validation status per row/globally and approve only what is clean per a quality plan. Dry-run report first, then confirmation."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
            const { rows, columns } = readTabularFile(await readFile(input.filePath), input.sheet);
            if (!columns.includes(input.matchColumn)) {
                return {
                    success: false,
                    message: `La columna '${input.matchColumn}' no existe en el Excel. Columnas: ${columns.join(", ")}.`,
                };
            }
            const records = await fetchAll(services, projectUid);
            const resolver = new FieldResolver(records);
            const matchKey = resolver.resolve(input.matchField) ?? input.matchField;
            const schema = await loadSchema(services, projectUid);
            const fieldByKey = new Map();
            for (const field of schema?.fields ?? []) {
                const key = resolver.resolve(field.xpath ?? field.name) ?? resolver.resolve(field.name);
                if (key) {
                    fieldByKey.set(key, field);
                }
            }
            resolver.unresolved.clear();
            const invalidCells = [];
            const invalidIds = new Set();
            const index = new Map();
            for (const record of records) {
                const key = loose(record[matchKey]);
                if (key) {
                    index.set(key, [...(index.get(key) ?? []), record]);
                }
            }
            const writeColumns = columns.filter((column) => column !== input.matchColumn && column !== input.statusColumn);
            const columnTargets = new Map();
            const unmappedColumns = [];
            for (const column of writeColumns) {
                const target = input.columnMap?.[column] ?? column;
                const key = resolver.resolve(target);
                if (key && !key.startsWith("_")) {
                    columnTargets.set(column, key);
                }
                else if (input.columnMap?.[column] || !input.columnMap) {
                    unmappedColumns.push(column);
                }
            }
            const plan = input.planId ? (await loadPlan(services, input.planId)).plan : undefined;
            const toUpdate = [];
            const unchanged = [];
            const notFound = [];
            const ambiguous = [];
            const badStatus = [];
            const seen = new Set();
            for (const row of rows) {
                const key = loose(row[input.matchColumn]);
                const label = text(row[input.matchColumn]);
                if (!key) {
                    continue;
                }
                const matches = index.get(key) ?? [];
                if (matches.length === 0) {
                    notFound.push({ [input.matchColumn]: label });
                    continue;
                }
                if (matches.length > 1 && !input.allowMultiMatch) {
                    ambiguous.push({
                        [input.matchColumn]: label,
                        "_id coincidentes": matches.map((record) => String(record._id)).join(", "),
                    });
                    continue;
                }
                let status = input.setStatus;
                if (input.statusColumn) {
                    const raw = text(row[input.statusColumn]);
                    if (raw) {
                        status = STATUS_WORDS[normalizeText(raw)];
                        if (!status) {
                            badStatus.push({ [input.matchColumn]: label, Estado: raw });
                            continue;
                        }
                    }
                }
                for (const record of matches) {
                    const id = String(record._id);
                    if (seen.has(id)) {
                        continue;
                    }
                    seen.add(id);
                    const patch = {};
                    const before = {};
                    for (const [column, target] of columnTargets) {
                        const value = text(row[column]);
                        if (value === "" && input.skipEmptyCells) {
                            continue;
                        }
                        const coerced = coerceCell(fieldByKey.get(target), value);
                        if (!coerced.ok) {
                            invalidCells.push({
                                _id: id,
                                [input.matchColumn]: label,
                                Columna: column,
                                Campo: target,
                                Valor: value,
                                Motivo: coerced.reason,
                            });
                            invalidIds.add(id);
                            continue;
                        }
                        // Comparación exacta: los espacios sobrantes también son datos que se pueden corregir.
                        const rawCurrent = record[target];
                        const current = rawCurrent === null || rawCurrent === undefined
                            ? ""
                            : typeof rawCurrent === "object"
                                ? text(rawCurrent)
                                : String(rawCurrent);
                        if (current !== coerced.value) {
                            patch[target] = coerced.value;
                            before[target] = record[target];
                        }
                    }
                    const statusChange = status && currentStatusOf(record) !== status ? status : undefined;
                    if (Object.keys(patch).length === 0 && !statusChange && !input.autoLabel && !invalidIds.has(id)) {
                        unchanged.push({ _id: id, [input.matchColumn]: label });
                        continue;
                    }
                    toUpdate.push({ id, patch, before, status });
                }
            }
            const buildReport = (resultLog) => {
                const wb = XLSX.utils.book_new();
                const add = (name, data, headers) => XLSX.utils.book_append_sheet(wb, data.length ? XLSX.utils.json_to_sheet(data) : XLSX.utils.aoa_to_sheet([headers]), name);
                add("Resumen", [
                    { Concepto: "Filas en el Excel", Valor: rows.length },
                    { Concepto: "A actualizar", Valor: toUpdate.length },
                    { Concepto: "Sin cambios", Valor: unchanged.length },
                    { Concepto: "No encontrados", Valor: notFound.length },
                    { Concepto: "Ambiguos", Valor: ambiguous.length },
                    { Concepto: "Estado no reconocido", Valor: badStatus.length },
                    { Concepto: "Celdas con valor inválido (no escritas)", Valor: invalidCells.length },
                    { Concepto: "Columnas sin campo en Kobo", Valor: unmappedColumns.join(", ") },
                ], ["Concepto", "Valor"]);
                add("Actualizar", toUpdate.flatMap((item) => Object.entries(item.patch).length
                    ? Object.entries(item.patch).map(([field, value]) => ({
                        _id: item.id,
                        Campo: field,
                        Antes: text(item.before[field]),
                        Después: text(value),
                        Estado: item.status ?? "",
                    }))
                    : [{ _id: item.id, Campo: "", Antes: "", Después: "", Estado: item.status ?? "" }]), ["_id", "Campo", "Antes", "Después", "Estado"]);
                add("Valores_invalidos", invalidCells, ["_id", "Columna", "Campo", "Valor", "Motivo"]);
                add("Sin_cambios", unchanged, ["_id"]);
                add("No_encontrados", notFound, [input.matchColumn]);
                add("Ambiguos", ambiguous, [input.matchColumn]);
                add("Estado_no_reconocido", badStatus, [input.matchColumn, "Estado"]);
                if (resultLog) {
                    add("Resultado", resultLog, ["_id", "Operación", "Resultado"]);
                }
                return XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
            };
            const params = {
                projectUid,
                filePath: input.filePath,
                matchColumn: input.matchColumn,
                matchField: input.matchField,
                update: toUpdate.length,
                planId: input.planId ?? "",
            };
            const summaryLines = [
                `Filas: ${rows.length} · a actualizar: ${toUpdate.length} · sin cambios: ${unchanged.length} · no encontradas: ${notFound.length} · ambiguas: ${ambiguous.length}`,
                unmappedColumns.length ? `Columnas ignoradas (sin campo en Kobo): ${unmappedColumns.join(", ")}` : "",
            ].filter(Boolean);
            if (!input.confirmationToken) {
                const reportPath = await writeReport(services, `excel-update-preview-${Date.now()}.xlsx`, buildReport(), input.outputPath);
                if (toUpdate.length === 0) {
                    return { success: true, data: { reportPath }, message: [...summaryLines, `Nada que actualizar. Reporte: ${reportPath}`].join("\n") };
                }
                const guard = services.core.confirmationGuard.requireConfirmation(context.sessionId, {
                    toolName: "kobo_excel_update",
                    params,
                    summary: `Actualizar ${toUpdate.length} registros desde Excel`,
                    destructive: false,
                    affectedCount: toUpdate.length,
                    message: [...summaryLines, `Vista previa: ${reportPath}`, "Confirma con el token para aplicar."].join("\n"),
                });
                return guard;
            }
            services.core.confirmationGuard.assertConfirmed(context.sessionId, "kobo_excel_update", params, input.confirmationToken);
            const log = [];
            const failed = new Set();
            let edited = 0;
            const submissions = services.apis.submissions;
            const batchId = services.core.auditStore.createBatchId();
            const editable = toUpdate.filter((item) => Object.keys(item.patch).length > 0);
            await services.core.auditStore.saveBatch({
                batchId,
                toolName: "kobo_excel_update",
                projectUid,
                summary: `Excel ${input.filePath}`,
                createdAt: new Date().toISOString(),
                entries: editable.map((item) => ({
                    submissionId: item.id,
                    action: "update",
                    before: item.before,
                    after: item.patch,
                })),
            });
            for (const group of groupPatches(editable)) {
                const outcome = await submissions.bulkPatchData(projectUid, group.ids, group.patch);
                edited += outcome.succeeded.length;
                for (const failure of outcome.failed) {
                    failed.add(failure.id);
                    log.push({ _id: failure.id, Operación: "Edición", Resultado: `ERROR: ${failure.error}` });
                }
            }
            // Verificación y etiquetado: re-lee, re-analiza solo lo tocado y asigna el estado nativo de Kobo.
            const touched = new Set(toUpdate.filter((item) => !failed.has(item.id)).map((item) => item.id));
            const explicit = new Map(toUpdate.filter((item) => item.status && !failed.has(item.id)).map((item) => [item.id, item.status]));
            const counts = { approved: 0, pending: 0, not_approved: 0 };
            if (input.autoLabel) {
                const outcome = await executeQualityPlan(services, projectUid, plan ?? {}, {
                    actions: DEFAULT_ACTIONS,
                    allowDowngrade: true,
                    toolName: "kobo_excel_update",
                    summary: `Verificación posterior a Excel ${input.filePath}`,
                    onlyIds: touched,
                });
                log.push(...outcome.log);
                counts.approved += outcome.stats.approved;
                counts.pending += outcome.stats.held;
                counts.not_approved += outcome.stats.notApproved;
                // Edición con celdas inválidas: no puede quedar Aprobado aunque el resto esté limpio.
                const forceHold = [...invalidIds].filter((id) => touched.has(id));
                if (forceHold.length > 0) {
                    const held = await submissions.bulkSetValidationStatus(projectUid, forceHold, "pending");
                    for (const id of held.succeeded) {
                        log.push({ _id: id, Operación: "Estado", Resultado: "→ pending (celdas inválidas en el Excel)" });
                    }
                }
            }
            // Estados explícitos del Excel: En espera / No aprobado se respetan siempre; Aprobado solo si no
            // hay verificación automática (con ella, Aprobado lo decide el análisis).
            const byStatus = {
                approved: [],
                pending: [],
                not_approved: [],
            };
            for (const [id, status] of explicit) {
                if (status === "approved" && (input.autoLabel || invalidIds.has(id))) {
                    continue;
                }
                byStatus[status].push(id);
            }
            for (const status of ["approved", "pending", "not_approved"]) {
                if (byStatus[status].length === 0) {
                    continue;
                }
                const outcome = await submissions.bulkSetValidationStatus(projectUid, byStatus[status], status);
                counts[status] += outcome.succeeded.length;
                for (const id of outcome.succeeded) {
                    log.push({ _id: id, Operación: "Estado explícito", Resultado: `→ ${status}` });
                }
                for (const failure of outcome.failed) {
                    log.push({ _id: failure.id, Operación: "Estado explícito", Resultado: `ERROR: ${failure.error}` });
                }
            }
            const reportPath = await writeReport(services, `excel-update-resultado-${Date.now()}.xlsx`, buildReport(log), input.outputPath);
            const errors = log.filter((entry) => String(entry["Resultado"] ?? "").startsWith("ERROR")).length;
            return {
                success: errors === 0,
                data: {
                    edited,
                    approved: counts.approved,
                    held: counts.pending,
                    notApproved: counts.not_approved,
                    invalidCells: invalidCells.length,
                    errors,
                    reportPath,
                    undoBatchId: batchId,
                },
                message: [
                    ...summaryLines,
                    `Editados: ${edited} · Aprobados: ${counts.approved} · En espera: ${counts.pending} · No aprobados: ${counts.not_approved} · celdas inválidas: ${invalidCells.length} · errores: ${errors}`,
                    `Deshacer ediciones: kobo_bulk_edit con snapshotBatchId=${batchId}`,
                    `Reporte: ${reportPath}`,
                ].join("\n"),
            };
        }),
    };
}
//# sourceMappingURL=kobo_excel_update.js.map