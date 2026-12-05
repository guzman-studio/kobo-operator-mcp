import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
/** Guarda un respaldo en la carpeta configurada (KOBO_BACKUP_DIR) y devuelve la ruta completa. */
export async function writeBackupFile(dir, fileName, content) {
    await mkdir(dir, { recursive: true });
    const target = join(dir, fileName);
    await writeFile(target, content);
    return target;
}
//# sourceMappingURL=backups.js.map