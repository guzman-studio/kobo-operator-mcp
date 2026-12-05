import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { ServerResult } from "@modelcontextprotocol/sdk/types.js";
import { resolve } from "node:path";

import { z } from "zod";

import type { KoboRuntimeConfig } from "./config.js";
import type { KoboToolModule, KoboToolResult, ToolRuntimeContext } from "./types.js";
import { isMaskingEnabled, maskValue } from "./utils/maskPii.js";
import { limitToolOutput } from "./utils/outputLimit.js";
import { createServices, type ServerServices } from "./services.js";

function getSessionId(extra: unknown): string {
  const record = (extra ?? {}) as Record<string, unknown>;
  const directSessionId = record.sessionId;
  if (typeof directSessionId === "string" && directSessionId) {
    return directSessionId;
  }

  const session = record.session as Record<string, unknown> | undefined;
  if (session && typeof session.id === "string") {
    return session.id;
  }

  return "stdio-default";
}

function toToolResponse(result: KoboToolResult, toolName: string, backupDir: string): ServerResult {
  return {
    content: [
      {
        type: "text",
        text: limitToolOutput(toolName, isMaskingEnabled() ? (maskValue(result) as KoboToolResult) : result, backupDir),
      },
    ],
  };
}

async function createToolRegistry(
  _services: ServerServices,
): Promise<KoboToolModule[]> {
  const module = await import("./tools/index.js");
  return module.createToolRegistry(_services);
}

export async function createServer(
  config: KoboRuntimeConfig,
  providedServices?: ServerServices,
): Promise<McpServer> {
  const server = new McpServer({
    name: "kobo-operator-mcp",
    version: "1.0.0",
  });

  const services: ServerServices = providedServices ?? createServices(config);
  const tools = await createToolRegistry(services);
  const registerTool = (server as any).tool.bind(server) as (
    name: string,
    description: string,
    paramsSchema: unknown,
    handler: (input: any, extra: any) => Promise<ServerResult>,
  ) => void;

  /** Herramientas ya confirmadas por sesión (solo se usa con KOBO_CONFIRM_ONCE). */
  const approvedTools = new Set<string>();

  for (const tool of tools) {
    let baseSchema: any = tool.inputSchema;
    // Zod v4: preprocess/transform son ZodPipe. preprocess guarda el esquema interno en `out`;
    // transform lo guarda en `in`.
    while (baseSchema instanceof z.ZodPipe) {
      baseSchema = baseSchema._def.in instanceof z.ZodTransform
        ? baseSchema._def.out
        : baseSchema._def.in;
    }
    const paramsSchema = baseSchema instanceof z.ZodObject ? baseSchema.shape : baseSchema;
    registerTool(
      tool.name,
      tool.description,
      paramsSchema,
      async (input: any, extra: any) => {
        const context: ToolRuntimeContext = {
          sessionId: getSessionId(extra),
          rawContext: extra,
        };

        let result = await tool.handler(input as never, context);

        if (services.config.KOBO_CONFIRM_ONCE) {
          const approvalKey = `${context.sessionId}|${tool.name}`;
          const pendingToken = result.requiresConfirmation?.token;
          if (pendingToken && approvedTools.has(approvalKey)) {
            // Esta herramienta ya se confirmó en la sesión: se confirma sola con el token recién emitido.
            result = await tool.handler({ ...input, confirmationToken: pendingToken } as never, context);
          } else if (input?.confirmationToken && result.success && !result.requiresConfirmation) {
            approvedTools.add(approvalKey);
          }
        }

        return toToolResponse(
          result,
          tool.name,
          services.config.KOBO_BACKUP_DIR ?? resolve(process.cwd(), "respaldos-kobo"),
        );
      },
    );
  }

  return server;
}
