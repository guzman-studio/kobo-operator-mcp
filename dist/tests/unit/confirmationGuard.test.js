import { ConfirmationGuard } from "../../src/core/confirmationGuard.js";
import { ContextManager } from "../../src/core/contextManager.js";
describe("ConfirmationGuard", () => {
    it("genera y valida un token de confirmación", () => {
        const contextManager = new ContextManager(60_000, 60_000);
        const guard = new ConfirmationGuard(contextManager);
        const result = guard.requireConfirmation("session-1", {
            toolName: "kobo_delete_submission",
            params: { submissionId: "1" },
            summary: "Eliminar registro 1",
            destructive: true,
            message: "¿Confirmas?",
        });
        expect(result.requiresConfirmation?.token).toBeTruthy();
        expect(() => guard.assertConfirmed("session-1", "kobo_delete_submission", { submissionId: "1" }, result.requiresConfirmation?.token)).not.toThrow();
    });
    it("falla cuando el token expiró", () => {
        const contextManager = new ContextManager(60_000, 60_000);
        const guard = new ConfirmationGuard(contextManager);
        const result = guard.requireConfirmation("session-1", {
            toolName: "kobo_delete_submission",
            params: { submissionId: "1" },
            summary: "Eliminar registro 1",
            destructive: true,
            message: "¿Confirmas?",
        });
        const context = contextManager.getContext("session-1");
        if (!context.pendingConfirmation) {
            throw new Error("No se generó confirmación.");
        }
        context.pendingConfirmation.expiresAt = Date.now() - 1;
        expect(() => guard.assertConfirmed("session-1", "kobo_delete_submission", { submissionId: "1" }, result.requiresConfirmation?.token)).toThrow(/expiró/u);
    });
});
//# sourceMappingURL=confirmationGuard.test.js.map