import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { resolve } from "node:path";
import { z } from "zod";
import { isMaskingEnabled, maskValue } from "./utils/maskPii.js";
import { limitToolOutput } from "./utils/outputLimit.js";
import { createServices } from "./services.js";
function getSessionId(extra) {
    const record = (extra ?? {});
    const directSessionId = record.sessionId;
    if (typeof directSessionId === "string" && directSessionId) {
        return directSessionId;
    }
    const session = record.session;
    if (session && typeof session.id === "string") {
        return session.id;
    }
    return "stdio-default";
}
function toToolResponse(result, toolName, backupDir) {
    return {
        content: [
            {
                type: "text",
                text: limitToolOutput(toolName, isMaskingEnabled() ? maskValue(result) : result, backupDir),
            },
        ],
    };
}
async function createToolRegistry(_services) {
    const module = await import("./tools/index.js");
    return module.createToolRegistry(_services);
}
export async function createServer(config, providedServices) {
    const server = new McpServer({
        name: "kobo-operator-mcp",
        version: "1.0.0",
    });
    const services = providedServices ?? createServices(config);
    const tools = await createToolRegistry(services);
    const registerTool = server.tool.bind(server);
    /** Herramientas ya confirmadas por sesión (solo se usa con KOBO_CONFIRM_ONCE). */
    const approvedTools = new Set();
    for (const tool of tools) {
        let baseSchema = tool.inputSchema;
        // Zod v4: preprocess/transform son ZodPipe. preprocess guarda el esquema interno en `out`;
        // transform lo guarda en `in`.
        while (baseSchema instanceof z.ZodPipe) {
            baseSchema = baseSchema._def.in instanceof z.ZodTransform
                ? baseSchema._def.out
                : baseSchema._def.in;
        }
        const paramsSchema = baseSchema instanceof z.ZodObject ? baseSchema.shape : baseSchema;
        registerTool(tool.name, tool.description, paramsSchema, async (input, extra) => {
            const context = {
                sessionId: getSessionId(extra),
                rawContext: extra,
            };
            let result = await tool.handler(input, context);
            if (services.config.KOBO_CONFIRM_ONCE) {
                const approvalKey = `${context.sessionId}|${tool.name}`;
                const pendingToken = result.requiresConfirmation?.token;
                if (pendingToken && approvedTools.has(approvalKey)) {
                    // Esta herramienta ya se confirmó en la sesión: se confirma sola con el token recién emitido.
                    result = await tool.handler({ ...input, confirmationToken: pendingToken }, context);
                }
                else if (input?.confirmationToken && result.success && !result.requiresConfirmation) {
                    approvedTools.add(approvalKey);
                }
            }
            return toToolResponse(result, tool.name, services.config.KOBO_BACKUP_DIR ?? resolve(process.cwd(), "respaldos-kobo"));
        });
    }
    return server;
}
//# sourceMappingURL=server.js.map