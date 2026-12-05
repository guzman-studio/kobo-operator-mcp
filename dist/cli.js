#!/usr/bin/env node
/**
 * CLI de SOLO LECTURA sobre las mismas herramientas del MCP (mismos filtros, mismas exportaciones).
 * Sirve para repetir análisis desde la terminal o desde scripts sin pasar por el contexto de una conversación.
 * Las escrituras y los borrados NO están disponibles aquí: se hacen solo por el MCP, con respaldo y confirmación.
 */
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadDotenv } from "dotenv";
const userCwd = process.cwd();
const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
loadDotenv({ path: resolve(packageRoot, ".env") });
// El estado local y los respaldos viven junto al MCP, igual que cuando lo arranca el cliente.
process.chdir(packageRoot);
const { loadConfig } = await import("./config.js");
const { createServices } = await import("./services.js");
const { createMealToolRegistry } = await import("./tools/index.js");
const { limitToolOutput } = await import("./utils/outputLimit.js");
const { loadAliases, resolveAlias } = await import("./utils/aliases.js");
/** Herramientas que no modifican nada en Kobo. */
const READ_ONLY_TOOLS = new Set([
    "kobo_list_projects",
    "kobo_get_project",
    "kobo_get_project_schema",
    "kobo_get_form",
    "kobo_list_fields",
    "kobo_get_deployment",
    "kobo_get_live_links",
    "kobo_list_permissions",
    "kobo_get_effective_permissions",
    "kobo_search_submissions",
    "kobo_resolve_submission",
    "kobo_get_submission",
    "kobo_analyze_submissions",
    "kobo_review_submissions",
    "kobo_dqa",
    "kobo_check_rules",
    "kobo_compare_datasets",
    "kobo_monitor_progress",
    "kobo_indicator",
    "kobo_list_submission_media",
    "kobo_export_data",
    "kobo_export_repeat_groups",
    "kobo_export_list",
    "kobo_export_get",
    "kobo_get_project_activity",
    "kobo_get_project_logs",
    "kobo_get_account_logs",
]);
const HELP = `kobo — consultas de solo lectura sobre KoboToolbox (mismas herramientas del MCP)

Uso:
  kobo projects [--search texto] [--status active|archived|all]
  kobo fields  <proyecto> [--search t] [--group g] [--type tipo] [--limit n] [--offset n] [--detail]
  kobo find    <proyecto> [campo=valor ...] [--query texto] [--fields a,b] [--limit n] [--approved]
  kobo get     <proyecto> <id> [--fields a,b]
  kobo export  <proyecto> --out archivo.csv [--xls] [--names] [--all-versions] [--approved] [campo=valor ...]
  kobo call    <kobo_herramienta> '<json con los argumentos>'
  kobo tools                          lista las herramientas permitidas aquí

<proyecto> es un UID o un alias de .kobo-aliases.json (junto al MCP, o la ruta en KOBO_ALIASES_FILE):
  { "fsu": "a4o5…", "cs1": "addEN…" }
Opciones generales: --json (imprime solo el resultado como JSON).
campo=valor usa el nombre corto de la pregunta ("idficha=4844465"); admite rutas completas.`;
function parseArgs(argv) {
    const positional = [];
    const pairs = [];
    const flags = {};
    for (let index = 0; index < argv.length; index += 1) {
        const arg = argv[index];
        if (arg.startsWith("--")) {
            const name = arg.slice(2);
            const next = argv[index + 1];
            if (next !== undefined && !next.startsWith("--") && !["json", "detail", "xls", "csv", "names", "all-versions", "approved"].includes(name)) {
                flags[name] = next;
                index += 1;
            }
            else {
                flags[name] = true;
            }
        }
        else if (/^[^=\s]+=/u.test(arg) && !arg.startsWith("{")) {
            const cut = arg.indexOf("=");
            pairs.push([arg.slice(0, cut), arg.slice(cut + 1)]);
        }
        else {
            positional.push(arg);
        }
    }
    return { positional, flags, pairs };
}
function resolveProject(value, aliases) {
    if (!value) {
        throw new Error("Falta el proyecto (UID o alias). Usa `kobo projects` para verlos.");
    }
    return resolveAlias(value, aliases);
}
function csv(value) {
    return typeof value === "string" ? value.split(",").map((item) => item.trim()).filter(Boolean) : undefined;
}
function toFilters(pairs) {
    return pairs.length > 0 ? Object.fromEntries(pairs) : undefined;
}
async function main() {
    const [command, ...rest] = process.argv.slice(2);
    if (!command || command === "help" || command === "--help" || command === "-h") {
        console.log(HELP);
        return 0;
    }
    const config = loadConfig();
    const services = createServices(config);
    const tools = new Map(createMealToolRegistry(services).filter((tool) => READ_ONLY_TOOLS.has(tool.name)).map((tool) => [tool.name, tool]));
    if (command === "tools") {
        console.log([...tools.keys()].sort().join("\n"));
        return 0;
    }
    const { positional, flags, pairs } = parseArgs(rest);
    const aliases = loadAliases(packageRoot, userCwd);
    let toolName;
    let input;
    switch (command) {
        case "projects":
            toolName = "kobo_list_projects";
            input = { ...(flags.search ? { search: flags.search } : {}), ...(flags.status ? { status: flags.status } : {}) };
            break;
        case "fields":
            toolName = "kobo_list_fields";
            input = {
                projectUid: resolveProject(positional[0], aliases),
                ...(flags.search ? { search: flags.search } : {}),
                ...(flags.group ? { group: flags.group } : {}),
                ...(flags.type ? { type: flags.type } : {}),
                ...(flags.limit ? { limit: Number(flags.limit) } : {}),
                ...(flags.offset ? { offset: Number(flags.offset) } : {}),
                ...(flags.detail ? { detail: true } : {}),
            };
            break;
        case "find":
            toolName = "kobo_search_submissions";
            input = {
                projectUid: resolveProject(positional[0], aliases),
                ...(toFilters(pairs) ? { filters: toFilters(pairs) } : {}),
                ...(flags.query ? { query: flags.query } : {}),
                ...(csv(flags.fields) ? { fields: csv(flags.fields) } : {}),
                ...(flags.limit ? { limit: Number(flags.limit) } : {}),
                ...(flags.approved ? { validationStatus: "approved" } : {}),
            };
            break;
        case "get":
            toolName = "kobo_get_submission";
            input = {
                projectUid: resolveProject(positional[0], aliases),
                submissionId: positional[1],
                ...(csv(flags.fields) ? { fields: csv(flags.fields) } : {}),
            };
            break;
        case "export": {
            toolName = "kobo_export_data";
            if (typeof flags.out !== "string") {
                throw new Error("Falta --out archivo (ruta donde guardar la exportación).");
            }
            input = {
                projectUid: resolveProject(positional[0], aliases),
                format: flags.xls ? "xls" : "csv",
                localPath: resolve(userCwd, flags.out),
                ...(flags.names ? { useLabels: false } : {}),
                ...(flags["all-versions"] ? { includeAllVersions: true } : {}),
                ...(flags.approved ? { validationStatus: "approved" } : {}),
                ...(toFilters(pairs) ? { filters: toFilters(pairs) } : {}),
            };
            break;
        }
        case "call": {
            toolName = positional[0] ?? "";
            try {
                input = JSON.parse(positional[1] ?? "{}");
            }
            catch {
                throw new Error("Los argumentos de `call` deben ser JSON válido (entre comillas simples).");
            }
            if (typeof input.projectUid === "string") {
                input.projectUid = resolveProject(input.projectUid, aliases);
            }
            break;
        }
        default:
            console.error(`Comando desconocido: ${command}\n\n${HELP}`);
            return 2;
    }
    const tool = tools.get(toolName);
    if (!tool) {
        throw new Error(READ_ONLY_TOOLS.has(toolName)
            ? `La herramienta ${toolName} no está disponible.`
            : `${toolName || "(sin nombre)"} no está permitida en el CLI: es de solo lectura. Usa el MCP para escribir.`);
    }
    const result = await tool.handler(tool.inputSchema.parse(input), { sessionId: "cli" });
    const backupDir = config.KOBO_BACKUP_DIR ?? resolve(packageRoot, "respaldos-kobo");
    if (flags.json) {
        console.log(limitToolOutput(toolName, { ...result, message: result.message ?? "" }, backupDir));
    }
    else if (result.data !== undefined && result.success) {
        // Con datos: solo los datos (el mensaje repetiría lo mismo en texto). Si no hay datos o falló, el mensaje.
        const text = limitToolOutput(toolName, { success: true, data: result.data, message: "" }, backupDir);
        console.log(JSON.parse(text).data === undefined ? text : JSON.stringify(JSON.parse(text).data, null, 2));
    }
    else {
        console.log(result.message);
    }
    return result.success ? 0 : 1;
}
main()
    .then((code) => {
    process.exitCode = code;
})
    .catch((error) => {
    console.error(`kobo: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
});
//# sourceMappingURL=cli.js.map