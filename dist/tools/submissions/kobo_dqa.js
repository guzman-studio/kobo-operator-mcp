import { z } from "zod";
import { DEFAULT_WEIGHTS, evaluateDqa, } from "../../utils/dqaScorer.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
import { submissionQueryShape } from "./submissionQuerySchemas.js";
// ─── Input Schema ─────────────────────────────────────────────────────────────
const inputSchema = z.object({
    projectUid: z.string().optional().describe("UID del proyecto en KoboToolbox"),
    mode: z
        .enum([
        "profile",
        "scan",
        "remediate",
        "auto_classify",
        "explain_record",
        "approve_clean",
        "reject_flagged",
        "fix",
        "report",
    ])
        .default("scan")
        .describe("Modo operativo: 'scan'/'profile' (diagnóstico científico multidimensional), 'remediate'/'auto_classify' (asigna estados en Kobo según Qi), 'explain_record' (desglose dimensional exacto de un registro)"),
    submissionId: z
        .union([z.string(), z.number()])
        .optional()
        .describe("ID del registro específico a desglosar (requerido para 'explain_record')"),
    skipConfirmation: z
        .boolean()
        .default(false)
        .describe("Si true, omite la solicitud interactiva de confirmación al reclasificar"),
    autoFix: z
        .boolean()
        .default(false)
        .describe("Alias de skipConfirmation para aplicar correcciones automáticas"),
    confirmationToken: z.string().optional().describe("Token de confirmación de 2 pasos"),
    pageSize: z.number().int().positive().max(500).default(500).describe("Tamaño de lote para paginación"),
    ...submissionQueryShape,
});
// ─── Paginación y Carga de Datos ──────────────────────────────────────────────
async function fetchAllSubmissions(services, projectUid, input) {
    const pageSize = input.pageSize;
    let offset = 0;
    const allSubmissions = [];
    while (true) {
        const page = await services.apis.submissions.listSubmissions(projectUid, {
            query: input.query,
            filters: input.filters,
            dateRange: input.dateRange,
            validationStatus: input.validationStatus && input.validationStatus !== "all"
                ? input.validationStatus
                : undefined,
            limit: pageSize,
            offset,
        });
        allSubmissions.push(...page.results);
        if (allSubmissions.length >= page.count || page.results.length < pageSize || page.results.length === 0) {
            break;
        }
        offset += pageSize;
    }
    return allSubmissions;
}
// ─── Generación de Reportes Ejecutivos ─────────────────────────────────────────
function formatDqaExecutiveReport(scoring, projectName) {
    const { summary, profile } = scoring;
    const lines = [];
    const pct = (n) => summary.totalRecords > 0 ? ` (${((n / summary.totalRecords) * 100).toFixed(1)}%)` : "";
    lines.push(`🔬 REPORTE CIENTÍFICO DE CALIDAD DE DATOS (DQA)${projectName ? ` — ${projectName}` : ""}`);
    lines.push(`Total de observaciones analizadas: ${summary.totalRecords}`);
    lines.push("");
    lines.push("📈 MÉTRICAS GLOBALES DEL ÍNDICE DE CALIDAD (Q_i):");
    lines.push(`  • Media aritmética: ${summary.meanScore.toFixed(3)}`);
    lines.push(`  • Mediana (Q50):    ${summary.medianScore.toFixed(3)}`);
    lines.push(`  • Rango observacional: [${summary.minScore.toFixed(3)}, ${summary.maxScore.toFixed(3)}]`);
    lines.push("");
    lines.push("📊 DISTRIBUCIÓN POR UMBRALES NORMATIVOS:");
    lines.push(`  ✅ Conformes (Q_i ≥ 0.85):        ${summary.approvedCount}${pct(summary.approvedCount)} → Aprobación directa`);
    lines.push(`  🟡 Desvío moderado (0.55 ≤ Q_i < 0.85): ${summary.pendingCount}${pct(summary.pendingCount)} → Auditoría requerida (Pending)`);
    lines.push(`  🔴 No conformes (Q_i < 0.55):     ${summary.notApprovedCount}${pct(summary.notApprovedCount)} → Rechazo sugerido (Not Approved)`);
    lines.push("");
    lines.push("📐 HISTOGRAMA DE FRECUENCIA DEL TENSOR DE INTEGRIDAD:");
    for (const bin of summary.scoreHistogram) {
        const bar = "█".repeat(Math.round((bin.count / (summary.totalRecords || 1)) * 25));
        lines.push(`  ${bin.bin.padEnd(16)} | ${bar.padEnd(25)} ${bin.count}`);
    }
    lines.push("");
    lines.push("🧪 PENALIZACIÓN PROMEDIO POR LAS 6 DIMENSIONES MATRICIALES:");
    const avg = summary.dimensionAveragePenalties;
    lines.push(`  1. Completitud (Sparsity & Omission):    ē = ${avg.completitud.toFixed(3)}`);
    lines.push(`  2. Unicidad & Colisiones (Hash & Keys): ē = ${avg.unicidad.toFixed(3)}`);
    lines.push(`  3. Distribuciones (Z-mod & Centinelas): ē = ${avg.distribucion.toFixed(3)}`);
    lines.push(`  4. Integridad Estructural (Repeats):    ē = ${avg.estructural.toFixed(3)}`);
    lines.push(`  5. Topología Temporal (Speeding/Overlap):ē = ${avg.temporal.toFixed(3)}`);
    lines.push(`  6. Entropía & Geodesia (Shannon/GPS):   ē = ${avg.entropia.toFixed(3)}`);
    lines.push("");
    lines.push("🔍 PROPIEDADES INFERIDAS DEL ESQUEMA:");
    lines.push(`  • Llaves de unicidad candidatas (ρ ≥ 0.95): ${profile.candidateKeys.length > 0 ? profile.candidateKeys.join(", ") : "Ninguna detectada"}`);
    lines.push(`  • Variables cuantitativas continuas:        ${profile.quantitativeFields.length}`);
    lines.push(`  • Bloques categóricos uniformes (Shannon):  ${profile.categoricalBlocks.length}`);
    lines.push(`  • Sub-matrices de repeat groups:            ${profile.repeatGroups.length}`);
    lines.push("");
    lines.push("Acciones recomendadas:");
    lines.push("  1. Usar 'mode: remediate' para clasificar masivamente en KoBo según Q_i.");
    lines.push("  2. Usar 'mode: explain_record' con submissionId para auditar una fila en detalle.");
    return lines.join("\n");
}
function formatRecordExplanation(evaluation) {
    const lines = [];
    lines.push(`🔎 DESGLOSE CIENTÍFICO DE REGISTRO: ID ${evaluation.submissionId}`);
    lines.push(`Índice Global Q_i: ${evaluation.score.toFixed(3)} | Clasificación: ${evaluation.status.toUpperCase()}`);
    lines.push("");
    lines.push("Tensor de Penalización e_i = [completitud, unicidad, distribucion, estructural, temporal, entropia]:");
    const t = evaluation.tensor;
    lines.push(`  • Completitud (e_1):   ${t.completitud.toFixed(3)}`);
    for (const exp of evaluation.explanations.completitud) {
        lines.push(`    ↳ ${exp}`);
    }
    lines.push(`  • Unicidad (e_2):      ${t.unicidad.toFixed(3)}`);
    for (const exp of evaluation.explanations.unicidad) {
        lines.push(`    ↳ ${exp}`);
    }
    lines.push(`  • Distribución (e_3):  ${t.distribucion.toFixed(3)}`);
    for (const exp of evaluation.explanations.distribucion) {
        lines.push(`    ↳ ${exp}`);
    }
    lines.push(`  • Estructural (e_4):   ${t.estructural.toFixed(3)}`);
    for (const exp of evaluation.explanations.estructural) {
        lines.push(`    ↳ ${exp}`);
    }
    lines.push(`  • Temporal (e_5):      ${t.temporal.toFixed(3)}`);
    for (const exp of evaluation.explanations.temporal) {
        lines.push(`    ↳ ${exp}`);
    }
    lines.push(`  • Entropía/GPS (e_6):  ${t.entropia.toFixed(3)}`);
    for (const exp of evaluation.explanations.entropia) {
        lines.push(`    ↳ ${exp}`);
    }
    return lines.join("\n");
}
// ─── Tool Factory ─────────────────────────────────────────────────────────────
export function createKoboDqaTool(services) {
    return {
        name: "kobo_dqa",
        description: toolDescription("Motor Científico y Matemático Universal de Calidad de Datos (DQA) para KoboToolbox. Agnóstico a esquemas XLSForm: evalúa las 6 dimensiones matriciales (completitud, colisiones de unicidad, Z-score modificado/MAD, consistencia repeat groups, solapamiento/velocidad temporal y entropía de Shannon/clustering GPS). Computa el índice escalar Qi in [0, 1] por observación, genera reportes ejecutivos, clasifica nativamente en Kobo (approved/pending/not_approved) y desglosa el tensor de penalización por registro.", "Universal Scientific Data Quality Assurance (DQA) engine for KoboToolbox. Schema-agnostic: evaluates 6 matrix dimensions (completeness, uniqueness collisions, modified Z-score/MAD, repeat groups structural integrity, temporal speed/overlap, and Shannon entropy/spatial clustering). Computes scalar score Qi in [0, 1] per observation, generates executive reports, classifies validation status in Kobo, and explains tensor breakdown per record."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
            // Fetch schema and submissions
            const schema = await services.apis.forms.getProjectSchema(projectUid);
            const submissions = await fetchAllSubmissions(services, projectUid, input);
            if (submissions.length === 0) {
                return {
                    success: true,
                    data: { totalAnalyzed: 0 },
                    message: "No se encontraron registros para analizar con los filtros proporcionados.",
                };
            }
            // Run universal mathematical evaluation
            const scoring = evaluateDqa(schema, submissions, DEFAULT_WEIGHTS);
            // ── 1. MODO EXPLAIN RECORD ────────────────────────────────────────────
            if (input.mode === "explain_record") {
                if (!input.submissionId) {
                    return {
                        success: false,
                        message: "Debe proporcionar 'submissionId' para utilizar el modo 'explain_record'.",
                    };
                }
                const targetId = String(input.submissionId);
                const evaluation = scoring.evaluations.find((e) => e.submissionId === targetId);
                if (!evaluation) {
                    return {
                        success: false,
                        message: `No se encontró la observación con ID ${targetId} en el proyecto.`,
                    };
                }
                return {
                    success: true,
                    data: evaluation,
                    message: formatRecordExplanation(evaluation),
                };
            }
            // ── 2. MODO PROFILE / SCAN / REPORT ───────────────────────────────────
            if (input.mode === "scan" || input.mode === "profile" || input.mode === "report") {
                const project = await services.apis.projects.getProject(projectUid).catch(() => null);
                const projectName = project?.name ?? projectUid;
                return {
                    success: true,
                    data: scoring,
                    message: formatDqaExecutiveReport(scoring, projectName),
                };
            }
            // ── 3. MODO REMEDIATE / AUTO_CLASSIFY / FIX / APPROVE_CLEAN / REJECT_FLAGGED
            const isApproveClean = input.mode === "approve_clean";
            const isRejectFlagged = input.mode === "reject_flagged";
            let targetsToUpdate = [];
            if (isApproveClean) {
                targetsToUpdate = scoring.evaluations
                    .filter((e) => e.status === "approved")
                    .map((e) => ({ id: e.submissionId, targetStatus: "approved" }));
            }
            else if (isRejectFlagged) {
                targetsToUpdate = scoring.evaluations
                    .filter((e) => e.status === "not_approved")
                    .map((e) => ({ id: e.submissionId, targetStatus: "not_approved" }));
            }
            else {
                // remediate / auto_classify / fix
                targetsToUpdate = scoring.evaluations.map((e) => ({
                    id: e.submissionId,
                    targetStatus: e.status,
                }));
            }
            if (targetsToUpdate.length === 0) {
                return {
                    success: true,
                    data: { updatedCount: 0 },
                    message: "No hay registros aplicables para actualizar con el modo seleccionado.",
                };
            }
            // Seguridad de confirmación interactiva
            const canBypassConfirmation = Boolean(input.skipConfirmation || input.autoFix);
            if (!input.confirmationToken && !canBypassConfirmation) {
                const approvedCount = targetsToUpdate.filter((t) => t.targetStatus === "approved").length;
                const pendingCount = targetsToUpdate.filter((t) => t.targetStatus === "pending").length;
                const notApprovedCount = targetsToUpdate.filter((t) => t.targetStatus === "not_approved").length;
                const summaryText = [
                    `🔬 RECLASIFICACIÓN CIENTÍFICA DQA (${input.mode}):`,
                    `Total de registros a sincronizar en KoBoToolbox: ${targetsToUpdate.length}`,
                    `  ✅ Aprobados (Q_i ≥ 0.85):        ${approvedCount}`,
                    `  🟡 Auditoría/Pending (0.55 ≤ Q_i < 0.85): ${pendingCount}`,
                    `  🔴 No conformes (Q_i < 0.55):     ${notApprovedCount}`,
                    ``,
                    `¿Deseas aplicar estos cambios de estado directamente al servidor de Kobo?`,
                ].join("\n");
                return services.core.confirmationGuard.requireConfirmation(context.sessionId, {
                    toolName: "kobo_dqa",
                    params: { projectUid, mode: input.mode, count: targetsToUpdate.length },
                    summary: `Reclasificación DQA de ${targetsToUpdate.length} observaciones`,
                    destructive: true,
                    affectedCount: targetsToUpdate.length,
                    message: summaryText,
                });
            }
            if (!canBypassConfirmation && input.confirmationToken) {
                services.core.confirmationGuard.assertConfirmed(context.sessionId, "kobo_dqa", { projectUid, mode: input.mode, count: targetsToUpdate.length }, input.confirmationToken);
            }
            // Ejecutar actualización en KoBoToolbox con llamadas masivas por estado
            let updatedCount = 0;
            let failedCount = 0;
            const failures = [];
            for (const status of ["approved", "pending", "not_approved"]) {
                const ids = targetsToUpdate.filter((t) => t.targetStatus === status).map((t) => t.id);
                if (ids.length === 0) {
                    continue;
                }
                const outcome = await services.apis.submissions.bulkSetValidationStatus(projectUid, ids, status);
                updatedCount += outcome.succeeded.length;
                failedCount += outcome.failed.length;
                failures.push(...outcome.failed.map((failure) => `${failure.id}: ${failure.error}`));
            }
            return {
                success: failedCount === 0,
                data: {
                    updatedCount,
                    failedCount,
                    failures: failures.slice(0, 10),
                    summary: scoring.summary,
                },
                message: [
                    `✅ Reclasificación DQA completada: ${updatedCount} registros actualizados.`,
                    failedCount > 0 ? `⚠️ Advertencia: ${failedCount} fallaron al actualizar.` : "",
                ]
                    .filter(Boolean)
                    .join("\n"),
            };
        }),
    };
}
//# sourceMappingURL=kobo_dqa.js.map