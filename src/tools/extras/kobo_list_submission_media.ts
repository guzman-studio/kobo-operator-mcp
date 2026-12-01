import { z } from "zod";

import type { ServerServices } from "../../services.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";

export function createKoboListSubmissionMediaTool(services: ServerServices) {
  const inputSchema = z.object({
    projectUid: z.string().optional(),
    submissionId: z.union([z.string().min(1), z.number().int().positive()]),
  });

  return {
    name: "kobo_list_submission_media",
    description: toolDescription(
      "Lista archivos o URLs de medios asociados a un registro Kobo.",
      "List media files or URLs associated with a Kobo submission.",
    ),
    inputSchema,
    handler: async (input: z.infer<typeof inputSchema>, context) =>
      safeToolCall(services, async () => {
        const projectUid = await resolveProjectUid(
          services,
          context.sessionId,
          input.projectUid,
        );
        const media = await services.apis.media.listSubmissionMedia(
          projectUid,
          String(input.submissionId),
        );
        return {
          success: true,
          data: media,
          message:
            media.length > 0
              ? media
                  .map((item, index) => `${index + 1}. ${item.fieldName}: ${item.url}`)
                  .join("\n")
              : "No encontré medios asociados a ese registro.",
          nextStep:
            media.length > 0
              ? "Usa kobo_get_media_file con la URL de referencia para descargar o inlinear un archivo."
              : undefined,
        };
      }),
  };
}
