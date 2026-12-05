import { z } from "zod";

import type { ServerServices } from "../../services.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";

export function createKoboUpsertSubmissionTool(services: ServerServices) {
  const inputSchema = z.object({
    projectUid: z.string().optional(),
    matchBy: z.array(z.string().min(1)).min(1),
    record: z.record(z.string(), z.unknown()).optional(),
    data: z.record(z.string(), z.unknown()).optional(),
  });

  return {
    name: "kobo_upsert_submission",
    description: toolDescription(
      "Busca una coincidencia exacta por los campos indicados en 'matchBy'; si no existe crea un registro y si existe uno solo lo actualiza.",
      "Find an exact match using the fields listed in 'matchBy'; create a new submission if none exists, or update it if exactly one match is found.",
    ),
    inputSchema,
    handler: async (input: z.infer<typeof inputSchema>, context) =>
      safeToolCall(services, async () => {
        const projectUid = await resolveProjectUid(
          services,
          context.sessionId,
          input.projectUid,
        );
        const record = input.record ?? input.data ?? {};

        if (Object.keys(record).length === 0) {
          throw new Error("Debes enviar al menos un campo en 'record' o 'data'.");
        }

        const result = await services.apis.submissions.upsertSubmission(
          projectUid,
          record,
          input.matchBy,
        );

        return {
          success: result.mode !== "ambiguous",
          data: result,
          ...(result.mode === "ambiguous" && result.candidates
            ? {
                candidates: result.candidates.map((candidate) => ({
                  id: String(candidate._id),
                  label: `Registro ${candidate._id}`,
                  score: 1,
                  preview: Object.fromEntries(
                    input.matchBy.map((field) => [field, String(candidate[field] ?? "—")]),
                  ),
                })),
              }
            : {}),
          message: services.core.responseFormatter.formatUpsertResult(result),
        };
      }),
  };
}
