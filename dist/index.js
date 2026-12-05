#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { loadConfig } from "./config.js";
import { createServer } from "./server.js";
async function main() {
    const config = loadConfig();
    const server = await createServer(config);
    const transport = new StdioServerTransport();
    await server.connect(transport);
}
main().catch((error) => {
    console.error("[kobo-operator-mcp] Error fatal al iniciar el servidor:", error);
    process.exitCode = 1;
});
//# sourceMappingURL=index.js.map