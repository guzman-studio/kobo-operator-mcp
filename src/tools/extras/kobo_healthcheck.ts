import { z } from "zod";

import type { ServerServices } from "../../services.js";
import { safeToolCall, toolDescription } from "../helpers.js";

export function createKoboHealthcheckTool(services: ServerServices) {
  const inputSchema = z.object({});

  return {
    name: "kobo_healthcheck",
    description: toolDescription(
      "Verifica conectividad básica, autenticación y acceso al workspace Kobo configurado.",
      "Verify basic connectivity, authentication, and workspace access to the configured Kobo instance.",
    ),
    inputSchema,
    handler: async () =>
      safeToolCall(services, async () => {
        const projects = await services.apis.projects.listProjects({ limit: 1, status: "all" });
        return {
          success: true,
          data: {
            apiUrl: services.config.KOBO_API_URL,
            authenticated: true,
            sampleProjectCount: projects.length,
          },
          message: `Conexión Kobo operativa contra ${services.config.KOBO_API_URL}. Autenticación válida.`,
        };
      }),
  };
}
