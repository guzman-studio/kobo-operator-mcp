import { z } from "zod";

import type { ServerServices } from "../../services.js";
import { prepareSubmissionQuery, resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
import { pickFields } from "./kobo_search_submissions.js";

export function createKoboGetSubmissionTool(services: ServerServices) {
  const inputSchema = z.object({
    projectUid: z.string().optional(),
    submissionId: z.union([z.string().min(1), z.number().int().positive()]),
    /** Si se indica, devuelve solo esos campos (nombre corto o ruta; un grupo trae todo lo que contiene). */
    fields: z.array(z.string()).optional(),
  });

  return {
    name: "kobo_get_submission",
    description: toolDescription(
      "Obtiene todos los detalles visibles de un registro Kobo por ID.",
      "Fetch all visible details of a Kobo submission by ID.",
    ),
    inputSchema,
    handler: async (input: z.infer<typeof inputSchema>, context) =>
      safeToolCall(services, async () => {
        const projectUid = await resolveProjectUid(
          services,
          context.sessionId,
          input.projectUid,
        );
        const submission = await services.apis.submissions.getSubmission(
          projectUid,
          String(input.submissionId),
        );
        if (input.fields?.length) {
          const { fields } = await prepareSubmissionQuery(services, projectUid, { fields: input.fields });
          const picked = pickFields(submission, fields ?? input.fields);
          return {
            success: true,
            data: picked,
            message: services.core.responseFormatter.formatSubmission(picked),
          };
        }
        return {
          success: true,
          data: submission,
          message: services.core.responseFormatter.formatSubmission(submission),
        };
      }),
  };
}
