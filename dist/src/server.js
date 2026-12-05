import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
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
function toToolResponse(result) {
    return {
        content: [
            {
                type: "text",
                text: JSON.stringify(result, null, 2),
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
        version: "0.1.0",
    });
    const services = providedServices ?? createServices(config);
    const tools = await createToolRegistry(services);
    const registerTool = server.tool.bind(server);
    for (const tool of tools) {
        const paramsSchema = tool.inputSchema instanceof z.ZodObject ? tool.inputSchema.shape : tool.inputSchema;
        registerTool(tool.name, tool.description, paramsSchema, async (input, extra) => {
            const context = {
                sessionId: getSessionId(extra),
                rawContext: extra,
            };
            return toToolResponse(await tool.handler(input, context));
        });
    }
    return server;
}
//# sourceMappingURL=server.js.map