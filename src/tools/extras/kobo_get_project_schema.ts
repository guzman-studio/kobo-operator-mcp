import { z } from "zod";

import type { ServerServices } from "../../services.js";
import { toInlineArtifact } from "../../utils/fileInputs.js";
import {
  buildDataDictionaryEntries,
  dataDictionaryToCsv,
  dataDictionaryToMarkdown,
} from "../../utils/projectSchemaDictionary.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";

export function createKoboGetProjectSchemaTool(services: ServerServices) {
  const inputSchema = z.object({
    projectUid: z.string().optional(),
    view: z.enum(["technical", "dictionary"]).default("technical"),
    artifactFormat: z.enum(["markdown", "csv", "json"]).optional(),
  });

  return {
    name: "kobo_get_project_schema",
    description: toolDescription(
      "Devuelve el esquema técnico del formulario Kobo: campos, grupos, repeats, choices y metadatos.",
      "Return the technical Kobo form schema: fields, groups, repeats, choices, and metadata.",
    ),
    inputSchema,
    handler: async (input: z.infer<typeof inputSchema>, context) =>
      safeToolCall(services, async () => {
        const projectUid = await resolveProjectUid(
          services,
          context.sessionId,
          input.projectUid,
        );
        const schema = await services.apis.forms.getProjectSchema(projectUid);
        const dictionary = buildDataDictionaryEntries(schema);
        const safeName = schema.projectName.replace(/[^\w-]+/gu, "_") || projectUid;

        if (input.view === "dictionary") {
          const artifacts =
            input.artifactFormat === undefined
              ? []
              : [
                  input.artifactFormat === "markdown"
                    ? toInlineArtifact(
                        `${safeName}-diccionario.md`,
                        "text/markdown",
                        Buffer.from(dataDictionaryToMarkdown(schema, dictionary), "utf8"),
                      )
                    : input.artifactFormat === "csv"
                      ? toInlineArtifact(
                          `${safeName}-diccionario.csv`,
                          "text/csv",
                          dataDictionaryToCsv(dictionary),
                        )
                      : toInlineArtifact(
                          `${safeName}-diccionario.json`,
                          "application/json",
                          Buffer.from(JSON.stringify(dictionary, null, 2), "utf8"),
                        ),
                ];

          return {
            success: true,
            data: {
              schema,
              dictionary,
            },
            ...(artifacts.length > 0 ? { artifacts } : {}),
            message: services.core.responseFormatter.formatDataDictionary(schema, dictionary),
          };
        }

        return {
          success: true,
          data: schema,
          message: services.core.responseFormatter.formatSchema(schema),
        };
      }),
  };
}
