import type { KoboToolResult } from "../types.js";
import { ContextManager } from "./contextManager.js";
export declare class GuidedEditWizard {
    private readonly contextManager;
    constructor(contextManager: ContextManager);
    start(sessionId: string, projectUid: string, submissionId: string, submission: Record<string, unknown>): KoboToolResult;
    review(sessionId: string): KoboToolResult;
}
