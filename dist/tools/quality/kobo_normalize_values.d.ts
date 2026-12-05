import { z } from "zod";
import type { ServerServices } from "../../services.js";
/**
 * Propone cómo unificar los valores de un campo de texto libre (nombres, comunidades, etc.): agrupa
 * variantes por mayúsculas, espacios, tildes, errores de tecla y nombres incompletos, elige la forma más
 * usada y devuelve la lista de cambios para `kobo_apply_changes`. No escribe nada: el mapa se revisa antes.
 */
export declare function createKoboNormalizeValuesTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        field: z.ZodString;
        caseMode: z.ZodDefault<z.ZodEnum<{
            title: "title";
            keep: "keep";
            upper: "upper";
            lower: "lower";
        }>>;
        threshold: z.ZodDefault<z.ZodNumber>;
        allowSubset: z.ZodDefault<z.ZodBoolean>;
        overrides: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
        validationStatus: z.ZodDefault<z.ZodEnum<{
            approved: "approved";
            rejected: "rejected";
            pending: "pending";
            not_approved: "not_approved";
            all: "all";
        }>>;
        filters: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
        inlineLimit: z.ZodDefault<z.ZodNumber>;
    }, z.core.$strip>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        field: z.ZodString;
        caseMode: z.ZodDefault<z.ZodEnum<{
            title: "title";
            keep: "keep";
            upper: "upper";
            lower: "lower";
        }>>;
        threshold: z.ZodDefault<z.ZodNumber>;
        allowSubset: z.ZodDefault<z.ZodBoolean>;
        overrides: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
        validationStatus: z.ZodDefault<z.ZodEnum<{
            approved: "approved";
            rejected: "rejected";
            pending: "pending";
            not_approved: "not_approved";
            all: "all";
        }>>;
        filters: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
        inlineLimit: z.ZodDefault<z.ZodNumber>;
    }, z.core.$strip>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
