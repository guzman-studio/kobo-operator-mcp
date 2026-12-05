import type { KoboToolResult } from "../types.js";
import { ContextManager } from "./contextManager.js";
export declare class ConfirmationGuard {
    private readonly contextManager;
    constructor(contextManager: ContextManager);
    requireConfirmation(sessionId: string, request: {
        toolName: string;
        params: Record<string, unknown>;
        summary: string;
        destructive: boolean;
        affectedCount?: number;
        message: string;
    }): KoboToolResult;
    assertConfirmed(sessionId: string, toolName: string, params: Record<string, unknown>, confirmationToken?: string): void;
}
