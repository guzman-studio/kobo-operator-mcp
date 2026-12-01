import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Alias de proyecto → UID. Se leen de `.kobo-aliases.json` (junto al MCP o en la carpeta actual) o de la
 * ruta en KOBO_ALIASES_FILE. Son datos del usuario, no del código.
 */
export function loadAliases(packageRoot: string, userCwd: string = process.cwd()): Record<string, string> {
  const candidates = [process.env.KOBO_ALIASES_FILE, resolve(packageRoot, ".kobo-aliases.json"), resolve(userCwd, ".kobo-aliases.json")];
  for (const file of candidates) {
    if (file && existsSync(file)) {
      try {
        return JSON.parse(readFileSync(file, "utf8")) as Record<string, string>;
      } catch {
        throw new Error(`No se pudo leer el archivo de alias ${file}: no es JSON válido.`);
      }
    }
  }
  return {};
}

export function resolveAlias(value: string | undefined, aliases: Record<string, string>): string {
  if (!value) {
    throw new Error("Falta el proyecto (UID o alias).");
  }
  return aliases[value] ?? aliases[value.toLowerCase()] ?? value;
}
