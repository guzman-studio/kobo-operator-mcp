import { z } from "zod";
import type { ServerServices } from "../../services.js";
/**
 * Aplica una lista de cambios a muchos envíos, venga de donde venga (lista directa, archivo JSON o el
 * resultado de otra herramienta). Cada cambio: `submissionId`, `changes` (campo → valor, con rutas de
 * repetición por posición o clave), `expect` (condiciones previas), `attachFiles`, `addRepeatRows` y `removeRepeatRows`.
 * Una sola confirmación para toda la lista; por cada envío respalda el XML, reenvía por OpenRosa, restaura
 * la validación y verifica releyendo. Es reanudable (lo que ya tiene los valores se omite).
 */
export declare function createKoboApplyChangesTool(services: ServerServices): {
    name: string;
    description: string;
    inputSchema: z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        changes: z.ZodOptional<z.ZodArray<z.ZodObject<{
            submissionId: z.ZodUnion<readonly [z.ZodString, z.ZodNumber]>;
            changes: z.ZodDefault<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
            expect: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
            removeRepeatRows: z.ZodOptional<z.ZodObject<{
                path: z.ZodString;
                indices: z.ZodArray<z.ZodNumber>;
                expectContainsEach: z.ZodOptional<z.ZodArray<z.ZodString>>;
            }, z.core.$strip>>;
            addRepeatRows: z.ZodOptional<z.ZodObject<{
                path: z.ZodString;
                rows: z.ZodArray<z.ZodRecord<z.ZodString, z.ZodString>>;
                uniqueBy: z.ZodOptional<z.ZodArray<z.ZodString>>;
            }, z.core.$strip>>;
            attachFiles: z.ZodDefault<z.ZodArray<z.ZodObject<{
                field: z.ZodString;
                fromSubmissionId: z.ZodUnion<readonly [z.ZodString, z.ZodNumber]>;
                fromField: z.ZodString;
            }, z.core.$strip>>>;
        }, z.core.$strip>>>;
        file: z.ZodOptional<z.ZodString>;
        only: z.ZodOptional<z.ZodArray<z.ZodUnion<readonly [z.ZodString, z.ZodNumber]>>>;
        stopOnError: z.ZodDefault<z.ZodBoolean>;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>;
    handler: (input: z.infer<z.ZodObject<{
        projectUid: z.ZodOptional<z.ZodString>;
        changes: z.ZodOptional<z.ZodArray<z.ZodObject<{
            submissionId: z.ZodUnion<readonly [z.ZodString, z.ZodNumber]>;
            changes: z.ZodDefault<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
            expect: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
            removeRepeatRows: z.ZodOptional<z.ZodObject<{
                path: z.ZodString;
                indices: z.ZodArray<z.ZodNumber>;
                expectContainsEach: z.ZodOptional<z.ZodArray<z.ZodString>>;
            }, z.core.$strip>>;
            addRepeatRows: z.ZodOptional<z.ZodObject<{
                path: z.ZodString;
                rows: z.ZodArray<z.ZodRecord<z.ZodString, z.ZodString>>;
                uniqueBy: z.ZodOptional<z.ZodArray<z.ZodString>>;
            }, z.core.$strip>>;
            attachFiles: z.ZodDefault<z.ZodArray<z.ZodObject<{
                field: z.ZodString;
                fromSubmissionId: z.ZodUnion<readonly [z.ZodString, z.ZodNumber]>;
                fromField: z.ZodString;
            }, z.core.$strip>>>;
        }, z.core.$strip>>>;
        file: z.ZodOptional<z.ZodString>;
        only: z.ZodOptional<z.ZodArray<z.ZodUnion<readonly [z.ZodString, z.ZodNumber]>>>;
        stopOnError: z.ZodDefault<z.ZodBoolean>;
        confirmationToken: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>, context: any) => Promise<import("../../types.js").KoboToolResult>;
};
