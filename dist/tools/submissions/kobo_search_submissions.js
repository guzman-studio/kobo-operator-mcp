import { z } from "zod";
import { applySubmissionQuery } from "../../utils/submissionQuery.js";
import { prepareSubmissionQuery, resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
import { submissionQueryShape } from "./submissionQuerySchemas.js";
/** Deja solo los campos pedidos (más el _id) de un envío; admite prefijos de grupo ("g_capital" trae todo el grupo). */
export function pickFields(submission, fields) {
    const picked = {};
    for (const [key, value] of Object.entries(submission)) {
        if (key === "_id" || fields.some((field) => key === field || key.startsWith(`${field}/`))) {
            picked[key] = value;
        }
    }
    return picked;
}
function buildSearchPreview(submissions) {
    return submissions
        .map((submission) => `- ${submission._id}: ${String(submission._submission_time ?? "sin fecha")} · ${submission._submitted_by ?? "sin usuario"}`)
        .join("\n");
}
function inferFuseKeys(submission) {
    if (!submission) {
        return ["_submission_time", "_submitted_by"];
    }
    return Object.entries(submission)
        .filter(([, value]) => typeof value === "string")
        .map(([key]) => key);
}
export function createKoboSearchSubmissionsTool(services) {
    const inputSchema = z.object({
        projectUid: z.string().optional(),
        ...submissionQueryShape,
        fields: z.array(z.string()).optional(),
        limit: z.number().int().positive().max(100).default(20),
        offset: z.number().int().min(0).default(0),
    });
    return {
        name: "kobo_search_submissions",
        description: toolDescription("Busca registros en un proyecto Kobo con filtros y desambiguación cuando hay múltiples candidatos.", "Search submissions in a Kobo project with filters and disambiguation when multiple candidates exist."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
            const prepared = await prepareSubmissionQuery(services, projectUid, input);
            const validationStatus = input.validationStatus && input.validationStatus !== "all"
                ? input.validationStatus
                : undefined;
            let response = await services.apis.submissions.listSubmissions(projectUid, {
                ...prepared,
                validationStatus,
            });
            let fullScan = false;
            // El índice de texto de Kobo no encuentra números ni códigos (p. ej. un IDFICHA): se repite la
            // búsqueda leyendo los envíos que cumplen el resto de filtros y buscando el texto en cada uno.
            if (response.results.length === 0 && input.query) {
                const { query, fields, limit, offset, ...scope } = prepared;
                const all = await services.apis.submissions.listAllSubmissions(projectUid, {
                    ...scope,
                    validationStatus,
                });
                const matches = applySubmissionQuery(all, { query });
                if (matches.length > 0) {
                    const page = matches.slice(offset, offset + limit);
                    response = {
                        count: matches.length,
                        next: null,
                        previous: null,
                        results: fields?.length ? page.map((item) => pickFields(item, fields)) : page,
                    };
                    fullScan = true;
                }
            }
            const submissions = response.results;
            if (submissions.length === 0) {
                return {
                    success: true,
                    data: response,
                    message: "No encontré registros que coincidan con tu búsqueda.",
                };
            }
            const scanNote = fullScan
                ? "\n\n(Coincidencia de texto en cualquier campo, sin índice. Para un valor exacto usa filters con el nombre del campo, p. ej. {\"idficha\": \"123\"}.)"
                : "";
            if (input.query && submissions.length > 1) {
                const resolved = services.core.disambiguationEngine.resolve({
                    query: input.query,
                    candidates: submissions,
                    fuseKeys: inferFuseKeys(submissions[0]),
                    previewKeys: ["_submission_time", "_submitted_by"],
                });
                if (resolved.resolved && resolved.uniqueMatch) {
                    return {
                        success: true,
                        data: resolved.uniqueMatch,
                        message: services.core.responseFormatter.formatSubmission(resolved.uniqueMatch),
                    };
                }
                if (resolved.candidates) {
                    services.core.contextManager.setLastSearchResults(context.sessionId, resolved.candidates);
                    return {
                        success: true,
                        data: response,
                        candidates: resolved.candidates,
                        message: `${resolved.message}\n\n${services.core.responseFormatter.formatCandidates(resolved.candidates)}`,
                    };
                }
            }
            if (submissions.length === 1) {
                return {
                    success: true,
                    data: submissions[0],
                    message: `${services.core.responseFormatter.formatSubmission(submissions[0])}${scanNote}`,
                };
            }
            return {
                success: true,
                data: response,
                message: `Encontré ${response.count} registros.\n\n${buildSearchPreview(submissions)}${scanNote}`,
                nextStep: "Puedes usar kobo_get_submission con el _id exacto, o afinar filtros por campo/fecha/estado de validación.",
            };
        }),
    };
}
//# sourceMappingURL=kobo_search_submissions.js.map