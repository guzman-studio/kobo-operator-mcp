import { z } from "zod";
import type { ServerServices } from "../../services.js";
/**
 * Adaptador de entrada: convierte una tabla (Excel, CSV) en una lista de cambios para `kobo_apply_changes`.
 * Compara cada valor con lo que hay hoy en Kobo: omite lo que ya está igual, informa de envíos o filas
 * inexistentes y guarda como condición previa (`expect`) el valor actual. No escribe nada en Kobo.
 * La tabla es solo un formato de entrada: la misma lista puede venir de cualquier otra fuente.
 */
export declare function createKoboChangesFromTableTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        filePath: z.ZodString;
        sheet: z.ZodOptional<z.ZodString>;
        idColumn: z.ZodDefault<z.ZodString>;
        repeat: z.ZodOptional<z.ZodObject<{
            path: z.ZodString;
            keyField: z.ZodString;
            keyColumn: z.ZodString;
        }, z.core.$strip>>;
        columnMap: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
        ignoreColumns: z.ZodOptional<z.ZodArray<z.ZodString>>;
        skipEmptyCells: z.ZodDefault<z.ZodBoolean>;
        outputFile: z.ZodOptional<z.ZodString>;
        inlineLimit: z.ZodDefault<z.ZodNumber>;
    }, z.core.$strip>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        filePath: z.ZodString;
        sheet: z.ZodOptional<z.ZodString>;
        idColumn: z.ZodDefault<z.ZodString>;
        repeat: z.ZodOptional<z.ZodObject<{
            path: z.ZodString;
            keyField: z.ZodString;
            keyColumn: z.ZodString;
        }, z.core.$strip>>;
        columnMap: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
        ignoreColumns: z.ZodOptional<z.ZodArray<z.ZodString>>;
        skipEmptyCells: z.ZodDefault<z.ZodBoolean>;
        outputFile: z.ZodOptional<z.ZodString>;
        inlineLimit: z.ZodDefault<z.ZodNumber>;
    }, z.core.$strip>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
