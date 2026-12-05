import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { z } from "zod";
import { getRecordValue } from "../../utils/recordPath.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
function safeName(name) {
    return name.replace(/[^\w.-]+/gu, "_");
}
/** `grupo/rep[2]/foto` → `grupo/rep/foto` (para comparar con la ruta del campo sin posiciones). */
function stripIndexes(path) {
    return path.replace(/\[(\d+|\*|@[^\]]*)\]/gu, "");
}
/**
 * Descarga los adjuntos (fotos de documentos, firmas, etc.) de envíos concretos a una carpeta local y
 * devuelve, junto a cada archivo, los valores registrados en Kobo para esa misma fila. Con eso se puede
 * abrir la imagen, leerla y compararla con lo registrado (nombre, número de documento, fecha…) sin
 * descargar nada a mano. No modifica Kobo.
 */
export function createKoboFetchAttachmentsTool(services) {
    const inputSchema = z.object({
        projectUid: z.string().optional(),
        /** Envíos a revisar. */
        submissionIds: z.array(z.union([z.string().min(1), z.number().int().positive()])).min(1).max(200),
        /** Campos de adjunto a bajar (p. ej. `grupo/rep[*]/foto`). Sin indicar: todos los adjuntos. */
        fields: z.array(z.string().min(1)).optional(),
        /**
         * Valores registrados que se muestran junto a cada archivo. Un nombre sin `/` se busca en la misma fila
         * que el adjunto (hermano); con `/` es una ruta completa del envío.
         */
        compareFields: z.array(z.string().min(1)).optional(),
        /** Solo imágenes (por defecto) o cualquier tipo de archivo. */
        imagesOnly: z.boolean().default(true),
        /** Carpeta de destino; por defecto `<KOBO_BACKUP_DIR>/adjuntos`. */
        outputDir: z.string().optional(),
        /** Tope de archivos por llamada (cada imagen leída cuesta tokens al analizarla). */
        maxFiles: z.number().int().min(1).max(500).default(50),
    });
    return {
        name: "kobo_fetch_attachments",
        description: toolDescription("Descarga a una carpeta local los adjuntos (p. ej. fotos de documentos) de envíos concretos y devuelve junto a cada archivo los valores registrados de su fila, para abrir la imagen y compararla con lo registrado. No modifica Kobo.", "Download submissions' attachments (e.g. ID document photos) to a local folder and return, next to each file, the values registered for its row, so the image can be opened and compared with the record. Does not modify Kobo."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
            const api = services.apis.submissions;
            const root = input.outputDir ? resolve(process.cwd(), input.outputDir) : join(api.getBackupDir(), "adjuntos");
            const wanted = input.fields?.map(stripIndexes);
            const ids = [...new Set(input.submissionIds.map(String))];
            const items = [];
            const errors = [];
            let skippedByLimit = 0;
            for (const id of ids) {
                let record;
                try {
                    record = (await api.getSubmission(projectUid, id, { skipCache: true }));
                }
                catch (error) {
                    errors.push(`${id}: ${error instanceof Error ? error.message : String(error)}`);
                    continue;
                }
                const attachments = (Array.isArray(record._attachments) ? record._attachments : []);
                for (const attachment of attachments) {
                    const xpath = attachment.question_xpath ?? "";
                    if (attachment.is_deleted || !attachment.download_url || !attachment.media_file_basename) {
                        continue;
                    }
                    if (wanted && !wanted.includes(stripIndexes(xpath))) {
                        continue;
                    }
                    if (input.imagesOnly && !(attachment.mimetype ?? "").startsWith("image/")) {
                        continue;
                    }
                    if (items.length >= input.maxFiles) {
                        skippedByLimit += 1;
                        continue;
                    }
                    const dir = join(root, id);
                    const file = join(dir, `${safeName(xpath)}__${safeName(attachment.media_file_basename)}`);
                    try {
                        if (!existsSync(file)) {
                            await mkdir(dir, { recursive: true });
                            await writeFile(file, await api.downloadFile(attachment.download_url));
                        }
                    }
                    catch (error) {
                        errors.push(`${id} ${xpath}: ${error instanceof Error ? error.message : String(error)}`);
                        continue;
                    }
                    const rowPrefix = xpath.includes("/") ? xpath.slice(0, xpath.lastIndexOf("/") + 1) : "";
                    const registrado = {};
                    for (const name of input.compareFields ?? []) {
                        const path = name.includes("/") ? name : `${rowPrefix}${name}`;
                        registrado[name] = getRecordValue(record, path) ?? null;
                    }
                    items.push({ submissionId: id, campo: xpath, archivo: file, tipo: attachment.mimetype ?? "", registrado });
                }
            }
            return {
                success: errors.length === 0,
                data: { archivos: items, errores: errors, omitidosPorLimite: skippedByLimit, carpeta: root },
                message: `Descargué ${items.length} adjunto(s) de ${ids.length} envío(s) en ${root}.` +
                    (skippedByLimit > 0 ? `\nOmití ${skippedByLimit} por el tope de ${input.maxFiles}; vuelve a llamar con menos envíos.` : "") +
                    (errors.length > 0 ? `\nErrores: ${errors.slice(0, 5).join("; ")}` : "") +
                    (items.length > 0 ? "\nAbre cada archivo para leerlo y compáralo con los valores de `registrado`." : ""),
            };
        }),
    };
}
//# sourceMappingURL=kobo_fetch_attachments.js.map