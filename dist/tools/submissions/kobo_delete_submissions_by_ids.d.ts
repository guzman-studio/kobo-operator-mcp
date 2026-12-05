import { z } from "zod";
import type { ServerServices } from "../../services.js";
/**
 * Borra permanentemente envíos concretos (lista explícita de `_id`). Es más estricta que
 * `kobo_bulk_delete`: no usa filtros, exige que TODOS estén en el estado de validación esperado
 * (por defecto "No aprobado"), guarda un respaldo completo (JSON + adjuntos) antes de borrar y
 * verifica después que ya no existen. Solo se expone con KOBO_ENABLE_DELETE_TOOLS=true.
 */
export declare function createKoboDeleteSubmissionsByIdsTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        submissionIds: z.ZodArray<z.ZodUnion<readonly [z.ZodString, z.ZodNumber]>>;
        requireValidationStatus: z.ZodDefault<z.ZodEnum<{
            approved: "approved";
            pending: "pending";
            not_approved: "not_approved";
        }>>;
        backupAttachments: z.ZodDefault<z.ZodBoolean>;
        labelField: z.ZodOptional<z.ZodString>;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        submissionIds: z.ZodArray<z.ZodUnion<readonly [z.ZodString, z.ZodNumber]>>;
        requireValidationStatus: z.ZodDefault<z.ZodEnum<{
            approved: "approved";
            pending: "pending";
            not_approved: "not_approved";
        }>>;
        backupAttachments: z.ZodDefault<z.ZodBoolean>;
        labelField: z.ZodOptional<z.ZodString>;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
