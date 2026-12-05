import type { CandidateItem, ConfirmationContext, ConversationContext, EditSession, KoboSubmission } from "../types.js";
export declare class ContextManager {
    private readonly sessionTtlMs;
    private readonly confirmationTtlMs;
    private readonly contexts;
    constructor(sessionTtlMs: number, confirmationTtlMs: number);
    getContext(sessionId: string): ConversationContext;
    setActiveProject(sessionId: string, projectUid: string): void;
    setLastSearchResults(sessionId: string, candidates: CandidateItem[]): void;
    setPendingConfirmation(sessionId: string, confirmation: Omit<ConfirmationContext, "expiresAt">): ConfirmationContext;
    getPendingConfirmation(sessionId: string): ConfirmationContext | undefined;
    clearPendingConfirmation(sessionId: string): void;
    startEditSession(sessionId: string, projectUid: string, submissionId: string, submission: KoboSubmission): EditSession;
    getEditSession(sessionId: string): EditSession | undefined;
    updateEditSession(sessionId: string, updater: (session: EditSession) => EditSession): EditSession | undefined;
    clearEditSession(sessionId: string): void;
    private pruneExpired;
    private groupFields;
}
