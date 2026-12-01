import { z } from "zod";

import type { ServerServices } from "../../services.js";
import type { KoboToolResult, ToolRuntimeContext } from "../../types.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";

const inputSchema = z.object({
  projectUid: z.string().optional(),
  batchId: z.string().optional().describe("Detalle de un lote concreto (valores antes/después por registro)"),
  limit: z.number().int().positive().max(200).default(20),
});

export function createKoboAuditLogTool(services: ServerServices) {
  return {
    name: "kobo_audit_log",
    description: toolDescription(
      "Bitácora local de todo lo que este MCP modificó: lotes de edición con herramienta, fecha, resumen y registros afectados. Con batchId muestra el valor anterior y el nuevo de cada campo, y cómo deshacer (kobo_bulk_edit operation=undo).",
      "Local audit trail of every change this MCP made: batches with tool, date, summary and affected records. With batchId shows before/after values and how to undo.",
    ),
    inputSchema,
    handler: async (input: z.infer<typeof inputSchema>, context: ToolRuntimeContext): Promise<KoboToolResult> =>
      safeToolCall(services, async () => {
        const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
        if (input.batchId) {
          const batch = await services.core.auditStore.getBatch(input.batchId);
          if (!batch || batch.projectUid !== projectUid) {
            return { success: false, message: `No existe el lote ${input.batchId} en este proyecto.` };
          }
          return {
            success: true,
            data: batch,
            message: [
              `Lote ${batch.batchId} · ${batch.toolName} · ${batch.createdAt}`,
              batch.summary,
              ...batch.entries.slice(0, 50).map((entry) => `  #${entry.submissionId} ${entry.action}: ${JSON.stringify(entry.before ?? {})} → ${JSON.stringify(entry.after ?? {})}`),
              batch.entries.length > 50 ? `  … y ${batch.entries.length - 50} más` : "",
              `Deshacer: kobo_bulk_edit { operation: "undo", snapshotBatchId: "${batch.batchId}" }`,
            ].filter(Boolean).join("\n"),
          };
        }
        const batches = (await services.core.auditStore.listBatchesForProject(projectUid)).slice(0, input.limit);
        return {
          success: true,
          data: batches.map((batch) => ({ batchId: batch.batchId, tool: batch.toolName, createdAt: batch.createdAt, summary: batch.summary, entries: batch.entries.length })),
          message: batches.length
            ? batches.map((batch) => `${batch.createdAt} · ${batch.toolName} · ${batch.entries.length} registros · ${batch.batchId} · ${batch.summary}`).join("\n")
            : "Este MCP aún no ha modificado registros de este proyecto.",
        };
      }),
  };
}
