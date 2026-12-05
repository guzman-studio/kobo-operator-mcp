import { z } from "zod";

import type { ServerServices } from "../../services.js";
import { safeToolCall, toolDescription } from "../helpers.js";
import {
  bulkEditInputSchema,
  bulkStandardizeStrategySchema,
  executeBulkEdit,
} from "./kobo_bulk_edit.js";

export function createKoboBulkStandardizeTool(services: ServerServices) {
  const inputSchema = z.object({
    projectUid: z.string().optional(),
    filter: z.record(z.string(), z.unknown()).optional(),
    filters: z.record(z.string(), z.unknown()).optional(),
    field: z.string().min(1),
    strategy: bulkStandardizeStrategySchema,
    valueMap: z.record(z.string(), z.string()).optional(),
    skipConfirmation: z.boolean().default(false),
    confirmationToken: z.string().optional(),
  });

  return {
    name: "kobo_bulk_standardize",
    description: toolDescription(
      "Estandariza valores de un campo existente en múltiples registros usando reglas de texto o un mapa de equivalencias.",
      "Standardize values of an existing field across multiple submissions using text normalization rules or a value map.",
    ),
    inputSchema,
    handler: async (input: z.infer<typeof inputSchema>, context) =>
      safeToolCall(services, async () =>
        executeBulkEdit(
          services,
          bulkEditInputSchema.parse({
            ...input,
            operation: "standardize",
          }),
          context,
        ),
      ),
  };
}
