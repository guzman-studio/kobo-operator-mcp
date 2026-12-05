import { z } from "zod";
import { writeBackupFile } from "../../utils/backups.js";
import { resolveProjectUid, safeToolCall, toolDescription } from "../helpers.js";
export function createKoboCreateSubmissionTool(services) {
    const inputSchema = z.object({
        projectUid: z.string().optional(),
        record: z.record(z.string(), z.unknown()).optional(),
        data: z.record(z.string(), z.unknown()).optional(),
        /**
         * Crea el registro aunque falten campos obligatorios (p. ej. fichas levantadas en papel que no tienen
         * todas las secciones). Las claves deben ser la ruta completa del campo ("grupo/campo") y se envía el
         * XML por OpenRosa. Por defecto está desactivado y se exigen los campos obligatorios.
         */
        allowIncomplete: z.boolean().default(false),
    });
    return {
        name: "kobo_create_submission",
        description: toolDescription("Crea un nuevo registro en Kobo. Usa la API estándar y, si Kobo lo requiere, cambia automáticamente a OpenRosa para completar el envío.", "Create a new Kobo submission. Uses the standard API first and automatically falls back to OpenRosa when Kobo requires it."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const projectUid = await resolveProjectUid(services, context.sessionId, input.projectUid);
            const record = input.record ?? input.data ?? {};
            if (Object.keys(record).length === 0) {
                throw new Error("Debes enviar al menos un campo en 'record' o 'data'.");
            }
            if (input.allowIncomplete) {
                const result = await services.apis.submissions.createIncompleteViaXml(projectUid, record);
                const backupPath = await writeBackupFile(services.apis.submissions.getBackupDir(), `registro-creado-incompleto-${Date.now()}.xml`, result.xml);
                const id = result.submission?._id;
                return {
                    success: true,
                    data: (result.submission ?? { instanceId: result.instanceId }),
                    message: `Registro creado SIN validar campos obligatorios (allowIncomplete). ` +
                        `${id ? `_id ${id}, ` : "Aún no aparece su _id en la API, "}instanceID ${result.instanceId}. ` +
                        `XML enviado guardado en: ${backupPath}`,
                };
            }
            const created = await services.apis.submissions.createSubmission(projectUid, record);
            const hasSubmissionId = typeof created === "object" &&
                created !== null &&
                ("_id" in created || "id" in created);
            return {
                success: true,
                data: created,
                message: hasSubmissionId
                    ? services.core.responseFormatter.formatSubmission(created)
                    : "El registro fue enviado correctamente a Kobo.",
                ...(hasSubmissionId
                    ? {}
                    : {
                        warnings: [
                            "Kobo confirmó el envío, pero todavía no devolvió un ID visible del registro en la API.",
                        ],
                    }),
            };
        }),
    };
}
//# sourceMappingURL=kobo_create_submission.js.map