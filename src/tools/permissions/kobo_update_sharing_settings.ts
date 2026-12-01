import { z } from "zod";

import type { ServerServices } from "../../services.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";

function buildSummary(input: {
  allowAnonymousSubmission?: boolean;
  publicForm?: boolean;
  publicSubmissions?: boolean;
}): string {
  const changes = [
    input.allowAnonymousSubmission !== undefined
      ? `envíos sin login=${input.allowAnonymousSubmission ? "sí" : "no"}`
      : "",
    input.publicForm !== undefined ? `formulario público=${input.publicForm ? "sí" : "no"}` : "",
    input.publicSubmissions !== undefined
      ? `datos públicos=${input.publicSubmissions ? "sí" : "no"}`
      : "",
  ].filter(Boolean);

  return changes.join(", ");
}

export function createKoboUpdateSharingSettingsTool(services: ServerServices) {
  const inputSchema = z.object({
    projectUid: z.string().optional(),
    allowAnonymousSubmission: z.boolean().optional(),
    publicForm: z.boolean().optional(),
    publicSubmissions: z.boolean().optional(),
    confirmationToken: z.string().optional(),
  });

  return {
    name: "kobo_update_sharing_settings",
    description: toolDescription(
      "Actualiza la visibilidad del formulario y si acepta envíos sin autenticación usando los permisos de AnonymousUser.",
      "Update form visibility and anonymous submission access by syncing AnonymousUser permissions.",
    ),
    inputSchema,
    handler: async (input: z.infer<typeof inputSchema>, context) =>
      safeToolCall(services, async () => {
        const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
        if (
          input.allowAnonymousSubmission === undefined &&
          input.publicForm === undefined &&
          input.publicSubmissions === undefined
        ) {
          throw new Error("Debes indicar al menos una configuración de sharing para actualizar.");
        }

        const params = {
          projectUid,
          allowAnonymousSubmission: input.allowAnonymousSubmission,
          publicForm: input.publicForm,
          publicSubmissions: input.publicSubmissions,
        };

        if (!input.confirmationToken) {
          return services.core.confirmationGuard.requireConfirmation(context.sessionId, {
            toolName: "kobo_update_sharing_settings",
            params,
            summary: `Actualizar sharing del proyecto (${buildSummary(input)})`,
            destructive: false,
            message:
              "Estoy a punto de cambiar la visibilidad pública/autenticación del proyecto. Esto afecta quién puede ver o enviar datos.\n\n¿Confirmas el cambio?",
          });
        }

        services.core.confirmationGuard.assertConfirmed(
          context.sessionId,
          "kobo_update_sharing_settings",
          params,
          input.confirmationToken,
        );

        const summary = await services.apis.permissions.updateSharingSettings(projectUid, input);
        return {
          success: true,
          data: summary,
          message: `Sharing actualizado correctamente.\n\n${services.core.responseFormatter.formatEffectivePermissions(summary)}`,
        };
      }),
  };
}
