import type { KoboToolResult } from "../types.js";
/** Tope de caracteres de una respuesta; se cambia con KOBO_MAX_OUTPUT_CHARS (0 = sin tope). */
export declare function getMaxOutputChars(): number;
/**
 * Si la respuesta es demasiado grande, guarda la completa en un archivo y devuelve una versión
 * recortada (primeros elementos de cada lista) con la ruta del archivo. Así ninguna herramienta
 * puede desbordar el contexto del cliente, sin que cada una tenga que implementarlo.
 */
export declare function limitToolOutput(toolName: string, result: KoboToolResult, backupDir: string): string;
