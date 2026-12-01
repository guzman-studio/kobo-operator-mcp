import { z } from "zod";

import type { KoboToolResult, ValidationReport } from "../types.js";
import type { ServerServices } from "../services.js";
import { describeAmbiguity, expandFilters, resolveFieldNames } from "../utils/filterResolver.js";

export const toolFileInputSchema = z.union([
  z.object({
    filePath: z.string().min(1).describe("Ruta local del archivo"),
  }),
  z.object({
    inlineBase64: z.string().min(1).describe("Contenido del archivo en base64"),
    fileName: z.string().min(1).describe("Nombre original del archivo"),
    mimeType: z.string().min(1).describe("Tipo MIME del archivo"),
  }),
]);

export function toolDescription(spanish: string, english: string): string {
  return `${spanish}\n\nEN: ${english}`;
}

export async function safeToolCall(
  services: ServerServices,
  execute: () => Promise<KoboToolResult>,
): Promise<KoboToolResult> {
  try {
    return await execute();
  } catch (error) {
    return {
      success: false,
      message: services.core.responseFormatter.formatError(error),
    };
  }
}

export async function resolveProjectUid(
  services: ServerServices,
  sessionId: string,
  providedProjectUid?: string,
): Promise<string> {
  if (providedProjectUid) {
    services.core.contextManager.setActiveProject(sessionId, providedProjectUid);
    return providedProjectUid;
  }

  const context = services.core.contextManager.getContext(sessionId);
  if (context.activeProjectUid) {
    return context.activeProjectUid;
  }

  if (services.config.KOBO_DEFAULT_PROJECT_UID) {
    services.core.contextManager.setActiveProject(
      sessionId,
      services.config.KOBO_DEFAULT_PROJECT_UID,
    );
    return services.config.KOBO_DEFAULT_PROJECT_UID;
  }

  throw new Error(
    "Debes indicar el projectUid o seleccionar primero un proyecto activo en esta conversación.",
  );
}

function needsNameLookup(name: string): boolean {
  return !name.includes("/") && !name.startsWith("_") && !name.startsWith("$");
}

/**
 * Deja listos los filtros y campos de una consulta de envíos:
 * - nombres cortos ("idficha") → ruta completa ("g_ident/idficha"), buscándolos en el formulario
 * - valores numéricos y listas → condiciones que funcionan aunque Kobo guarde el dato como texto
 * - operadores amigables (contains, in, gte…) → operadores de consulta
 * Si un nombre corto existe en varios grupos, falla pidiendo la ruta completa (no adivina).
 */
export async function prepareSubmissionQuery<T extends { filters?: Record<string, unknown>; fields?: string[] }>(
  services: ServerServices,
  projectUid: string,
  input: T,
): Promise<T> {
  const names = [...Object.keys(input.filters ?? {}), ...(input.fields ?? [])];
  const schemaFields = names.some(needsNameLookup)
    ? await services.apis.forms.listFields(projectUid).catch(() => [])
    : [];

  const expanded = expandFilters(input.filters, schemaFields);
  const fieldResolution = input.fields ? resolveFieldNames(input.fields, schemaFields) : undefined;
  const ambiguous = { ...expanded.resolution.ambiguous, ...(fieldResolution?.ambiguous ?? {}) };
  const ambiguity = describeAmbiguity(ambiguous);
  if (ambiguity) {
    throw new Error(ambiguity);
  }

  return {
    ...input,
    ...(expanded.filters ? { filters: expanded.filters } : {}),
    ...(input.fields && fieldResolution
      ? { fields: input.fields.map((name) => fieldResolution.resolved[name] ?? name) }
      : {}),
  };
}

export function formatValidationReport(validation: ValidationReport): string {
  const lines = [
    validation.valid ? "Validación completada sin errores críticos." : "La validación encontró errores.",
  ];

  if (validation.errors.length > 0) {
    lines.push("", "Errores:");
    lines.push(
      ...validation.errors.map(
        (error) => `- Fila ${error.row}, campo ${error.field}: ${error.message}`,
      ),
    );
  }

  if (validation.warnings.length > 0) {
    lines.push("", "Advertencias:");
    lines.push(
      ...validation.warnings.map(
        (warning) => `- Fila ${warning.row}, campo ${warning.field}: ${warning.message}`,
      ),
    );
  }

  return lines.join("\n");
}
