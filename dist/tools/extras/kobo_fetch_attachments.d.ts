import { z } from "zod";
import type { ServerServices } from "../../services.js";
/**
 * Descarga los adjuntos (fotos de documentos, firmas, etc.) de envíos concretos a una carpeta local y
 * devuelve, junto a cada archivo, los valores registrados en Kobo para esa misma fila. Con eso se puede
 * abrir la imagen, leerla y compararla con lo registrado (nombre, número de documento, fecha…) sin
 * descargar nada a mano. No modifica Kobo.
 */
export declare function createKoboFetchAttachmentsTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        submissionIds: z.ZodArray<z.ZodUnion<readonly [z.ZodString, z.ZodNumber]>>;
        fields: z.ZodOptional<z.ZodArray<z.ZodString>>;
        compareFields: z.ZodOptional<z.ZodArray<z.ZodString>>;
        imagesOnly: z.ZodDefault<z.ZodBoolean>;
        outputDir: z.ZodOptional<z.ZodString>;
        maxFiles: z.ZodDefault<z.ZodNumber>;
    }, z.core.$strip>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        submissionIds: z.ZodArray<z.ZodUnion<readonly [z.ZodString, z.ZodNumber]>>;
        fields: z.ZodOptional<z.ZodArray<z.ZodString>>;
        compareFields: z.ZodOptional<z.ZodArray<z.ZodString>>;
        imagesOnly: z.ZodDefault<z.ZodBoolean>;
        outputDir: z.ZodOptional<z.ZodString>;
        maxFiles: z.ZodDefault<z.ZodNumber>;
    }, z.core.$strip>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
