import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { z } from "zod";
import { getRecordValue, hasRepeatRows } from "../../utils/recordPath.js";
import { readTabularFile } from "../../utils/qualityWorkbook.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
/**
 * Adaptador de entrada: convierte una tabla (Excel, CSV) en una lista de cambios para `kobo_apply_changes`.
 * Compara cada valor con lo que hay hoy en Kobo: omite lo que ya está igual, informa de envíos o filas
 * inexistentes y guarda como condición previa (`expect`) el valor actual. No escribe nada en Kobo.
 * La tabla es solo un formato de entrada: la misma lista puede venir de cualquier otra fuente.
 */
export function createKoboChangesFromTableTool(services) {
    const inputSchema = z.object({
        projectUid: z.string().optional(),
        filePath: z.string().min(1),
        sheet: z.string().optional(),
        /** Columna con el _id del envío. */
        idColumn: z.string().default("_id"),
        /**
         * Si cada fila corrige una fila de un grupo repetible: ruta de la repetición, campo que la identifica
         * y columna del archivo con ese identificador. Los demás encabezados son campos de la repetición.
         */
        repeat: z
            .object({ path: z.string().min(1), keyField: z.string().min(1), keyColumn: z.string().min(1) })
            .optional(),
        /** Encabezado → ruta del campo, cuando se llaman distinto (sin esto, el encabezado es la ruta). */
        columnMap: z.record(z.string(), z.string()).optional(),
        /** Columnas del archivo que no se aplican (notas, nombres, etc.). */
        ignoreColumns: z.array(z.string()).optional(),
        /** Celda vacía = no tocar el campo (por defecto). Con false, una celda vacía vacía el campo. */
        skipEmptyCells: z.boolean().default(true),
        /** Opcional: guarda también la lista de cambios en un archivo JSON (útil si es muy grande). */
        outputFile: z.string().optional(),
        /** Máximo de cambios devueltos directamente en la respuesta. */
        inlineLimit: z.number().int().min(1).max(2000).default(500),
    });
    return {
        name: "kobo_changes_from_table",
        description: toolDescription("Convierte una tabla (Excel o CSV) en una lista de cambios para kobo_apply_changes: compara con Kobo, omite lo que ya está igual, informa de envíos o filas inexistentes y añade condiciones previas. Soporta filas que corrigen filas de un grupo repetible por su clave. No escribe en Kobo.", "Turn a table (Excel or CSV) into a list of changes for kobo_apply_changes: compares with Kobo, skips what already matches, reports missing submissions or rows, and adds preconditions. Supports rows that fix repeat-group rows by key. Writes nothing to Kobo."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
            const filePath = resolve(process.cwd(), input.filePath);
            const table = readTabularFile(await readFile(filePath), input.sheet);
            if (!table.columns.includes(input.idColumn)) {
                throw new Error(`No encontré la columna '${input.idColumn}'. Columnas: ${table.columns.join(", ")}.`);
            }
            if (input.repeat && !table.columns.includes(input.repeat.keyColumn)) {
                throw new Error(`No encontré la columna de clave '${input.repeat.keyColumn}'. Columnas: ${table.columns.join(", ")}.`);
            }
            const records = (await services.apis.submissions.listAllSubmissions(projectUid, {}));
            const byId = new Map(records.map((record) => [String(record._id), record]));
            const skipColumns = new Set([input.idColumn, input.repeat?.keyColumn, ...(input.ignoreColumns ?? [])]);
            const fieldColumns = table.columns.filter((column) => !skipColumns.has(column));
            const items = new Map();
            const notFound = new Set();
            const missingRows = [];
            let alreadyEqual = 0;
            let toChange = 0;
            let emptyCells = 0;
            for (const row of table.rows) {
                const id = String(row[input.idColumn] ?? "").trim();
                if (!id) {
                    continue;
                }
                const record = byId.get(id);
                if (!record) {
                    notFound.add(id);
                    continue;
                }
                const rowKey = input.repeat ? String(row[input.repeat.keyColumn] ?? "").trim() : "";
                for (const column of fieldColumns) {
                    const raw = row[column];
                    const value = raw === null || raw === undefined ? "" : String(raw).trim();
                    if (value === "" && input.skipEmptyCells) {
                        emptyCells += 1;
                        continue;
                    }
                    const target = input.columnMap?.[column] ?? column;
                    const path = input.repeat
                        ? `${input.repeat.path}[@${input.repeat.keyField}=${rowKey}]/${target}`
                        : target;
                    if (!hasRepeatRows(record, path)) {
                        missingRows.push(`${id}: ${path}`);
                        continue;
                    }
                    const current = getRecordValue(record, path) ?? "";
                    if (current === value) {
                        alreadyEqual += 1;
                        continue;
                    }
                    const item = items.get(id) ?? { submissionId: id, changes: {}, expect: {}, attachFiles: [] };
                    item.changes[path] = value;
                    item.expect[path] = current;
                    items.set(id, item);
                    toChange += 1;
                }
            }
            const plan = [...items.values()];
            let outputFile;
            if (input.outputFile) {
                outputFile = resolve(process.cwd(), input.outputFile);
                await writeFile(outputFile, JSON.stringify(plan, null, 1), "utf8");
            }
            const inline = plan.slice(0, input.inlineLimit);
            const example = plan[0] ? `\nEjemplo: ${plan[0].submissionId} → ${JSON.stringify(plan[0].changes).slice(0, 200)}` : "";
            return {
                success: true,
                data: {
                    filasLeidas: table.rows.length,
                    envios: plan.length,
                    camposACambiar: toChange,
                    yaIguales: alreadyEqual,
                    celdasVacias: emptyCells,
                    enviosNoEncontrados: [...notFound].slice(0, 50),
                    filasInexistentes: missingRows.slice(0, 50),
                    cambios: inline,
                    cambiosOmitidosEnRespuesta: plan.length - inline.length,
                    archivo: outputFile ?? null,
                },
                message: `Leí ${table.rows.length} fila(s) de '${table.sheet}': ${plan.length} envío(s) con ${toChange} campo(s) por cambiar; ${alreadyEqual} ya estaban igual.` +
                    (notFound.size > 0 ? `\nNo existen en Kobo: ${[...notFound].slice(0, 10).join(", ")}${notFound.size > 10 ? "…" : ""} (${notFound.size}).` : "") +
                    (missingRows.length > 0 ? `\nFilas de repetición que no existen: ${missingRows.slice(0, 5).join("; ")}${missingRows.length > 5 ? "…" : ""} (${missingRows.length}).` : "") +
                    (plan.length > 0
                        ? `\nLa lista de cambios va en la respuesta (${inline.length} de ${plan.length}); pásala a kobo_apply_changes${outputFile ? ` o usa el archivo ${outputFile}` : ""}.${example}`
                        : "\nNo hay nada que cambiar."),
            };
        }),
    };
}
//# sourceMappingURL=kobo_changes_from_table.js.map