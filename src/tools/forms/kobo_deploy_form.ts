import { z } from "zod";

import type { ServerServices } from "../../services.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";

export function createKoboDeployFormTool(services: ServerServices) {
  const inputSchema = z.object({
    projectUid: z.string().optional(),
  });

  return {
    name: "kobo_deploy_form",
    description: toolDescription(
      "Despliega un formulario Kobo para que acepte envíos.",
      "Deploy a Kobo form so it can accept submissions.",
    ),
    inputSchema,
    handler: async (input: z.infer<typeof inputSchema>, context) =>
      safeToolCall(services, async () => {
        const projectUid = await resolveProjectUid(
          services,
          context.sessionId,
          input.projectUid,
        );
        const deployment = await services.apis.forms.getDeployment(projectUid).catch(() => undefined);
        if (deployment && Object.keys(deployment).length > 0) {
          await services.apis.forms.redeployForm(projectUid);
        } else {
          await services.apis.forms.deployForm(projectUid);
        }
        return {
          success: true,
          message: `El formulario del proyecto '${projectUid}' fue desplegado correctamente.`,
        };
      }),
  };
}
