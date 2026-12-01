import { randomUUID } from "node:crypto";

import type { KoboToolResult } from "../types.js";
import { stableJsonStringify } from "../utils/stableJson.js";
import { ContextManager } from "./contextManager.js";

export class ConfirmationGuard {
  public constructor(private readonly contextManager: ContextManager) {}

  public requireConfirmation(
    sessionId: string,
    request: {
      toolName: string;
      params: Record<string, unknown>;
      summary: string;
      destructive: boolean;
      affectedCount?: number;
      message: string;
    },
  ): KoboToolResult {
    const token = randomUUID();
    this.contextManager.setPendingConfirmation(sessionId, {
      token,
      toolName: request.toolName,
      params: request.params,
      summary: request.summary,
      destructive: request.destructive,
      affectedCount: request.affectedCount,
    });

    return {
      success: false,
      message: request.message,
      requiresConfirmation: {
        action: request.summary,
        destructive: request.destructive,
        affectedCount: request.affectedCount,
        token,
      },
    };
  }

  public assertConfirmed(
    sessionId: string,
    toolName: string,
    params: Record<string, unknown>,
    confirmationToken?: string,
  ): void {
    const pending = this.contextManager.getPendingConfirmation(sessionId);
    if (!confirmationToken || !pending) {
      throw new Error("Token de confirmación inválido o expirado.");
    }

    if (pending.token !== confirmationToken) {
      this.contextManager.clearPendingConfirmation(sessionId);
      throw new Error("Token de confirmación inválido o expirado.");
    }

    if (pending.expiresAt <= Date.now()) {
      this.contextManager.clearPendingConfirmation(sessionId);
      throw new Error("El tiempo para confirmar expiró. Solicita la operación nuevamente.");
    }

    if (pending.toolName !== toolName) {
      this.contextManager.clearPendingConfirmation(sessionId);
      throw new Error("La confirmación pendiente corresponde a otra operación.");
    }

    if (stableJsonStringify(pending.params) !== stableJsonStringify(params)) {
      this.contextManager.clearPendingConfirmation(sessionId);
      throw new Error("Los parámetros cambiaron. Confirma nuevamente la operación.");
    }

    this.contextManager.clearPendingConfirmation(sessionId);
  }
}
