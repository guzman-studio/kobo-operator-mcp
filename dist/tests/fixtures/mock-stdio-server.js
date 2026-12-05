import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createServer } from "../../src/server.js";
import { createMockServices } from "./mockServices.js";
const services = createMockServices();
const server = await createServer(services.config, services);
const transport = new StdioServerTransport();
await server.connect(transport);
//# sourceMappingURL=mock-stdio-server.js.map