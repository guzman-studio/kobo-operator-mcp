import { randomUUID } from "node:crypto";
import { stableJsonStringify } from "../utils/stableJson.js";
export class ConfirmationGuard {
    contextManager;
    constructor(contextManager) {
        this.contextManager = contextManager;
    }
    requireConfirmation(sessionId, request) {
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
    assertConfirmed(sessionId, toolName, params, confirmationToken) {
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
//# sourceMappingURL=confirmationGuard.js.map