import { z } from "zod";

import type { ServerServices } from "../../services.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";

function deleteMessage(
  submissionId: string,
  summary: string,
): string {
  return `Estoy a punto de eliminar permanentemente el registro ${submissionId}.\n${summary}\n\nEsta acción no puede deshacerse. ¿Confirmas la eliminación?`;
}

export function createKoboDeleteSubmissionTool(services: ServerServices) {
  const inputSchema = z.object({
    projectUid: z.string().optional(),
    submissionId: z.union([z.string().min(1), z.number().int().positive()]),
    confirmationToken: z.string().optional(),
  });

  return {
    name: "kobo_delete_submission",
    description: toolDescription(
      "Elimina permanentemente un registro Kobo. Siempre requiere confirmación.",
      "Permanently delete a Kobo submission. Always requires confirmation.",
    ),
    inputSchema,
    handler: async (input: z.infer<typeof inputSchema>, context) =>
      safeToolCall(services, async () => {
        const projectUid = await resolveProjectUid(
          services,
          context.sessionId,
          input.projectUid,
        );
        const submissionId = String(input.submissionId);
        const submission = await services.apis.submissions.getSubmission(projectUid, submissionId);
        const summary = services.core.responseFormatter.formatSubmission(submission);
        const params = {
          projectUid,
          submissionId,
        };

        if (!input.confirmationToken) {
          return services.core.confirmationGuard.requireConfirmation(context.sessionId, {
            toolName: "kobo_delete_submission",
            params,
            summary: `Eliminar el registro ${submissionId}`,
            destructive: true,
            message: deleteMessage(submissionId, summary),
          });
        }

        services.core.confirmationGuard.assertConfirmed(
          context.sessionId,
          "kobo_delete_submission",
          params,
          input.confirmationToken,
        );

        await services.apis.submissions.deleteSubmission(projectUid, submissionId);
        return {
          success: true,
          message: `El registro ${submissionId} fue eliminado correctamente.`,
        };
      }),
  };
}
