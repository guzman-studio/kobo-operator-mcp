import { z } from "zod";

import type { ServerServices } from "../../services.js";
import { safeToolCall, toolDescription } from "../helpers.js";
import {
  bulkCleanActionSchema,
  bulkEditInputSchema,
  executeBulkEdit,
} from "./kobo_bulk_edit.js";

export function createKoboBulkCleanTool(services: ServerServices) {
  const inputSchema = z.object({
    projectUid: z.string().optional(),
    filter: z.record(z.string(), z.unknown()).optional(),
    filters: z.record(z.string(), z.unknown()).optional(),
    field: z.string().min(1),
    action: bulkCleanActionSchema,
    skipConfirmation: z.boolean().default(false),
    confirmationToken: z.string().optional(),
  });

  return {
    name: "kobo_bulk_clean",
    description: toolDescription(
      "Limpia o anonimiza un campo en múltiples registros, por ejemplo para recortar espacios o enmascarar PII.",
      "Clean or anonymize a field across multiple submissions, such as trimming whitespace or masking PII.",
    ),
    inputSchema,
    handler: async (input: z.infer<typeof inputSchema>, context) =>
      safeToolCall(services, async () =>
        executeBulkEdit(
          services,
          bulkEditInputSchema.parse({
            ...input,
            operation: "clean",
          }),
          context,
        ),
      ),
  };
}
