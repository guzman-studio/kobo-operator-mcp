import { z } from "zod";

import type { ServerServices } from "../../services.js";
import type { BulkFileAnalysis } from "../../types.js";
import { readToolFileInput } from "../../utils/fileInputs.js";
import { analyzeBulkRecords, parseTabularRecords } from "../../utils/bulkSubmissions.js";
import { resolveProjectUid, toolFileInputSchema } from "../helpers.js";

export const bulkFileInputSchema = z.object({
  projectUid: z.string().optional(),
  file: toolFileInputSchema,
});

export async function loadBulkAnalysis(
  services: ServerServices,
  sessionId: string,
  input: z.infer<typeof bulkFileInputSchema>,
): Promise<{
  projectUid: string;
  analysis: BulkFileAnalysis;
}> {
  const projectUid = await resolveProjectUid(services, sessionId, input.projectUid);
  const schema = await services.apis.forms.getProjectSchema(projectUid);
  const file = await readToolFileInput(input.file);
  const parsed = parseTabularRecords(file.buffer, file.fileName, file.mimeType);
  const analysis = analyzeBulkRecords(schema, parsed, file.fileName, file.buffer);

  return {
    projectUid,
    analysis,
  };
}

export function ensureMatchByPresent(
  analysis: BulkFileAnalysis,
  matchBy: string[],
): void {
  const missing = matchBy.filter((field) => !analysis.mappedColumns.includes(field));
  if (missing.length > 0) {
    throw new Error(
      `El archivo no contiene columnas mapeadas para estos campos de coincidencia: ${missing.join(", ")}.`,
    );
  }
}
