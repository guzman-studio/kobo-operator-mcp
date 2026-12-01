import { z } from "zod";

import type { ServerServices } from "../../services.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";

export function createKoboRedeployFormTool(services: ServerServices) {
  const inputSchema = z.object({
    projectUid: z.string().optional(),
  });

  return {
    name: "kobo_redeploy_form",
    description: toolDescription(
      "Redespliega un formulario Kobo después de cambios al XLSForm.",
      "Redeploy a Kobo form after XLSForm changes.",
    ),
    inputSchema,
    handler: async (input: z.infer<typeof inputSchema>, context) =>
      safeToolCall(services, async () => {
        const projectUid = await resolveProjectUid(
          services,
          context.sessionId,
          input.projectUid,
        );
        await services.apis.forms.redeployForm(projectUid);
        return {
          success: true,
          message: `El formulario del proyecto '${projectUid}' fue redesplegado correctamente.`,
        };
      }),
  };
}
