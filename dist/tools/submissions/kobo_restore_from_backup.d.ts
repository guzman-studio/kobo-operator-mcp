import { z } from "zod";
import type { ServerServices } from "../../services.js";
/**
 * Vuelve a subir un envío desde un respaldo XML: si el envío existe, lo restaura al estado respaldado
 * (conserva el `_id`, restaura la validación); si fue eliminado, lo vuelve a crear (Kobo le asigna un
 * `_id` nuevo) con sus adjuntos si se indica la carpeta.
 */
export declare function createKoboRestoreFromBackupTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        submissionId: z.ZodUnion<readonly [z.ZodString, z.ZodNumber]>;
        xmlPath: z.ZodOptional<z.ZodString>;
        attachmentsDir: z.ZodOptional<z.ZodString>;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        submissionId: z.ZodUnion<readonly [z.ZodString, z.ZodNumber]>;
        xmlPath: z.ZodOptional<z.ZodString>;
        attachmentsDir: z.ZodOptional<z.ZodString>;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
