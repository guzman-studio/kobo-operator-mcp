import { z } from "zod";
import { expandPath } from "../../utils/recordPath.js";
import { applyCase, clusterValues } from "../../utils/valueClusters.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
/**
 * Propone cómo unificar los valores de un campo de texto libre (nombres, comunidades, etc.): agrupa
 * variantes por mayúsculas, espacios, tildes, errores de tecla y nombres incompletos, elige la forma más
 * usada y devuelve la lista de cambios para `kobo_apply_changes`. No escribe nada: el mapa se revisa antes.
 */
export function createKoboNormalizeValuesTool(services) {
    const inputSchema = z.object({
        projectUid: z.string().optional(),
        /** Ruta del campo; con `[*]` recorre las filas de un grupo repetible (p. ej. `grupo/rep[*]/nombre`). */
        field: z.string().min(1),
        caseMode: z.enum(["title", "upper", "lower", "keep"]).default("title"),
        /** Similitud mínima (0-1) para considerar dos valores el mismo con error de tecla. */
        threshold: z.number().min(0.5).max(1).default(0.93),
        /** También une nombres incompletos (todas sus palabras aparecen en otro valor más completo). */
        allowSubset: z.boolean().default(false),
        /** Fuerza el valor final: valor original → valor deseado. */
        overrides: z.record(z.string(), z.string()).optional(),
        validationStatus: z.enum(["approved", "rejected", "pending", "not_approved", "all"]).default("all"),
        filters: z.record(z.string(), z.unknown()).optional(),
        /** Máximo de grupos/cambios devueltos en la respuesta (lo demás se omite con aviso). */
        inlineLimit: z.number().int().min(1).max(2000).default(300),
    });
    return {
        name: "kobo_normalize_values",
        description: toolDescription("Propone unificar los valores de un campo de texto (mayúsculas, espacios, tildes, errores de tecla, nombres incompletos), también en repeticiones con [*]. Devuelve los grupos y la lista de cambios para kobo_apply_changes; no escribe nada.", "Propose unifying the values of a text field (case, spaces, accents, typos, incomplete names), also inside repeats using [*]. Returns the groups and a change list for kobo_apply_changes; writes nothing."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
            const records = (await services.apis.submissions.listAllSubmissions(projectUid, {
                validationStatus: input.validationStatus,
                ...(input.filters ? { filters: input.filters } : {}),
            }));
            const occurrences = [];
            const counts = new Map();
            for (const record of records) {
                for (const found of expandPath(record, input.field)) {
                    if (found.value !== undefined && found.value.trim() !== "") {
                        occurrences.push({ submissionId: String(record._id), path: found.path, value: found.value });
                        counts.set(found.value, (counts.get(found.value) ?? 0) + 1);
                    }
                }
            }
            const groups = clusterValues(counts, { threshold: input.threshold, allowSubset: input.allowSubset, caseMode: input.caseMode });
            const target = new Map();
            for (const group of groups) {
                for (const variant of group.variants) {
                    target.set(variant.value, input.overrides?.[variant.value] ?? group.canonical);
                }
            }
            const changes = new Map();
            for (const occurrence of occurrences) {
                const wanted = target.get(occurrence.value) ?? applyCase(occurrence.value, input.caseMode);
                if (wanted !== occurrence.value) {
                    const item = changes.get(occurrence.submissionId) ?? { submissionId: occurrence.submissionId, changes: {}, expect: {} };
                    item.changes[occurrence.path] = wanted;
                    item.expect[occurrence.path] = occurrence.value;
                    changes.set(occurrence.submissionId, item);
                }
            }
            const merged = groups.filter((group) => group.variants.length > 1 || group.variants[0].value !== group.canonical);
            const plan = [...changes.values()];
            const inline = plan.slice(0, input.inlineLimit);
            const changedFields = plan.reduce((sum, item) => sum + Object.keys(item.changes).length, 0);
            return {
                success: true,
                data: {
                    valoresDistintos: counts.size,
                    ocurrencias: occurrences.length,
                    gruposConCambios: merged.length,
                    camposACambiar: changedFields,
                    grupos: merged.slice(0, input.inlineLimit).map((group) => ({
                        final: group.canonical,
                        variantes: group.variants.map((variant) => `${variant.value} (${variant.count})`),
                    })),
                    cambios: inline,
                    cambiosOmitidosEnRespuesta: plan.length - inline.length,
                },
                message: `${counts.size} valor(es) distintos en ${occurrences.length} ocurrencia(s); ${merged.length} grupo(s) con cambios y ${changedFields} campo(s) por unificar en ${plan.length} envío(s).` +
                    (plan.length > 0
                        ? "\nRevisa los grupos (usa `overrides` para corregir alguno) y pasa `cambios` a kobo_apply_changes."
                        : "\nNo hay nada que unificar."),
            };
        }),
    };
}
//# sourceMappingURL=kobo_normalize_values.js.map