import { z } from "zod";

import type { ServerServices } from "../../services.js";
import type { KoboSubmission } from "../../types.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";

function previewRows(submissions: KoboSubmission[]): string {
  return submissions
    .slice(0, 3)
    .map(
      (submission, index) =>
        `${index + 1}. ${submission._id} — ${String(
          submission._submission_time ?? "sin fecha",
        )}`,
    )
    .join("\n");
}

export function createKoboBulkDeleteTool(services: ServerServices) {
  const inputSchema = z.object({
    projectUid: z.string().optional(),
    filter: z.record(z.string(), z.unknown()),
    confirmationToken: z.string().optional(),
  });

  return {
    name: "kobo_bulk_delete",
    description: toolDescription(
      "Elimina múltiples registros Kobo por criterio. Siempre requiere confirmación con conteo exacto.",
      "Delete multiple Kobo submissions by filter. Always requires confirmation with exact count.",
    ),
    inputSchema,
    handler: async (input: z.infer<typeof inputSchema>, context) =>
      safeToolCall(services, async () => {
        const projectUid = await resolveProjectUid(
          services,
          context.sessionId,
          input.projectUid,
        );
        const preview = await services.apis.submissions.listSubmissions(projectUid, {
          filters: input.filter,
          limit: 500,
        });
        const affectedCount = preview.results.length;
        const params = {
          projectUid,
          filter: input.filter,
        };

        if (!input.confirmationToken) {
          return services.core.confirmationGuard.requireConfirmation(context.sessionId, {
            toolName: "kobo_bulk_delete",
            params,
            summary: `Eliminar ${affectedCount} registros`,
            destructive: true,
            affectedCount,
            message: `Estoy a punto de eliminar permanentemente ${affectedCount} registros.\n\nMuestra:\n${previewRows(
              preview.results,
            )}\n\n¿Confirmas la eliminación?`,
          });
        }

        services.core.confirmationGuard.assertConfirmed(
          context.sessionId,
          "kobo_bulk_delete",
          params,
          input.confirmationToken,
        );

        const result = await services.apis.submissions.bulkDelete(projectUid, input.filter);
        return {
          success: result.failed === 0,
          data: result,
          message: services.core.responseFormatter.formatBulkResult(
            "eliminar",
            result.deleted,
            result.failed,
            result.failures,
          ),
        };
      }),
  };
}
