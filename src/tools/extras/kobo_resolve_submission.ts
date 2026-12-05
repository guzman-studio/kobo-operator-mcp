import { z } from "zod";

import type { ServerServices } from "../../services.js";
import type { KoboSubmission } from "../../types.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";

function inferFuseKeys(submission: KoboSubmission | undefined): string[] {
  if (!submission) {
    return ["_submission_time", "_submitted_by"];
  }

  return Object.entries(submission)
    .filter(([, value]) => typeof value === "string")
    .map(([key]) => key);
}

export function createKoboResolveSubmissionTool(services: ServerServices) {
  const inputSchema = z.object({
    projectUid: z.string().optional(),
    query: z.string().min(1),
    filters: z.record(z.string(), z.unknown()).optional(),
    limit: z.number().int().positive().max(100).default(50),
  });

  return {
    name: "kobo_resolve_submission",
    description: toolDescription(
      "Resuelve un registro Kobo por texto aproximado y devuelve una coincidencia única o candidatos claros para revisión.",
      "Resolve a Kobo submission by fuzzy text and return either a unique match or clear candidates for review.",
    ),
    inputSchema,
    handler: async (input: z.infer<typeof inputSchema>, context) =>
      safeToolCall(services, async () => {
        const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
        const response = await services.apis.submissions.listSubmissions(projectUid, {
          filters: input.filters,
          limit: input.limit,
        });

        const resolved = services.core.disambiguationEngine.resolve({
          query: input.query,
          candidates: response.results as Array<Record<string, unknown>>,
          fuseKeys: inferFuseKeys(response.results[0]),
          previewKeys: ["_submission_time", "_submitted_by"],
        });

        if (resolved.resolved && resolved.uniqueMatch) {
          return {
            success: true,
            data: resolved.uniqueMatch,
            message: services.core.responseFormatter.formatSubmission(
              resolved.uniqueMatch as KoboSubmission,
            ),
          };
        }

        if (resolved.candidates) {
          services.core.contextManager.setLastSearchResults(context.sessionId, resolved.candidates);
          return {
            success: true,
            data: response,
            candidates: resolved.candidates,
            message: `${resolved.message}\n\n${services.core.responseFormatter.formatCandidates(
              resolved.candidates,
            )}`,
          };
        }

        return {
          success: false,
          message: resolved.message,
        };
      }),
  };
}
