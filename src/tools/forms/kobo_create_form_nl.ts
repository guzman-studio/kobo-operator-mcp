import { z } from "zod";

import type { ServerServices } from "../../services.js";
import { toInlineArtifact } from "../../utils/fileInputs.js";
import { formatValidationReport, safeToolCall, toolDescription } from "../helpers.js";

function inferProjectName(description: string): string {
  return description.split(/\r?\n/u)[0]?.slice(0, 80).trim() || "Formulario Kobo";
}

export function createKoboCreateFormNlTool(services: ServerServices) {
  const inputSchema = z.object({
    description: z.string().min(10),
    projectUid: z.string().optional(),
    deployAfterCreate: z.boolean().default(true),
    language: z.string().default("Spanish"),
  });

  return {
    name: "kobo_create_form_nl",
    description: toolDescription(
      "Construye un XLSForm desde una descripción en lenguaje natural, lo valida y lo sube a Kobo.",
      "Build an XLSForm from a natural language description, validate it, and upload it to Kobo.",
    ),
    inputSchema,
    handler: async (input: z.infer<typeof inputSchema>, context) =>
      safeToolCall(services, async () => {
        const build = services.formBuilder.nlFormBuilder.buildFromDescription(
          input.description,
          input.language,
        );
        if (!build.validation.valid) {
          return {
            success: false,
            data: build.validation,
            message: formatValidationReport(build.validation),
          };
        }

        const projectUid =
          input.projectUid ??
          (
            await services.apis.projects.createProject({
              name: inferProjectName(build.summary.title),
              description: `Proyecto generado desde lenguaje natural para '${build.summary.title}'.`,
            })
          ).uid;

        const xlsxBuffer = services.formBuilder.xlsformSerializer.toXlsx(build.form);
        const project = await services.apis.forms.uploadXlsForm(
          projectUid,
          `${build.form.settings.form_id}.xlsx`,
          xlsxBuffer,
        );
        services.core.contextManager.setActiveProject(context.sessionId, project.uid);

        if (input.deployAfterCreate) {
          await services.apis.forms.deployForm(project.uid);
        }

        return {
          success: true,
          data: {
            project,
            summary: build.summary,
            validation: build.validation,
          },
          artifacts: [
            toInlineArtifact(
              `${build.form.settings.form_id}.xlsx`,
              "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
              xlsxBuffer,
            ),
          ],
          warnings: build.pendingOptions.length
            ? [`Faltó definir opciones explícitas para: ${build.pendingOptions.join(", ")}`]
            : undefined,
          message: `Formulario '${build.summary.title}' creado y cargado correctamente en el proyecto '${project.name}'.`,
        };
      }),
  };
}
