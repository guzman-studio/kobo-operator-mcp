import { z } from "zod";

import type { ServerServices } from "../../services.js";
import type {
  ChoiceRow,
  ConnectedProjectManifest,
  KoboProject,
  SettingsRow,
  SurveyRow,
  XLSFormJSON,
} from "../../types.js";
import { describeLocalizedText } from "../../utils/bulkSubmissions.js";
import { toolDescription, safeToolCall } from "../helpers.js";

const inputSchema = z.object({
  action: z.enum(["inspect", "link", "refresh"]),
  childProjectUid: z.string().min(1),
  parentProjectUid: z.string().optional(),
  externalName: z.string().min(1).optional(),
  sharedFields: z.array(z.string().min(1)).optional(),
  deployAfterRefresh: z.boolean().default(false),
  confirmationToken: z.string().optional(),
});

function readConnectedManifest(project: KoboProject): ConnectedProjectManifest[] {
  const raw = project.settings?.connected_projects_manifest;
  if (!Array.isArray(raw)) {
    return [];
  }

  return raw.filter(
    (item): item is ConnectedProjectManifest =>
      Boolean(item) && typeof item === "object" && !Array.isArray(item),
  );
}

function writeConnectedManifest(
  current: ConnectedProjectManifest[],
  next: ConnectedProjectManifest,
): ConnectedProjectManifest[] {
  const filtered = current.filter((item) => item.externalName !== next.externalName);
  return [...filtered, next];
}

function toExistingXlsForm(project: KoboProject): XLSFormJSON {
  const content = (project.content ?? {}) as Record<string, unknown>;
  const survey = Array.isArray(content.survey)
    ? (content.survey as Array<Record<string, unknown>>).map<SurveyRow>((row) => ({
        type: String(row.type ?? ""),
        name: String(row.name ?? ""),
        label: describeLocalizedText(row.label).text || String(row.name ?? ""),
        ...(row.hint != null ? { hint: describeLocalizedText(row.hint).text } : {}),
        ...(row.required != null ? { required: String(row.required) } : {}),
        ...(row.relevant != null ? { relevant: String(row.relevant) } : {}),
        ...(row.constraint != null ? { constraint: String(row.constraint) } : {}),
        ...(row.constraint_message != null
          ? { constraint_message: String(row.constraint_message) }
          : {}),
        ...(row.calculation != null ? { calculation: String(row.calculation) } : {}),
        ...(row.appearance != null ? { appearance: String(row.appearance) } : {}),
        ...(row.default != null ? { default: String(row.default) } : {}),
        ...(row.readonly != null ? { readonly: String(row.readonly) } : {}),
      }))
    : [];

  const choices = Array.isArray(content.choices)
    ? (content.choices as Array<Record<string, unknown>>).map<ChoiceRow>((choice) => ({
        list_name: String(choice.list_name ?? ""),
        name: String(choice.name ?? ""),
        label: describeLocalizedText(choice.label).text || String(choice.name ?? ""),
      }))
    : [];

  const settingsRecord =
    typeof content.settings === "object" && content.settings !== null
      ? (content.settings as Record<string, unknown>)
      : {};
  const settings: SettingsRow = {
    form_title: String(settingsRecord.form_title ?? project.name),
    form_id: String(settingsRecord.form_id ?? project.uid),
    default_language: String(settingsRecord.default_language ?? "Spanish"),
    version: String(settingsRecord.version ?? project.version_id ?? ""),
    ...(settingsRecord.style ? { style: String(settingsRecord.style) } : {}),
  };

  return {
    survey,
    choices,
    settings,
  };
}

function ensureExternalRow(form: XLSFormJSON, externalName: string): XLSFormJSON {
  const survey = form.survey.filter(
    (row) => !(row.type === "xml-external" && row.name === externalName),
  );

  return {
    ...form,
    survey: [
      {
        type: "xml-external",
        name: externalName,
        label: `Conexión ${externalName}`,
      },
      ...survey,
    ],
  };
}

function buildManifest(
  childProjectUid: string,
  parentProjectUid: string,
  externalName: string,
  sharedFields: string[],
  previous?: ConnectedProjectManifest,
): ConnectedProjectManifest {
  return {
    childProjectUid,
    parentProjectUid,
    externalName,
    sharedFields,
    linkedAt: previous?.linkedAt ?? new Date().toISOString(),
    linkedBy: previous?.linkedBy ?? "mcp",
    lastRefreshAt: new Date().toISOString(),
  };
}

export function createKoboConnectProjectTool(services: ServerServices) {
  return {
    name: "kobo_connect_project",
    description: toolDescription(
      "Inspecciona, vincula y refresca conexiones entre proyectos Kobo para flujos longitudinales y dynamic data attachment guiado por MCP.",
      "Inspect, link, and refresh Kobo project connections for longitudinal workflows and MCP-guided dynamic data attachment.",
    ),
    inputSchema,
    handler: async (input: z.infer<typeof inputSchema>, context) =>
      safeToolCall(services, async () => {
        const childProject = await services.apis.projects.getProject(input.childProjectUid);
        const manifests = readConnectedManifest(childProject);

        if (input.action === "inspect") {
          const parentProject =
            input.parentProjectUid != null
              ? await services.apis.projects.getProject(input.parentProjectUid).catch(() => undefined)
              : undefined;

          return {
            success: true,
            data: {
              childProjectUid: childProject.uid,
              parentProjectUid: parentProject?.uid,
              connections: manifests,
              prerequisites: {
                childDeployed: Boolean(childProject.deployment__active ?? childProject.has_deployment),
                parentDeployed: Boolean(parentProject?.deployment__active ?? parentProject?.has_deployment),
                parentHasSubmissions: Number(parentProject?.deployment__submission_count ?? 0) > 0,
              },
            },
            message: manifests.length
              ? `Proyecto hijo '${childProject.name}' con ${manifests.length} conexión(es) registradas.\n- Conexiones: ${manifests.map((item) => `${item.externalName} -> ${item.parentProjectUid}`).join(", ")}`
              : `Proyecto hijo '${childProject.name}' sin conexiones registradas todavía.`,
          };
        }

        if (!input.parentProjectUid) {
          throw new Error("Debes indicar 'parentProjectUid' para usar action='link' o action='refresh'.");
        }

        const parentProject = await services.apis.projects.getProject(input.parentProjectUid);
        const externalName =
          input.externalName ??
          manifests.find((item) => item.parentProjectUid === input.parentProjectUid)?.externalName ??
          "xml-external";
        const sharedFields =
          input.sharedFields ??
          manifests.find((item) => item.externalName === externalName)?.sharedFields ??
          [];

        const previousManifest = manifests.find((item) => item.externalName === externalName);
        const nextManifest = buildManifest(
          childProject.uid,
          parentProject.uid,
          externalName,
          sharedFields,
          previousManifest,
        );

        const params = {
          action: input.action,
          childProjectUid: childProject.uid,
          parentProjectUid: parentProject.uid,
          externalName,
          sharedFields,
          deployAfterRefresh: input.deployAfterRefresh,
        };

        if (!input.confirmationToken) {
          return services.core.confirmationGuard.requireConfirmation(context.sessionId, {
            toolName: "kobo_connect_project",
            params,
            summary:
              input.action === "link"
                ? `Conectar ${childProject.uid} con ${parentProject.uid}`
                : `Refrescar conexión ${externalName} en ${childProject.uid}`,
            destructive: true,
            affectedCount: 1,
            message:
              input.action === "link"
                ? `Voy a registrar una conexión desde '${childProject.name}' hacia '${parentProject.name}' usando la instancia '${externalName}'.\n\n¿Confirmas la conexión?`
                : `Voy a refrescar la conexión '${externalName}' en '${childProject.name}' usando '${parentProject.name}'.\n\n¿Confirmas el refresh?`,
          });
        }

        services.core.confirmationGuard.assertConfirmed(
          context.sessionId,
          "kobo_connect_project",
          params,
          input.confirmationToken,
        );

        const form = ensureExternalRow(toExistingXlsForm(childProject), externalName);
        const xlsxBuffer = services.formBuilder.xlsformSerializer.toXlsx(form);
        await services.apis.forms.uploadXlsForm(
          childProject.uid,
          `${form.settings.form_id || childProject.uid}.xlsx`,
          xlsxBuffer,
        );

        const updatedProject = await services.apis.projects.patchProject(childProject.uid, {
          settings: {
            ...(childProject.settings ?? {}),
            connected_projects_manifest: writeConnectedManifest(manifests, nextManifest),
          },
        });

        if (input.action === "refresh" && input.deployAfterRefresh) {
          await services.apis.forms.redeployForm(childProject.uid);
        }

        return {
          success: true,
          data: {
            action: input.action,
            childProjectUid: childProject.uid,
            parentProjectUid: parentProject.uid,
            manifest: nextManifest,
            childProject: updatedProject,
          },
          warnings:
            Number(parentProject.deployment__submission_count ?? 0) > 0
              ? undefined
              : [
                  "El proyecto padre aún no tiene submissions; Kobo suele requerir al menos una para que los attachments dinámicos sean útiles.",
                ],
          message:
            input.action === "link"
              ? `Conexión registrada: ${childProject.uid} -> ${parentProject.uid} usando '${externalName}'.`
              : `Conexión '${externalName}' refrescada en ${childProject.uid}.`,
        };
      }),
  };
}
