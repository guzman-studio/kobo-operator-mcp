/**
 * Alias de proyecto → UID. Se leen de `.kobo-aliases.json` (junto al MCP o en la carpeta actual) o de la
 * ruta en KOBO_ALIASES_FILE. Son datos del usuario, no del código.
 */
export declare function loadAliases(packageRoot: string, userCwd?: string): Record<string, string>;
export declare function resolveAlias(value: string | undefined, aliases: Record<string, string>): string;
