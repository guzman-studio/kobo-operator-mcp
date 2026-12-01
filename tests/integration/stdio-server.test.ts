import { resolve } from "node:path";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

function parseToolPayload(result: any) {
  const textBlock = result.content?.find((item) => item.type === "text");
  return JSON.parse(textBlock?.text ?? "{}");
}

describe("stdio MCP server", () => {
  const fixturePath = resolve(process.cwd(), "dist-test/tests/fixtures/mock-stdio-server.js");

  async function connectClient() {
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [fixturePath],
      cwd: process.cwd(),
      stderr: "pipe",
      env: {
        ...process.env,
      } as Record<string, string>,
    });
    const client = new Client({
      name: "kobo-operator-test-client",
      version: "0.1.0",
    });
    await client.connect(transport);
    return { client, transport };
  }

  it("lista el registry completo de tools", async () => {
    const { client, transport } = await connectClient();
    try {
      const result = await client.listTools();
      expect(result.tools.length).toBeGreaterThanOrEqual(60);
      expect(result.tools.some((tool) => tool.name === "kobo_get_project_schema")).toBe(true);
      expect(result.tools.some((tool) => tool.name === "kobo_get_project")).toBe(true);
      expect(result.tools.some((tool) => tool.name === "kobo_bulk_create")).toBe(true);
      expect(result.tools.some((tool) => tool.name === "kobo_upsert_submission")).toBe(true);
      expect(result.tools.some((tool) => tool.name === "kobo_bulk_upsert")).toBe(true);
      expect(result.tools.some((tool) => tool.name === "kobo_bulk_map_columns")).toBe(true);
      expect(result.tools.some((tool) => tool.name === "kobo_bulk_standardize")).toBe(true);
      expect(result.tools.some((tool) => tool.name === "kobo_bulk_clean")).toBe(true);
      expect(result.tools.some((tool) => tool.name === "kobo_bulk_result_report")).toBe(true);
      expect(result.tools.some((tool) => tool.name === "kobo_resolve_submission")).toBe(true);
      expect(result.tools.some((tool) => tool.name === "kobo_get_project_activity")).toBe(true);
      expect(result.tools.some((tool) => tool.name === "kobo_diff_form")).toBe(true);
      expect(result.tools.some((tool) => tool.name === "kobo_replace_form")).toBe(true);
      expect(result.tools.some((tool) => tool.name === "kobo_export_list")).toBe(true);
      expect(result.tools.some((tool) => tool.name === "kobo_analyze_submissions")).toBe(true);
      expect(result.tools.some((tool) => tool.name === "kobo_review_submissions")).toBe(true);
      expect(result.tools.some((tool) => tool.name === "kobo_connect_project")).toBe(true);
      expect(result.tools.some((tool) => tool.name === "kobo_healthcheck")).toBe(false);
    } finally {
      await transport.close();
    }
  });

  it("ejecuta una lectura simple y una búsqueda ambigua", async () => {
    const { client, transport } = await connectClient();
    try {
      const createResult = await client.callTool({
        name: "kobo_create_submission",
        arguments: {
          projectUid: "proj-1",
          record: {
            nombre: "Ana López",
            tiene_hijos: "yes",
          },
        },
      });
      const createPayload = parseToolPayload(createResult);
      expect(createPayload.success).toBe(true);
      expect(createPayload.message).toContain("Ana López");

      const submissionResult = await client.callTool({
        name: "kobo_get_submission",
        arguments: {
          projectUid: "proj-1",
          submissionId: String(createPayload.data._id),
        },
      });
      const submissionPayload = parseToolPayload(submissionResult);
      expect(submissionPayload.success).toBe(true);
      expect(submissionPayload.message).toContain("Ana López");

      const searchResult = await client.callTool({
        name: "kobo_search_submissions",
        arguments: {
          projectUid: "proj-1",
          query: "Maria",
        },
      });
      const searchPayload = parseToolPayload(searchResult);
      expect(searchPayload.success).toBe(true);
      expect(searchPayload.candidates.length).toBeGreaterThan(1);
    } finally {
      await transport.close();
    }
  });

  it("completa el flujo de confirmación y detecta expiración", async () => {
    const { client, transport } = await connectClient();
    try {
      const confirmation = await client.callTool({
        name: "kobo_delete_submission",
        arguments: {
          projectUid: "proj-1",
          submissionId: "1",
        },
      });
      const confirmationPayload = parseToolPayload(confirmation);
      expect(confirmationPayload.requiresConfirmation.token).toBeTruthy();

      const confirmed = await client.callTool({
        name: "kobo_delete_submission",
        arguments: {
          projectUid: "proj-1",
          submissionId: "1",
          confirmationToken: confirmationPayload.requiresConfirmation.token,
        },
      });
      const confirmedPayload = parseToolPayload(confirmed);
      expect(confirmedPayload.success).toBe(true);

      const expiring = await client.callTool({
        name: "kobo_delete_submission",
        arguments: {
          projectUid: "proj-1",
          submissionId: "2",
        },
      });
      const expiringPayload = parseToolPayload(expiring);
      await new Promise((resolveDelay) => setTimeout(resolveDelay, 80));

      const expired = await client.callTool({
        name: "kobo_delete_submission",
        arguments: {
          projectUid: "proj-1",
          submissionId: "2",
          confirmationToken: expiringPayload.requiresConfirmation.token,
        },
      });
      const expiredPayload = parseToolPayload(expired);
      expect(expiredPayload.success).toBe(false);
      expect(expiredPayload.message).toMatch(/expiró/u);
    } finally {
      await transport.close();
    }
  });

  it("devuelve medios como URL o inline", async () => {
    const { client, transport } = await connectClient();
    try {
      const mediaList = await client.callTool({
        name: "kobo_list_submission_media",
        arguments: {
          projectUid: "proj-1",
          submissionId: "2",
        },
      });
      const mediaPayload = parseToolPayload(mediaList);
      expect(mediaPayload.data).toHaveLength(1);

      const mediaUrl = await client.callTool({
        name: "kobo_get_media_file",
        arguments: {
          referenceUrl: mediaPayload.data[0].url,
          responseMode: "url",
        },
      });
      const mediaUrlPayload = parseToolPayload(mediaUrl);
      expect(mediaUrlPayload.artifacts[0].url).toContain("media");

      const mediaInline = await client.callTool({
        name: "kobo_get_media_file",
        arguments: {
          referenceUrl: mediaPayload.data[0].url,
          responseMode: "inlineBase64",
        },
      });
      const mediaInlinePayload = parseToolPayload(mediaInline);
      expect(mediaInlinePayload.artifacts[0].base64).toBeTruthy();
    } finally {
      await transport.close();
    }
  });

  it("ejecuta el flujo MEAL agregado para proyecto, sharing, bulk y exports", async () => {
    const { client, transport } = await connectClient();
    try {
      const projectResult = await client.callTool({
        name: "kobo_get_project",
        arguments: {
          projectUid: "proj-1",
        },
      });
      const projectPayload = parseToolPayload(projectResult);
      expect(projectPayload.success).toBe(true);
      expect(projectPayload.data.uid).toBe("proj-1");

      const deploymentResult = await client.callTool({
        name: "kobo_get_deployment",
        arguments: {
          projectUid: "proj-1",
        },
      });
      const deploymentPayload = parseToolPayload(deploymentResult);
      expect(deploymentPayload.success).toBe(true);
      expect(deploymentPayload.data.active).toBe(true);

      const permissionsResult = await client.callTool({
        name: "kobo_get_effective_permissions",
        arguments: {
          projectUid: "proj-1",
        },
      });
      const permissionsPayload = parseToolPayload(permissionsResult);
      expect(permissionsPayload.success).toBe(true);
      expect(permissionsPayload.data.currentUser.codes).toContain("manage_asset");

      const filePayload = Buffer.from(
        "nombre,region,tiene_hijos\nEladio,Norte,yes\nIris Melissa,Sur,no\n",
        "utf8",
      ).toString("base64");

      const previewResult = await client.callTool({
        name: "kobo_bulk_preview_file",
        arguments: {
          projectUid: "proj-1",
          file: {
            inlineBase64: filePayload,
            fileName: "bulk.csv",
            mimeType: "text/csv",
          },
        },
      });
      const previewPayload = parseToolPayload(previewResult);
      expect(previewPayload.success).toBe(true);
      expect(previewPayload.data.totalRows).toBe(2);

      const mappingResult = await client.callTool({
        name: "kobo_bulk_map_columns",
        arguments: {
          projectUid: "proj-1",
          file: {
            inlineBase64: filePayload,
            fileName: "bulk.csv",
            mimeType: "text/csv",
          },
        },
      });
      const mappingPayload = parseToolPayload(mappingResult);
      expect(mappingPayload.success).toBe(true);
      expect(mappingPayload.data[0].status).toBe("mapped");

      const bulkConfirmation = await client.callTool({
        name: "kobo_bulk_create",
        arguments: {
          projectUid: "proj-1",
          file: {
            inlineBase64: filePayload,
            fileName: "bulk.csv",
            mimeType: "text/csv",
          },
        },
      });
      const bulkConfirmationPayload = parseToolPayload(bulkConfirmation);
      expect(bulkConfirmationPayload.requiresConfirmation.token).toBeTruthy();

      const bulkCreated = await client.callTool({
        name: "kobo_bulk_create",
        arguments: {
          projectUid: "proj-1",
          file: {
            inlineBase64: filePayload,
            fileName: "bulk.csv",
            mimeType: "text/csv",
          },
          confirmationToken: bulkConfirmationPayload.requiresConfirmation.token,
        },
      });
      const bulkCreatedPayload = parseToolPayload(bulkCreated);
      expect(bulkCreatedPayload.success).toBe(true);
      expect(bulkCreatedPayload.data.created).toBe(2);

      const upsertCreateResult = await client.callTool({
        name: "kobo_upsert_submission",
        arguments: {
          projectUid: "proj-1",
          matchBy: ["nombre"],
          record: {
            nombre: "Sebastian Dino",
            region: "Centro",
            tiene_hijos: "no",
          },
        },
      });
      const upsertCreatePayload = parseToolPayload(upsertCreateResult);
      expect(upsertCreatePayload.success).toBe(true);
      expect(upsertCreatePayload.data.mode).toBe("created");

      const upsertUpdateResult = await client.callTool({
        name: "kobo_upsert_submission",
        arguments: {
          projectUid: "proj-1",
          matchBy: ["nombre"],
          record: {
            nombre: "Maria Garcia",
            region: "Occidente",
          },
        },
      });
      const upsertUpdatePayload = parseToolPayload(upsertUpdateResult);
      expect(upsertUpdatePayload.success).toBe(true);
      expect(upsertUpdatePayload.data.mode).toBe("updated");

      const bulkUpsertPayloadFile = Buffer.from(
        "nombre,region,tiene_hijos\nMaria Garcia,Oriente,yes\nEduardo,Norte,no\n",
        "utf8",
      ).toString("base64");
      const bulkUpsertConfirmation = await client.callTool({
        name: "kobo_bulk_upsert",
        arguments: {
          projectUid: "proj-1",
          matchBy: ["nombre"],
          file: {
            inlineBase64: bulkUpsertPayloadFile,
            fileName: "bulk-upsert.csv",
            mimeType: "text/csv",
          },
        },
      });
      const bulkUpsertConfirmationPayload = parseToolPayload(bulkUpsertConfirmation);
      expect(bulkUpsertConfirmationPayload.requiresConfirmation.token).toBeTruthy();

      const bulkUpsertResult = await client.callTool({
        name: "kobo_bulk_upsert",
        arguments: {
          projectUid: "proj-1",
          matchBy: ["nombre"],
          file: {
            inlineBase64: bulkUpsertPayloadFile,
            fileName: "bulk-upsert.csv",
            mimeType: "text/csv",
          },
          confirmationToken: bulkUpsertConfirmationPayload.requiresConfirmation.token,
        },
      });
      const bulkUpsertPayload = parseToolPayload(bulkUpsertResult);
      expect(bulkUpsertPayload.data.updated).toBe(1);
      expect(bulkUpsertPayload.data.created).toBe(1);

      const templateResult = await client.callTool({
        name: "kobo_download_import_template",
        arguments: {
          projectUid: "proj-1",
          format: "csv",
        },
      });
      const templatePayload = parseToolPayload(templateResult);
      expect(templatePayload.artifacts[0].base64).toBeTruthy();

      const exportListResult = await client.callTool({
        name: "kobo_export_list",
        arguments: {
          projectUid: "proj-1",
        },
      });
      const exportListPayload = parseToolPayload(exportListResult);
      expect(exportListPayload.success).toBe(true);
      expect(exportListPayload.data.length).toBeGreaterThan(0);

      const exportGetResult = await client.callTool({
        name: "kobo_export_get",
        arguments: {
          projectUid: "proj-1",
          exportId: "exp-1",
        },
      });
      const exportGetPayload = parseToolPayload(exportGetResult);
      expect(exportGetPayload.success).toBe(true);
      expect(exportGetPayload.data.uid).toBe("exp-1");

      const exportDeleteConfirmation = await client.callTool({
        name: "kobo_export_delete",
        arguments: {
          projectUid: "proj-1",
          exportId: "exp-1",
        },
      });
      const exportDeleteConfirmationPayload = parseToolPayload(exportDeleteConfirmation);
      expect(exportDeleteConfirmationPayload.requiresConfirmation.token).toBeTruthy();

      const exportDeleted = await client.callTool({
        name: "kobo_export_delete",
        arguments: {
          projectUid: "proj-1",
          exportId: "exp-1",
          confirmationToken: exportDeleteConfirmationPayload.requiresConfirmation.token,
        },
      });
      const exportDeletedPayload = parseToolPayload(exportDeleted);
      expect(exportDeletedPayload.success).toBe(true);
    } finally {
      await transport.close();
    }
  });

  it("cubre resolución de registros, actividad, limpieza bulk y evolución de formularios", async () => {
    const { client, transport } = await connectClient();
    try {
      const resolveResult = await client.callTool({
        name: "kobo_resolve_submission",
        arguments: {
          projectUid: "proj-1",
          query: "Juan Perez",
        },
      });
      const resolvePayload = parseToolPayload(resolveResult);
      expect(resolvePayload.success).toBe(true);
      expect(resolvePayload.data._id).toBe(3);

      const activityResult = await client.callTool({
        name: "kobo_get_project_activity",
        arguments: {
          projectUid: "proj-1",
          action: "update",
        },
      });
      const activityPayload = parseToolPayload(activityResult);
      expect(activityPayload.success).toBe(true);
      expect(activityPayload.data.length).toBeGreaterThan(0);

      const messyCreateResult = await client.callTool({
        name: "kobo_create_submission",
        arguments: {
          projectUid: "proj-1",
          record: {
            nombre: "  glenda   hernandez  ",
            region: "norte",
            correo: "glenda.hernandez@example.test",
          },
        },
      });
      const messyCreatePayload = parseToolPayload(messyCreateResult);
      expect(messyCreatePayload.success).toBe(true);

      const standardizeConfirmation = await client.callTool({
        name: "kobo_bulk_standardize",
        arguments: {
          projectUid: "proj-1",
          filter: {
            _id: messyCreatePayload.data._id,
          },
          field: "nombre",
          strategy: "titlecase",
        },
      });
      const standardizeConfirmationPayload = parseToolPayload(standardizeConfirmation);
      expect(standardizeConfirmationPayload.requiresConfirmation.token).toBeTruthy();

      const standardizedResult = await client.callTool({
        name: "kobo_bulk_standardize",
        arguments: {
          projectUid: "proj-1",
          filter: {
            _id: messyCreatePayload.data._id,
          },
          field: "nombre",
          strategy: "titlecase",
          confirmationToken: standardizeConfirmationPayload.requiresConfirmation.token,
        },
      });
      const standardizedPayload = parseToolPayload(standardizedResult);
      expect(standardizedPayload.success).toBe(true);
      expect(standardizedPayload.data.updated).toBe(1);

      const cleanConfirmation = await client.callTool({
        name: "kobo_bulk_clean",
        arguments: {
          projectUid: "proj-1",
          filter: {
            _id: messyCreatePayload.data._id,
          },
          field: "correo",
          action: "mask_email",
        },
      });
      const cleanConfirmationPayload = parseToolPayload(cleanConfirmation);
      expect(cleanConfirmationPayload.requiresConfirmation.token).toBeTruthy();

      const cleanedResult = await client.callTool({
        name: "kobo_bulk_clean",
        arguments: {
          projectUid: "proj-1",
          filter: {
            _id: messyCreatePayload.data._id,
          },
          field: "correo",
          action: "mask_email",
          confirmationToken: cleanConfirmationPayload.requiresConfirmation.token,
        },
      });
      const cleanedPayload = parseToolPayload(cleanedResult);
      expect(cleanedPayload.success).toBe(true);
      expect(cleanedPayload.data.updated).toBe(1);

      const cleanedSubmissionResult = await client.callTool({
        name: "kobo_get_submission",
        arguments: {
          projectUid: "proj-1",
          submissionId: String(messyCreatePayload.data._id),
        },
      });
      const cleanedSubmissionPayload = parseToolPayload(cleanedSubmissionResult);
      expect(cleanedSubmissionPayload.data.nombre).toBe("Glenda Hernandez");
      expect(cleanedSubmissionPayload.data.correo).toContain("***@example.test");

      const reportFile = Buffer.from(
        "nombre,region,tiene_hijos\nEladio,Norte,yes\n,Sur,no\n",
        "utf8",
      ).toString("base64");
      const reportResult = await client.callTool({
        name: "kobo_bulk_result_report",
        arguments: {
          projectUid: "proj-1",
          file: {
            inlineBase64: reportFile,
            fileName: "report.csv",
            mimeType: "text/csv",
          },
          format: "json",
        },
      });
      const reportPayload = parseToolPayload(reportResult);
      expect(reportPayload.success).toBe(true);
      expect(reportPayload.artifacts[0].base64).toBeTruthy();
      expect(reportPayload.data.errorRows).toBe(1);

      const diffResult = await client.callTool({
        name: "kobo_diff_form",
        arguments: {
          projectUid: "proj-1",
          description:
            "Formulario de seguimiento con nombre completo, región, correo electrónico y fecha de visita.",
        },
      });
      const diffPayload = parseToolPayload(diffResult);
      expect(diffPayload.success).toBe(true);
      expect(diffPayload.data.diff.addedFields.length).toBeGreaterThan(0);

      const replaceConfirmation = await client.callTool({
        name: "kobo_replace_form",
        arguments: {
          projectUid: "proj-1",
          description:
            "Formulario actualizado con nombre completo, región, teléfono y observaciones.",
          deployAfterReplace: true,
        },
      });
      const replaceConfirmationPayload = parseToolPayload(replaceConfirmation);
      expect(replaceConfirmationPayload.requiresConfirmation.token).toBeTruthy();

      const replaceResult = await client.callTool({
        name: "kobo_replace_form",
        arguments: {
          projectUid: "proj-1",
          description:
            "Formulario actualizado con nombre completo, región, teléfono y observaciones.",
          deployAfterReplace: true,
          confirmationToken: replaceConfirmationPayload.requiresConfirmation.token,
        },
      });
      const replacePayload = parseToolPayload(replaceResult);
      expect(replacePayload.success).toBe(true);
      expect(replacePayload.data.diff.addedFields.length).toBeGreaterThan(0);
    } finally {
      await transport.close();
    }
  });

  it("cubre diccionario, análisis agregado, revisión avanzada y lineage", async () => {
    const { client, transport } = await connectClient();
    try {
      const dictionaryResult = await client.callTool({
        name: "kobo_get_project_schema",
        arguments: {
          projectUid: "proj-1",
          view: "dictionary",
          artifactFormat: "markdown",
        },
      });
      const dictionaryPayload = parseToolPayload(dictionaryResult);
      expect(dictionaryPayload.success).toBe(true);
      expect(dictionaryPayload.artifacts[0].base64).toBeTruthy();

      const analyzeCountResult = await client.callTool({
        name: "kobo_analyze_submissions",
        arguments: {
          projectUid: "proj-1",
          mode: "count",
        },
      });
      const analyzeCountPayload = parseToolPayload(analyzeCountResult);
      expect(analyzeCountPayload.success).toBe(true);
      expect(analyzeCountPayload.data.count).toBeGreaterThanOrEqual(3);

      const analyzeDistributionResult = await client.callTool({
        name: "kobo_analyze_submissions",
        arguments: {
          projectUid: "proj-1",
          mode: "distribution",
          field: "region",
        },
      });
      const analyzeDistributionPayload = parseToolPayload(analyzeDistributionResult);
      expect(analyzeDistributionPayload.success).toBe(true);
      expect(analyzeDistributionPayload.data.rows.length).toBeGreaterThan(0);

      const duplicateCreate = await client.callTool({
        name: "kobo_create_submission",
        arguments: {
          projectUid: "proj-1",
          record: {
            nombre: "Maria Garcia",
            region: "Norte",
            telefono: "7000-9999",
          },
        },
      });
      const duplicateCreatePayload = parseToolPayload(duplicateCreate);
      expect(duplicateCreatePayload.success).toBe(true);

      const duplicatesResult = await client.callTool({
        name: "kobo_review_submissions",
        arguments: {
          projectUid: "proj-1",
          mode: "duplicates",
          matchBy: ["nombre", "region"],
        },
      });
      const duplicatesPayload = parseToolPayload(duplicatesResult);
      expect(duplicatesPayload.success).toBe(true);
      expect(duplicatesPayload.data.totalGroups).toBeGreaterThan(0);

      const queueResult = await client.callTool({
        name: "kobo_review_submissions",
        arguments: {
          projectUid: "proj-1",
          mode: "queue",
          rules: [
            {
              kind: "duplicates",
              matchBy: ["nombre", "region"],
            },
          ],
        },
      });
      const queuePayload = parseToolPayload(queueResult);
      expect(queuePayload.success).toBe(true);
      expect(queuePayload.data.flaggedCount).toBeGreaterThan(0);

      const mergeConfirmation = await client.callTool({
        name: "kobo_review_submissions",
        arguments: {
          projectUid: "proj-1",
          mode: "merge",
          primarySubmissionId: "1",
          secondarySubmissionIds: [String(duplicateCreatePayload.data._id)],
          mergeStrategy: "fill_blanks_only",
        },
      });
      const mergeConfirmationPayload = parseToolPayload(mergeConfirmation);
      expect(mergeConfirmationPayload.requiresConfirmation.token).toBeTruthy();

      const mergeResult = await client.callTool({
        name: "kobo_review_submissions",
        arguments: {
          projectUid: "proj-1",
          mode: "merge",
          primarySubmissionId: "1",
          secondarySubmissionIds: [String(duplicateCreatePayload.data._id)],
          mergeStrategy: "fill_blanks_only",
          confirmationToken: mergeConfirmationPayload.requiresConfirmation.token,
        },
      });
      const mergePayload = parseToolPayload(mergeResult);
      expect(mergePayload.success).toBe(true);
      expect(mergePayload.data.batchId).toBeTruthy();

      const lineageResult = await client.callTool({
        name: "kobo_review_submissions",
        arguments: {
          projectUid: "proj-1",
          mode: "lineage",
          submissionId: "1",
        },
      });
      const lineagePayload = parseToolPayload(lineageResult);
      expect(lineagePayload.success).toBe(true);
      expect(lineagePayload.data.events.length).toBeGreaterThan(0);
    } finally {
      await transport.close();
    }
  });

  it("cubre map_values + undo, export filtrado y connected projects", async () => {
    const { client, transport } = await connectClient();
    try {
      const createResult = await client.callTool({
        name: "kobo_create_submission",
        arguments: {
          projectUid: "proj-1",
          record: {
            nombre: "Registro Undo",
            region: "nrt",
          },
        },
      });
      const createPayload = parseToolPayload(createResult);
      expect(createPayload.success).toBe(true);

      const editConfirmation = await client.callTool({
        name: "kobo_bulk_edit",
        arguments: {
          projectUid: "proj-1",
          operation: "map_values",
          filter: {
            _id: createPayload.data._id,
          },
          field: "region",
          valueMap: {
            nrt: "Norte",
          },
        },
      });
      const editConfirmationPayload = parseToolPayload(editConfirmation);
      expect(editConfirmationPayload.requiresConfirmation.token).toBeTruthy();

      const editResult = await client.callTool({
        name: "kobo_bulk_edit",
        arguments: {
          projectUid: "proj-1",
          operation: "map_values",
          filter: {
            _id: createPayload.data._id,
          },
          field: "region",
          valueMap: {
            nrt: "Norte",
          },
          confirmationToken: editConfirmationPayload.requiresConfirmation.token,
        },
      });
      const editPayload = parseToolPayload(editResult);
      expect(editPayload.success).toBe(true);
      expect(editPayload.data.batchId).toBeTruthy();

      const updatedSubmission = await client.callTool({
        name: "kobo_get_submission",
        arguments: {
          projectUid: "proj-1",
          submissionId: String(createPayload.data._id),
        },
      });
      const updatedSubmissionPayload = parseToolPayload(updatedSubmission);
      expect(updatedSubmissionPayload.data.region).toBe("Norte");

      const undoConfirmation = await client.callTool({
        name: "kobo_bulk_edit",
        arguments: {
          projectUid: "proj-1",
          operation: "undo",
          snapshotBatchId: editPayload.data.batchId,
        },
      });
      const undoConfirmationPayload = parseToolPayload(undoConfirmation);
      expect(undoConfirmationPayload.requiresConfirmation.token).toBeTruthy();

      const undoResult = await client.callTool({
        name: "kobo_bulk_edit",
        arguments: {
          projectUid: "proj-1",
          operation: "undo",
          snapshotBatchId: editPayload.data.batchId,
          confirmationToken: undoConfirmationPayload.requiresConfirmation.token,
        },
      });
      const undoPayload = parseToolPayload(undoResult);
      expect(undoPayload.success).toBe(true);

      const revertedSubmission = await client.callTool({
        name: "kobo_get_submission",
        arguments: {
          projectUid: "proj-1",
          submissionId: String(createPayload.data._id),
        },
      });
      const revertedSubmissionPayload = parseToolPayload(revertedSubmission);
      expect(revertedSubmissionPayload.data.region).toBe("nrt");

      const exportResult = await client.callTool({
        name: "kobo_export_data",
        arguments: {
          projectUid: "proj-1",
          format: "csv",
          filters: {
            region: "Norte",
          },
          validationStatus: "approved",
        },
      });
      const exportPayload = parseToolPayload(exportResult);
      expect(exportPayload.success).toBe(true);
      expect(exportPayload.artifacts[0].url).toContain("exports");
      expect(exportPayload.message).toContain("filtrada");

      const childProjectResult = await client.callTool({
        name: "kobo_create_project",
        arguments: {
          name: "Child Connected",
        },
      });
      const childProjectPayload = parseToolPayload(childProjectResult);
      expect(childProjectPayload.success).toBe(true);

      const inspectBeforeResult = await client.callTool({
        name: "kobo_connect_project",
        arguments: {
          action: "inspect",
          childProjectUid: childProjectPayload.data.uid,
          parentProjectUid: "proj-1",
        },
      });
      const inspectBeforePayload = parseToolPayload(inspectBeforeResult);
      expect(inspectBeforePayload.success).toBe(true);
      expect(inspectBeforePayload.data.connections.length).toBe(0);

      const linkConfirmation = await client.callTool({
        name: "kobo_connect_project",
        arguments: {
          action: "link",
          childProjectUid: childProjectPayload.data.uid,
          parentProjectUid: "proj-1",
          externalName: "hogares",
          sharedFields: ["nombre", "region"],
        },
      });
      const linkConfirmationPayload = parseToolPayload(linkConfirmation);
      expect(linkConfirmationPayload.requiresConfirmation.token).toBeTruthy();

      const linkResult = await client.callTool({
        name: "kobo_connect_project",
        arguments: {
          action: "link",
          childProjectUid: childProjectPayload.data.uid,
          parentProjectUid: "proj-1",
          externalName: "hogares",
          sharedFields: ["nombre", "region"],
          confirmationToken: linkConfirmationPayload.requiresConfirmation.token,
        },
      });
      const linkPayload = parseToolPayload(linkResult);
      expect(linkPayload.success).toBe(true);
      expect(linkPayload.data.manifest.externalName).toBe("hogares");

      const refreshConfirmation = await client.callTool({
        name: "kobo_connect_project",
        arguments: {
          action: "refresh",
          childProjectUid: childProjectPayload.data.uid,
          parentProjectUid: "proj-1",
          externalName: "hogares",
          deployAfterRefresh: true,
        },
      });
      const refreshConfirmationPayload = parseToolPayload(refreshConfirmation);
      expect(refreshConfirmationPayload.requiresConfirmation.token).toBeTruthy();

      const refreshResult = await client.callTool({
        name: "kobo_connect_project",
        arguments: {
          action: "refresh",
          childProjectUid: childProjectPayload.data.uid,
          parentProjectUid: "proj-1",
          externalName: "hogares",
          deployAfterRefresh: true,
          confirmationToken: refreshConfirmationPayload.requiresConfirmation.token,
        },
      });
      const refreshPayload = parseToolPayload(refreshResult);
      expect(refreshPayload.success).toBe(true);

      const inspectAfterResult = await client.callTool({
        name: "kobo_connect_project",
        arguments: {
          action: "inspect",
          childProjectUid: childProjectPayload.data.uid,
        },
      });
      const inspectAfterPayload = parseToolPayload(inspectAfterResult);
      expect(inspectAfterPayload.success).toBe(true);
      expect(inspectAfterPayload.data.connections.length).toBe(1);
    } finally {
      await transport.close();
    }
  });
});
