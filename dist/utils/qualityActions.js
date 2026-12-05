import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { stableJsonStringify } from "./stableJson.js";
import { analyzeWithAuto } from "./autoQuality.js";
export const DEFAULT_ACTIONS = ["fix", "approve", "hold", "not_approve"];
function plansDir(services) {
    return join(services.config.KOBO_LOCAL_STATE_DIR, "quality-plans");
}
export function reportsDir(services) {
    return join(services.config.KOBO_LOCAL_STATE_DIR, "quality-reports");
}
export async function savePlan(services, stored) {
    await mkdir(plansDir(services), { recursive: true });
    await writeFile(join(plansDir(services), `${stored.planId}.json`), JSON.stringify(stored), "utf8");
}
export async function loadPlan(services, planId) {
    if (!/^[0-9a-f-]{36}$/iu.test(planId)) {
        throw new Error("planId inválido.");
    }
    try {
        return JSON.parse(await readFile(join(plansDir(services), `${planId}.json`), "utf8"));
    }
    catch {
        throw new Error(`No existe el plan ${planId}. Ejecuta primero kobo_quality_audit.`);
    }
}
export function newPlanId() {
    return randomUUID();
}
export async function loadSchema(services, projectUid) {
    try {
        return await services.apis.forms.getProjectSchema(projectUid);
    }
    catch {
        return undefined; // sin esquema el análisis sigue funcionando solo con los datos
    }
}
export async function fetchAll(services, projectUid) {
    return services.apis.submissions.listAllSubmissions(projectUid, {});
}
/** Agrupa parches idénticos para enviar un solo PATCH masivo por grupo. */
export function groupPatches(items) {
    const groups = new Map();
    for (const item of items) {
        if (Object.keys(item.patch).length === 0) {
            continue;
        }
        const key = stableJsonStringify(item.patch);
        const group = groups.get(key) ?? { patch: item.patch, ids: [] };
        group.ids.push(item.id);
        groups.set(key, group);
    }
    return [...groups.values()];
}
/**
 * Ejecuta el plan en 3 fases: corregir → re-analizar sobre los datos reales → cambiar estados.
 * Nunca elimina: los duplicados quedan 'No aprobado'. El estado "Aprobado" solo se asigna a lo que sigue limpio
 * DESPUÉS de editar.
 */
export async function executeQualityPlan(services, projectUid, plan, options) {
    const actions = new Set(options.actions);
    const submissions = services.apis.submissions;
    const schema = await loadSchema(services, projectUid);
    const recordsBefore = await fetchAll(services, projectUid);
    const analysisBefore = analyzeWithAuto(recordsBefore, plan, schema);
    const log = [];
    const stats = {
        fixed: 0,
        fixFailed: 0,
        verifyFailed: 0,
        approved: 0,
        held: 0,
        notApproved: 0,
        statusFailed: 0,
        skippedProtected: 0,
    };
    const snapshot = [];
    // Fase 1 · correcciones
    const failedFix = new Set();
    if (actions.has("fix")) {
        const fixable = analysisBefore.results.filter((result) => !result.excluded &&
            result.bucket === "corregir" &&
            (!options.onlyIds || options.onlyIds.has(result.id)));
        for (const group of groupPatches(fixable.map((r) => ({ id: r.id, patch: r.patch })))) {
            const outcome = await submissions.bulkPatchData(projectUid, group.ids, group.patch);
            for (const id of outcome.succeeded) {
                stats.fixed += 1;
                const result = fixable.find((item) => item.id === id);
                snapshot.push({
                    submissionId: id,
                    action: "update",
                    before: result.before,
                    after: result.patch,
                    details: { rules: result.issues.map((issue) => issue.rule) },
                });
                log.push({ _id: id, Operación: "Corrección", Resultado: JSON.stringify(result.patch) });
            }
            for (const failure of outcome.failed) {
                stats.fixFailed += 1;
                failedFix.add(failure.id);
                log.push({ _id: failure.id, Operación: "Corrección", Resultado: `ERROR: ${failure.error}` });
            }
        }
    }
    let batchId;
    const updates = snapshot.filter((entry) => entry.action === "update");
    if (updates.length > 0) {
        batchId = services.core.auditStore.createBatchId();
        await services.core.auditStore.saveBatch({
            batchId,
            toolName: options.toolName,
            projectUid,
            summary: options.summary,
            createdAt: new Date().toISOString(),
            entries: updates,
        });
    }
    // Fase 2 · re-análisis con los datos reales ya editados
    const recordsAfter = stats.fixed > 0 ? await fetchAll(services, projectUid) : recordsBefore;
    const analysisAfter = stats.fixed > 0 ? analyzeWithAuto(recordsAfter, plan, schema) : analysisBefore;
    // Verificación por relectura: lo que Kobo guardó debe ser lo que se pidió escribir.
    if (stats.fixed > 0) {
        const afterById = new Map(recordsAfter.map((record) => [String(record._id), record]));
        for (const result of analysisBefore.results) {
            if (result.excluded || result.bucket !== "corregir" || failedFix.has(result.id)) {
                continue;
            }
            const saved = afterById.get(result.id);
            const mismatch = Object.entries(result.patch).find(([key, value]) => String(saved?.[key] ?? "").trim() !== String(value ?? "").trim());
            if (mismatch) {
                failedFix.add(result.id);
                stats.verifyFailed += 1;
                log.push({
                    _id: result.id,
                    Operación: "Verificación",
                    Resultado: `NO COINCIDE tras escribir: '${mismatch[0]}' esperado '${String(mismatch[1])}', Kobo tiene '${String(saved?.[mismatch[0]] ?? "")}'`,
                });
            }
        }
    }
    // Fase 3 · estados de validación
    const wanted = { approved: [], pending: [], not_approved: [] };
    const wantsStatus = (target) => target === "approved"
        ? actions.has("approve")
        : target === "pending"
            ? actions.has("hold")
            : actions.has("not_approve");
    for (const result of analysisAfter.results) {
        if (result.excluded || (options.onlyIds && !options.onlyIds.has(result.id))) {
            continue;
        }
        // Lo que sigue en "corregir" tras editar (o cuya edición falló) no está verificado → En espera.
        const verified = result.bucket === "aprobar" && !failedFix.has(result.id);
        const target = verified
            ? "approved"
            : result.bucket === "corregir"
                ? "pending"
                : result.targetStatus;
        const current = result.currentStatus;
        if (!wantsStatus(target)) {
            continue;
        }
        if (current === "approved" &&
            target !== "approved" &&
            !options.allowDowngrade) {
            stats.skippedProtected += 1;
            log.push({
                _id: result.id,
                Operación: "Estado",
                Resultado: `OMITIDO: ya está Aprobado y el plan lo dejaría '${target}' (usa allowDowngrade para permitirlo). ${result.reasons.join(" | ")}`,
            });
            continue;
        }
        const sameAsCurrent = (target === "approved" && current === "approved") ||
            (target === "pending" && current === "pending") ||
            (target === "not_approved" && current === "not_approved");
        if (!sameAsCurrent) {
            wanted[target].push(result.id);
        }
    }
    for (const target of ["approved", "pending", "not_approved"]) {
        if (wanted[target].length === 0) {
            continue;
        }
        const outcome = await submissions.bulkSetValidationStatus(projectUid, wanted[target], target);
        for (const id of outcome.succeeded) {
            if (target === "approved")
                stats.approved += 1;
            else if (target === "pending")
                stats.held += 1;
            else
                stats.notApproved += 1;
            log.push({ _id: id, Operación: "Estado", Resultado: `→ ${target}` });
        }
        for (const failure of outcome.failed) {
            stats.statusFailed += 1;
            log.push({ _id: failure.id, Operación: "Estado", Resultado: `ERROR: ${failure.error}` });
        }
    }
    return { analysisBefore, analysisAfter, recordsAfter, log, stats, batchId };
}
export async function writeReport(services, fileName, buffer, outputPath) {
    const target = outputPath ?? join(reportsDir(services), fileName);
    await mkdir(join(target, ".."), { recursive: true });
    await writeFile(target, buffer);
    return target;
}
//# sourceMappingURL=qualityActions.js.map