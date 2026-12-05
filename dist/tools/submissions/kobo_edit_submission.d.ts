import { z } from "zod";
import type { ServerServices } from "../../services.js";
/** Valor guardado de un campo; soporta posición (`rep[3]/campo`) y clave (`rep[@clave=X]/campo`). */
export declare function readSavedValue(record: Record<string, unknown>, key: string): string | undefined;
/**
 * Reenviar la instancia por OpenRosa borra el estado de validación en Kobo. Esta función lo restaura
 * al que tenía antes, relee el envío sin caché y devuelve un resultado COMPACTO (no el envío entero):
 * verificación campo a campo de lo editado, estado y adjuntos.
 */
export declare function finishOpenRosaEdit(services: ServerServices, projectUid: string, submissionId: string, before: unknown, expected: Record<string, string>): Promise<{
    updated: Record<string, unknown>;
    note: string;
}>;
export declare function createKoboEditSubmissionTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        submissionId: z.ZodUnion<readonly [z.ZodString, z.ZodNumber]>;
        changes: z.ZodDefault<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
        removeRepeatRows: z.ZodOptional<z.ZodObject<{
            path: z.ZodString;
            indices: z.ZodArray<z.ZodNumber>;
            expectContains: z.ZodOptional<z.ZodString>;
        }, z.core.$strip>>;
        attachFiles: z.ZodOptional<z.ZodArray<z.ZodObject<{
            field: z.ZodString;
            fromSubmissionId: z.ZodUnion<readonly [z.ZodString, z.ZodNumber]>;
            fromField: z.ZodString;
        }, z.core.$strip>>>;
        createMissing: z.ZodDefault<z.ZodBoolean>;
        skipConfirmation: z.ZodDefault<z.ZodBoolean>;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        submissionId: z.ZodUnion<readonly [z.ZodString, z.ZodNumber]>;
        changes: z.ZodDefault<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
        removeRepeatRows: z.ZodOptional<z.ZodObject<{
            path: z.ZodString;
            indices: z.ZodArray<z.ZodNumber>;
            expectContains: z.ZodOptional<z.ZodString>;
        }, z.core.$strip>>;
        attachFiles: z.ZodOptional<z.ZodArray<z.ZodObject<{
            field: z.ZodString;
            fromSubmissionId: z.ZodUnion<readonly [z.ZodString, z.ZodNumber]>;
            fromField: z.ZodString;
        }, z.core.$strip>>>;
        createMissing: z.ZodDefault<z.ZodBoolean>;
        skipConfirmation: z.ZodDefault<z.ZodBoolean>;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
