import { z } from "zod";
import type { KoboToolResult, ValidationReport } from "../types.js";
import type { ServerServices } from "../services.js";
export declare const toolFileInputSchema: z.ZodUnion<readonly [z.ZodObject<{
    filePath: z.ZodString;
}, z.core.$strip>, z.ZodObject<{
    inlineBase64: z.ZodString;
    fileName: z.ZodString;
    mimeType: z.ZodString;
}, z.core.$strip>]>;
export declare function toolDescription(spanish: string, english: string): string;
export declare function safeToolCall(services: ServerServices, execute: () => Promise<KoboToolResult>): Promise<KoboToolResult>;
export declare function resolveProjectUid(services: ServerServices, sessionId: string, providedProjectUid?: string): Promise<string>;
/**
 * Deja listos los filtros y campos de una consulta de envíos:
 * - nombres cortos ("idficha") → ruta completa ("g_ident/idficha"), buscándolos en el formulario
 * - valores numéricos y listas → condiciones que funcionan aunque Kobo guarde el dato como texto
 * - operadores amigables (contains, in, gte…) → operadores de consulta
 * Si un nombre corto existe en varios grupos, falla pidiendo la ruta completa (no adivina).
 */
export declare function prepareSubmissionQuery<T extends {
    filters?: Record<string, unknown>;
    fields?: string[];
}>(services: ServerServices, projectUid: string, input: T): Promise<T>;
export declare function formatValidationReport(validation: ValidationReport): string;
