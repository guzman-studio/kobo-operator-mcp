import { z } from "zod";

import type { ServerServices } from "../../services.js";
import type { KoboToolArtifact } from "../../types.js";
import { inferMimeType, toInlineArtifact } from "../../utils/fileInputs.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";

export function createKoboGetFormTool(services: ServerServices) {
  const inputSchema = z.object({
    projectUid: z.string().optional(),
    includeXls: z.boolean().default(false),
    /** summary = proyecto y estructura sin el contenido completo (usa kobo_list_fields para las preguntas); full = todo. */
    view: z.enum(["summary", "full"]).default("summary"),
  });

  return {
    name: "kobo_get_form",
    description: toolDescription(
      "Recupera la definición actual del formulario Kobo. Por defecto devuelve un resumen (proyecto, grupos, repeticiones, listas de opciones y versiones); view=full trae el contenido completo y includeXls adjunta el XLSForm inline. Para las preguntas usa kobo_list_fields.",
      "Fetch the current Kobo form definition. Returns a summary by default (project, groups, repeats, choice lists, versions); view=full returns the full content and includeXls attaches the XLSForm inline. Use kobo_list_fields for questions.",
    ),
    inputSchema,
    handler: async (input: z.infer<typeof inputSchema>, context) =>
      safeToolCall(services, async () => {
        const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
        const form = await services.apis.forms.getFormDefinition(projectUid);
        const artifacts: KoboToolArtifact[] = [];

        if (input.includeXls) {
          const xls = await services.apis.forms.getXlsForm(projectUid);
          const fileName = `${form.project.name.replace(/[^\w-]+/gu, "_") || projectUid}.xlsx`;
          artifacts.push(toInlineArtifact(fileName, inferMimeType(fileName), xls));
        }

        const { content: _content, ...projectWithoutContent } = form.project as typeof form.project & {
          content?: unknown;
        };
        const { fields, choices, ...schemaStructure } = form.schema;
        const data =
          input.view === "full"
            ? form
            : {
                project: projectWithoutContent,
                schema: {
                  ...schemaStructure,
                  fieldCount: fields.length,
                  choiceLists: Object.fromEntries(
                    Object.entries(choices).map(([name, options]) => [name, options.length]),
                  ),
                },
              };

        return {
          success: true,
          data,
          ...(artifacts.length > 0 ? { artifacts } : {}),
          message: `${services.core.responseFormatter.formatSchema(form.schema)}${
            artifacts.length > 0 ? "\n\nSe adjuntó el XLSForm inline." : ""
          }${
            input.view === "summary"
              ? "\n\nResumen: para las preguntas usa kobo_list_fields (search/group/type); para todo el contenido, view=full."
              : ""
          }`,
        };
      }),
  };
}
