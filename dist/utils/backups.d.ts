/** Guarda un respaldo en la carpeta configurada (KOBO_BACKUP_DIR) y devuelve la ruta completa. */
export declare function writeBackupFile(dir: string, fileName: string, content: string | Buffer): Promise<string>;
