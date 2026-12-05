import { AuditStore } from "./auditStore.js";
import { ConfirmationGuard } from "./confirmationGuard.js";
import { ContextManager } from "./contextManager.js";
import { DisambiguationEngine } from "./disambiguationEngine.js";
import { GuidedEditWizard } from "./guidedEditWizard.js";
import { IntentRouter } from "./intentRouter.js";
import { ResponseFormatter } from "./responseFormatter.js";
export function createCore(config, _apis) {
    const contextManager = new ContextManager(config.KOBO_SESSION_TTL_MS, config.KOBO_CONFIRMATION_TTL_MS);
    const auditStore = new AuditStore(config.KOBO_LOCAL_STATE_DIR);
    return {
        auditStore,
        contextManager,
        confirmationGuard: new ConfirmationGuard(contextManager),
        disambiguationEngine: new DisambiguationEngine(),
        guidedEditWizard: new GuidedEditWizard(contextManager),
        intentRouter: new IntentRouter(),
        responseFormatter: new ResponseFormatter(),
    };
}
//# sourceMappingURL=index.js.map