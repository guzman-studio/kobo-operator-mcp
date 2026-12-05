import type { KoboRuntimeConfig } from "../config.js";
import type { KoboApis } from "../api/index.js";
import { AuditStore } from "./auditStore.js";
import { ConfirmationGuard } from "./confirmationGuard.js";
import { ContextManager } from "./contextManager.js";
import { DisambiguationEngine } from "./disambiguationEngine.js";
import { GuidedEditWizard } from "./guidedEditWizard.js";
import { IntentRouter } from "./intentRouter.js";
import { ResponseFormatter } from "./responseFormatter.js";
export interface KoboCore {
    auditStore: AuditStore;
    contextManager: ContextManager;
    confirmationGuard: ConfirmationGuard;
    disambiguationEngine: DisambiguationEngine;
    guidedEditWizard: GuidedEditWizard;
    intentRouter: IntentRouter;
    responseFormatter: ResponseFormatter;
}
export declare function createCore(config: KoboRuntimeConfig, _apis: KoboApis): KoboCore;
