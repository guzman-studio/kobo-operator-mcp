import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { KoboRuntimeConfig } from "./config.js";
import { type ServerServices } from "./services.js";
export declare function createServer(config: KoboRuntimeConfig, providedServices?: ServerServices): Promise<McpServer>;
