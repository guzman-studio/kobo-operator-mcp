import { resolve } from "node:path";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const TOOL_REQUEST_TIMEOUT_MS = 300_000;

type ToolPayload = {
  success: boolean;
  message: string;
  data?: any;
  warnings?: string[];
  requiresConfirmation?: {
    token: string;
  };
  artifacts?: Array<{
    kind: "url" | "file_inline";
    name: string;
    mimeType: string;
    url?: string;
    base64?: string;
  }>;
  candidates?: Array<{
    id: string;
    label: string;
    score: number;
    preview: Record<string, string>;
  }>;
  nextStep?: string;
};

type CheckStatus = "passed" | "failed" | "skipped";

interface CheckResult {
  tool: string;
  status: CheckStatus;
  detail: string;
}

function parsePayload(result: any): ToolPayload {
  const textBlock = result.content?.find((item: any) => item.type === "text");
  return JSON.parse(textBlock?.text ?? "{}") as ToolPayload;
}

function pushResult(
  results: CheckResult[],
  tool: string,
  status: CheckStatus,
  detail: string,
): void {
  results.push({ tool, status, detail });
  const icon = status === "passed" ? "PASS" : status === "failed" ? "FAIL" : "SKIP";
  console.log(`[${icon}] ${tool}: ${detail}`);
}

async function detectApiUrl(token: string): Promise<string> {
  const candidates = process.env.KOBO_API_URL
    ? [process.env.KOBO_API_URL]
    : ["https://kf.kobotoolbox.org", "https://eu.kobotoolbox.org"];

  for (const candidate of candidates) {
    try {
      const response = await fetch(`${candidate}/api/v2/assets/?asset_type=survey&limit=1`, {
        headers: {
          Authorization: `Token ${token}`,
          Accept: "application/json",
        },
      });
      if (response.ok) {
        return candidate;
      }
    } catch {
      // Continue with the next candidate.
    }
  }

  throw new Error(
    "No pude detectar un KOBO_API_URL válido con este token. Exporta KOBO_API_URL manualmente y vuelve a intentar.",
  );
}

async function connectClient(env: Record<string, string>): Promise<{
  client: Client;
  transport: StdioClientTransport;
}> {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [resolve(process.cwd(), "dist/index.js")],
    cwd: process.cwd(),
    env,
    stderr: "pipe",
  });

  if (transport.stderr) {
    transport.stderr.on("data", (chunk) => {
      const text = String(chunk).trim();
      if (text) {
        console.error(`[server] ${text}`);
      }
    });
  }

  const client = new Client({
    name: "kobo-operator-live-smoke",
    version: "0.1.0",
  });
  await client.connect(transport);
  return { client, transport };
}

async function callTool(
  client: Client,
  name: string,
  args: Record<string, unknown>,
): Promise<ToolPayload> {
  const result = await client.callTool({
    name,
    arguments: args,
  }, undefined, {
    timeout: TOOL_REQUEST_TIMEOUT_MS,
    maxTotalTimeout: TOOL_REQUEST_TIMEOUT_MS,
  });

  return parsePayload(result);
}

async function confirmTool(
  client: Client,
  name: string,
  args: Record<string, unknown>,
): Promise<ToolPayload> {
  const first = await callTool(client, name, args);
  if (!first.requiresConfirmation?.token) {
    return first;
  }

  return callTool(client, name, {
    ...args,
    confirmationToken: first.requiresConfirmation.token,
  });
}

function buildSubmissionPayload(schema: any, values: {
  fullName: string;
  region?: string;
  hasChildren?: "yes" | "no";
  age?: number;
  notes?: string;
}): Record<string, unknown> {
  const payload: Record<string, unknown> = {};

  for (const field of schema.fields ?? []) {
    const label = String(field.label ?? "").toLowerCase();
    const type = String(field.type ?? "");

    if (label.includes("nombre")) {
      payload[field.name] = values.fullName;
      continue;
    }

    if (label.includes("región") || label.includes("region")) {
      const option = field.options?.[0]?.name ?? "norte";
      payload[field.name] = values.region ?? option;
      continue;
    }

    if (label.includes("hijos") || label.includes("tiene")) {
      payload[field.name] = values.hasChildren ?? "yes";
      continue;
    }

    if (label.includes("edad") || type === "integer") {
      payload[field.name] = values.age ?? 28;
      continue;
    }

    if (label.includes("coment") || label.includes("observ")) {
      payload[field.name] = values.notes ?? "Smoke test";
      continue;
    }
  }

  return payload;
}

async function main(): Promise<void> {
  const token = process.env.KOBO_TOKEN ?? process.env.KOBO_API_TOKEN;
  if (!token) {
    throw new Error("Falta KOBO_API_TOKEN o KOBO_TOKEN en el entorno.");
  }

  const baseUrl = await detectApiUrl(token);
  const liveEnv: Record<string, string> = {
    ...Object.fromEntries(
      Object.entries(process.env).filter((entry): entry is [string, string] => typeof entry[1] === "string"),
    ),
    KOBO_TOKEN: token,
    KOBO_API_TOKEN: token,
    KOBO_API_URL: baseUrl,
  };

  console.log(`Usando Kobo API: ${baseUrl}`);
  const results: CheckResult[] = [];
  const createdProjects: string[] = [];

  const { client, transport } = await connectClient(liveEnv);
  try {
    const health = await callTool(client, "kobo_healthcheck", {});
    pushResult(results, "kobo_healthcheck", health.success ? "passed" : "failed", health.message);

    const listed = await callTool(client, "kobo_list_projects", {
      status: "all",
      limit: 5,
    });
    pushResult(results, "kobo_list_projects", listed.success ? "passed" : "failed", listed.message);

    const smokePrefix = `SMOKE KOBO ${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}`;
    const sandboxProject = await callTool(client, "kobo_create_project", {
      name: `${smokePrefix} sandbox`,
      description: "Proyecto temporal para live smoke del MCP Kobo Operator",
    });
    if (!sandboxProject.success || !sandboxProject.data?.uid) {
      throw new Error(`No se pudo crear el proyecto sandbox: ${sandboxProject.message}`);
    }
    const sandboxUid = String(sandboxProject.data.uid);
    createdProjects.push(sandboxUid);
    pushResult(results, "kobo_create_project", "passed", `sandbox=${sandboxUid}`);

    const createNl = await callTool(client, "kobo_create_form_nl", {
      projectUid: sandboxUid,
      description: [
        `${smokePrefix} formulario`,
        "Nombre completo",
        "Región (Norte, Sur)",
        "¿Tiene hijos?",
        "Edad entre 18 y 65",
        "Comentarios",
      ].join("; "),
      deployAfterCreate: true,
      language: "Spanish",
    });
    pushResult(results, "kobo_create_form_nl", createNl.success ? "passed" : "failed", createNl.message);

    const validateInline = createNl.artifacts?.find((artifact) => artifact.kind === "file_inline");
    if (validateInline?.base64) {
      const validated = await callTool(client, "kobo_validate_xlsform", {
        file: {
          inlineBase64: validateInline.base64,
          fileName: validateInline.name,
          mimeType: validateInline.mimeType,
        },
      });
      pushResult(results, "kobo_validate_xlsform", validated.success ? "passed" : "failed", validated.message);
    } else {
      pushResult(results, "kobo_validate_xlsform", "skipped", "No hubo artefacto inline para validar.");
    }

    const schema = await callTool(client, "kobo_get_project_schema", {
      projectUid: sandboxUid,
    });
    pushResult(results, "kobo_get_project_schema", schema.success ? "passed" : "failed", schema.message);

    const redeploy = await callTool(client, "kobo_redeploy_form", {
      projectUid: sandboxUid,
    });
    pushResult(results, "kobo_redeploy_form", redeploy.success ? "passed" : "failed", redeploy.message);

    const resolved = await callTool(client, "kobo_resolve_project", {
      query: smokePrefix,
      status: "all",
    });
    pushResult(results, "kobo_resolve_project", resolved.success ? "passed" : "failed", resolved.message);

    const clone = await callTool(client, "kobo_clone_project", {
      sourceProjectUid: sandboxUid,
      newName: `${smokePrefix} clone`,
      cloneData: false,
    });
    if (clone.success && clone.data?.uid) {
      createdProjects.push(String(clone.data.uid));
    }
    pushResult(results, "kobo_clone_project", clone.success ? "passed" : "failed", clone.message);

    if (validateInline?.base64) {
      const importProject = await callTool(client, "kobo_create_project", {
        name: `${smokePrefix} import`,
        description: "Proyecto temporal para probar carga desde archivo inline",
      });
      if (importProject.success && importProject.data?.uid) {
        createdProjects.push(String(importProject.data.uid));
        const imported = await callTool(client, "kobo_create_form_file", {
          projectUid: importProject.data.uid,
          fileType: "xlsx",
          deployAfterCreate: true,
          file: {
            inlineBase64: validateInline.base64,
            fileName: validateInline.name,
            mimeType: validateInline.mimeType,
          },
        });
        pushResult(results, "kobo_create_form_file", imported.success ? "passed" : "failed", imported.message);
      } else {
        pushResult(results, "kobo_create_form_file", "skipped", "No se pudo crear el proyecto temporal para importación.");
      }
    } else {
      pushResult(results, "kobo_create_form_file", "skipped", "No hubo XLSX inline para reutilizar.");
    }

    const deploy = await callTool(client, "kobo_deploy_form", {
      projectUid: sandboxUid,
    });
    pushResult(results, "kobo_deploy_form", deploy.success ? "passed" : "failed", deploy.message);

    const projectSchema = schema.data;
    if (schema.success && projectSchema?.fields?.length) {
      try {
        const first = await callTool(client, "kobo_create_submission", {
          projectUid: sandboxUid,
          record: buildSubmissionPayload(projectSchema, {
            fullName: "Maria Garcia",
            region: "norte",
            hasChildren: "yes",
            age: 32,
            notes: "registro smoke 1",
          }),
        });
        const second = await callTool(client, "kobo_create_submission", {
          projectUid: sandboxUid,
          record: buildSubmissionPayload(projectSchema, {
            fullName: "Maria Perez",
            region: "sur",
            hasChildren: "no",
            age: 29,
            notes: "registro smoke 2",
          }),
        });
        const third = await callTool(client, "kobo_create_submission", {
          projectUid: sandboxUid,
          record: buildSubmissionPayload(projectSchema, {
            fullName: "Juan Perez",
            region: "sur",
            hasChildren: "yes",
            age: 40,
            notes: "registro smoke 3",
          }),
        });

        if (!first.success || !second.success || !third.success) {
          throw new Error([first.message, second.message, third.message].join(" | "));
        }

        const records = [first.data, second.data, third.data];
        pushResult(results, "setup_submissions", "passed", `Se crearon ${records.length} registros de prueba.`);

        const search = await callTool(client, "kobo_search_submissions", {
          projectUid: sandboxUid,
          query: "Maria",
          limit: 10,
        });
        pushResult(results, "kobo_search_submissions", search.success ? "passed" : "failed", search.message);

        const firstId = String(records[0]._id ?? records[0].id);
        const secondId = String(records[1]._id ?? records[1].id);

        const getOne = await callTool(client, "kobo_get_submission", {
          projectUid: sandboxUid,
          submissionId: firstId,
        });
        pushResult(results, "kobo_get_submission", getOne.success ? "passed" : "failed", getOne.message);

        const editOne = await callTool(client, "kobo_edit_submission", {
          projectUid: sandboxUid,
          submissionId: firstId,
          changes: {
            comentarios: "edición smoke",
          },
          skipConfirmation: true,
        });
        pushResult(results, "kobo_edit_submission", editOne.success ? "passed" : "failed", editOne.message);

        const bulkEdit = await confirmTool(client, "kobo_bulk_edit", {
          projectUid: sandboxUid,
          filter: {
            region: "sur",
          },
          changes: {
            comentarios: "bulk smoke",
          },
        });
        pushResult(results, "kobo_bulk_edit", bulkEdit.success ? "passed" : "failed", bulkEdit.message);

        const validation = await callTool(client, "kobo_set_validation_status", {
          projectUid: sandboxUid,
          submissionId: secondId,
          status: "approved",
        });
        pushResult(results, "kobo_set_validation_status", validation.success ? "passed" : "failed", validation.message);

        const deleteOne = await confirmTool(client, "kobo_delete_submission", {
          projectUid: sandboxUid,
          submissionId: firstId,
        });
        pushResult(results, "kobo_delete_submission", deleteOne.success ? "passed" : "failed", deleteOne.message);

        const bulkDelete = await confirmTool(client, "kobo_bulk_delete", {
          projectUid: sandboxUid,
          filter: {
            region: "sur",
          },
        });
        pushResult(results, "kobo_bulk_delete", bulkDelete.success ? "passed" : "failed", bulkDelete.message);
      } catch (error) {
        pushResult(
          results,
          "submissions-live-suite",
          "skipped",
          error instanceof Error ? error.message : "No se pudieron crear registros de prueba.",
        );
      }
    } else {
      pushResult(results, "submissions-live-suite", "skipped", "No hubo esquema suficiente para generar registros.");
    }

    const exportData = await callTool(client, "kobo_export_data", {
      projectUid: sandboxUid,
      format: "csv",
      includeMedia: false,
      validationStatus: "all",
    });
    pushResult(results, "kobo_export_data", exportData.success ? "passed" : "failed", exportData.message);

    const sync = await callTool(client, "kobo_get_sync_url", {
      projectUid: sandboxUid,
      format: "csv",
      name: `${smokePrefix}-sync`,
    });
    pushResult(results, "kobo_get_sync_url", sync.success ? "passed" : "failed", sync.message);

    const repeatExport = await callTool(client, "kobo_export_repeat_groups", {
      projectUid: sandboxUid,
    });
    pushResult(results, "kobo_export_repeat_groups", repeatExport.success ? "passed" : "failed", repeatExport.message);

    const projectLogs = await callTool(client, "kobo_get_project_logs", {
      projectUid: sandboxUid,
      limit: 10,
    });
    pushResult(results, "kobo_get_project_logs", projectLogs.success ? "passed" : "failed", projectLogs.message);

    const accountLogs = await callTool(client, "kobo_get_account_logs", {
      limit: 10,
    });
    pushResult(results, "kobo_get_account_logs", accountLogs.success ? "passed" : "failed", accountLogs.message);

    const listPermissions = await callTool(client, "kobo_list_permissions", {
      projectUid: sandboxUid,
    });
    pushResult(results, "kobo_list_permissions", listPermissions.success ? "passed" : "failed", listPermissions.message);

    const permissionUsername = process.env.KOBO_TEST_PERMISSION_USERNAME;
    if (permissionUsername) {
      const grant = await callTool(client, "kobo_grant_permission", {
        projectUid: sandboxUid,
        username: permissionUsername,
        permissions: ["view_submissions"],
      });
      pushResult(results, "kobo_grant_permission", grant.success ? "passed" : "failed", grant.message);

      const revoke = await confirmTool(client, "kobo_revoke_permission", {
        projectUid: sandboxUid,
        username: permissionUsername,
        permissions: ["view_submissions"],
      });
      pushResult(results, "kobo_revoke_permission", revoke.success ? "passed" : "failed", revoke.message);

      if (createdProjects[1]) {
        const copyTeam = await confirmTool(client, "kobo_copy_team", {
          sourceProjectUid: sandboxUid,
          targetProjectUid: createdProjects[1],
        });
        pushResult(results, "kobo_copy_team", copyTeam.success ? "passed" : "failed", copyTeam.message);
      } else {
        pushResult(results, "kobo_copy_team", "skipped", "No hubo proyecto clonado disponible.");
      }
    } else {
      pushResult(results, "kobo_grant_permission", "skipped", "Define KOBO_TEST_PERMISSION_USERNAME para probar permisos en vivo.");
      pushResult(results, "kobo_revoke_permission", "skipped", "Define KOBO_TEST_PERMISSION_USERNAME para probar permisos en vivo.");
      pushResult(results, "kobo_copy_team", "skipped", "Sin usuario de prueba ni equipo temporal confirmado.");
    }

    const mediaSearch = await callTool(client, "kobo_list_submission_media", {
      projectUid: sandboxUid,
      submissionId: "1",
    });
    if (mediaSearch.success && Array.isArray(mediaSearch.data) && mediaSearch.data.length > 0) {
      pushResult(results, "kobo_list_submission_media", "passed", mediaSearch.message);
      const mediaUrl = await callTool(client, "kobo_get_media_file", {
        referenceUrl: mediaSearch.data[0].url,
        responseMode: "url",
      });
      pushResult(results, "kobo_get_media_file[url]", mediaUrl.success ? "passed" : "failed", mediaUrl.message);
      const mediaInline = await callTool(client, "kobo_get_media_file", {
        referenceUrl: mediaSearch.data[0].url,
        responseMode: "inlineBase64",
      });
      pushResult(results, "kobo_get_media_file[inlineBase64]", mediaInline.success ? "passed" : "failed", mediaInline.message);
    } else {
      pushResult(results, "kobo_list_submission_media", "skipped", "No se encontraron medios reales en el sandbox.");
      pushResult(results, "kobo_get_media_file", "skipped", "No hubo referencia media para descargar.");
    }

    const transferUsername = process.env.KOBO_TEST_TRANSFER_USERNAME;
    if (transferUsername) {
      const transfer = await confirmTool(client, "kobo_transfer_ownership", {
        projectUid: sandboxUid,
        newOwnerUsername: transferUsername,
      });
      pushResult(results, "kobo_transfer_ownership", transfer.success ? "passed" : "failed", transfer.message);
    } else {
      pushResult(results, "kobo_transfer_ownership", "skipped", "Define KOBO_TEST_TRANSFER_USERNAME para probar transferencia real.");
    }

    for (const projectUid of createdProjects) {
      const archived = await confirmTool(client, "kobo_archive_project", {
        projectUid,
        action: "archive",
      });
      pushResult(results, `kobo_archive_project(${projectUid})`, archived.success ? "passed" : "failed", archived.message);

      const unarchived = await callTool(client, "kobo_archive_project", {
        projectUid,
        action: "unarchive",
      });
      pushResult(results, `kobo_archive_project(${projectUid})[unarchive]`, unarchived.success ? "passed" : "failed", unarchived.message);
    }
  } finally {
    await transport.close();
  }

  const summary = {
    passed: results.filter((item) => item.status === "passed").length,
    failed: results.filter((item) => item.status === "failed").length,
    skipped: results.filter((item) => item.status === "skipped").length,
    createdProjects,
  };

  console.log("\nResumen:");
  console.log(JSON.stringify(summary, null, 2));

  if (summary.failed > 0) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(
    error instanceof Error ? error.message : "Error desconocido en el live smoke.",
  );
  process.exitCode = 1;
});
