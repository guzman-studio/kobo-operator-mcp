import { z } from "zod";
export const toolFileInputSchema = z.union([
    z.object({
        filePath: z.string().min(1).describe("Ruta local del archivo"),
    }),
    z.object({
        inlineBase64: z.string().min(1).describe("Contenido del archivo en base64"),
        fileName: z.string().min(1).describe("Nombre original del archivo"),
        mimeType: z.string().min(1).describe("Tipo MIME del archivo"),
    }),
]);
export function toolDescription(spanish, english) {
    return `${spanish}\n\nEN: ${english}`;
}
export async function safeToolCall(services, execute) {
    try {
        return await execute();
    }
    catch (error) {
        return {
            success: false,
            message: services.core.responseFormatter.formatError(error),
        };
    }
}
export async function resolveProjectUid(services, sessionId, providedProjectUid) {
    if (providedProjectUid) {
        services.core.contextManager.setActiveProject(sessionId, providedProjectUid);
        return providedProjectUid;
    }
    const context = services.core.contextManager.getContext(sessionId);
    if (context.activeProjectUid) {
        return context.activeProjectUid;
    }
    if (services.config.KOBO_DEFAULT_PROJECT_UID) {
        services.core.contextManager.setActiveProject(sessionId, services.config.KOBO_DEFAULT_PROJECT_UID);
        return services.config.KOBO_DEFAULT_PROJECT_UID;
    }
    throw new Error("Debes indicar el projectUid o seleccionar primero un proyecto activo en esta conversación.");
}
export function formatValidationReport(validation) {
    const lines = [
        validation.valid ? "Validación completada sin errores críticos." : "La validación encontró errores.",
    ];
    if (validation.errors.length > 0) {
        lines.push("", "Errores:");
        lines.push(...validation.errors.map((error) => `- Fila ${error.row}, campo ${error.field}: ${error.message}`));
    }
    if (validation.warnings.length > 0) {
        lines.push("", "Advertencias:");
        lines.push(...validation.warnings.map((warning) => `- Fila ${warning.row}, campo ${warning.field}: ${warning.message}`));
    }
    return lines.join("\n");
}
//# sourceMappingURL=helpers.js.map