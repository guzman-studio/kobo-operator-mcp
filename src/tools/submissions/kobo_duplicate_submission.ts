import { z } from "zod";

import type { ServerServices } from "../../services.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";

export function createKoboDuplicateSubmissionTool(services: ServerServices) {
  const inputSchema = z.object({
    projectUid: z.string().optional(),
    submissionId: z.union([z.string().min(1), z.number().int().positive()]),
    overrides: z.record(z.string(), z.unknown()).optional(),
  });

  return {
    name: "kobo_duplicate_submission",
    description: toolDescription(
      "Duplica un registro existente y permite sobrescribir campos antes de guardarlo como nuevo envío.",
      "Duplicate an existing submission and optionally override fields before saving it as a new record.",
    ),
    inputSchema,
    handler: async (input: z.infer<typeof inputSchema>, context) =>
      safeToolCall(services, async () => {
        const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
        const duplicated = await services.apis.submissions.duplicateSubmission(
          projectUid,
          String(input.submissionId),
          input.overrides ?? {},
        );

        return {
          success: true,
          data: duplicated,
          message:
            typeof duplicated === "object" && duplicated !== null && "_id" in duplicated
              ? `Registro duplicado correctamente.\n\n${services.core.responseFormatter.formatSubmission(duplicated as any)}`
              : "El registro fue duplicado correctamente en Kobo.",
        };
      }),
  };
}
