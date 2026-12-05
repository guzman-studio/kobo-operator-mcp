import { z } from "zod";
import { isKoboApiError } from "../../api/client.js";
import { safeToolCall, toolDescription } from "../helpers.js";
export function createKoboGetAccountLogsTool(services) {
    const inputSchema = z.object({
        limit: z.number().int().positive().max(200).default(20),
    });
    return {
        name: "kobo_get_account_logs",
        description: toolDescription("Obtiene el historial de accesos a la cuenta Kobo para monitoreo de seguridad.", "Fetch account access logs from Kobo for security monitoring."),
        inputSchema,
        handler: async (input) => safeToolCall(services, async () => {
            let logs;
            try {
                logs = await services.apis.logs.getAccountLogs(input.limit);
            }
            catch (error) {
                if (isKoboApiError(error) && error.code === "FORBIDDEN") {
                    return {
                        success: true,
                        data: [],
                        warnings: [
                            "El token actual no tiene permiso para consultar el historial de accesos de la cuenta.",
                        ],
                        message: "El historial de accesos de la cuenta no está disponible con este token. Kobo respondió con un permiso insuficiente (403).",
                    };
                }
                throw error;
            }
            return {
                success: true,
                data: logs,
                message: services.core.responseFormatter.formatLogs(logs),
            };
        }),
    };
}
//# sourceMappingURL=kobo_get_account_logs.js.map