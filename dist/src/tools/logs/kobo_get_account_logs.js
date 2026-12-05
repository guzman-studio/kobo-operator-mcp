import { z } from "zod";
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
            const logs = await services.apis.logs.getAccountLogs(input.limit);
            return {
                success: true,
                data: logs,
                message: services.core.responseFormatter.formatLogs(logs),
            };
        }),
    };
}
//# sourceMappingURL=kobo_get_account_logs.js.map