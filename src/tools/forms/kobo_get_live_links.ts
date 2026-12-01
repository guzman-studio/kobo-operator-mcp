import { z } from "zod";

import type { ServerServices } from "../../services.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";

export function createKoboGetLiveLinksTool(services: ServerServices) {
  const inputSchema = z.object({
    projectUid: z.string().optional(),
  });

  return {
    name: "kobo_get_live_links",
    description: toolDescription(
      "Devuelve los links operativos del formulario: Enketo, envío único, preview, offline y enlaces públicos cuando existan.",
      "Return the operational form links: Enketo, single-use submission, preview, offline, and public links when available.",
    ),
    inputSchema,
    handler: async (input: z.infer<typeof inputSchema>, context) =>
      safeToolCall(services, async () => {
        const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
        const links = await services.apis.forms.getLiveLinks(projectUid);
        return {
          success: true,
          data: links,
          message: services.core.responseFormatter.formatLiveLinks(links),
        };
      }),
  };
}
