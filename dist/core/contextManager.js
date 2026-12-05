import { randomUUID } from "node:crypto";
function createEmptyContext() {
    return {
        recentProjectUids: [],
        lastTouchedAt: Date.now(),
    };
}
export class ContextManager {
    sessionTtlMs;
    confirmationTtlMs;
    contexts = new Map();
    constructor(sessionTtlMs, confirmationTtlMs) {
        this.sessionTtlMs = sessionTtlMs;
        this.confirmationTtlMs = confirmationTtlMs;
    }
    getContext(sessionId) {
        this.pruneExpired();
        const existing = this.contexts.get(sessionId);
        if (existing) {
            existing.lastTouchedAt = Date.now();
            return existing;
        }
        const created = createEmptyContext();
        this.contexts.set(sessionId, created);
        return created;
    }
    setActiveProject(sessionId, projectUid) {
        const context = this.getContext(sessionId);
        context.activeProjectUid = projectUid;
        context.recentProjectUids = [projectUid, ...context.recentProjectUids.filter((item) => item !== projectUid)].slice(0, 5);
    }
    setLastSearchResults(sessionId, candidates) {
        const context = this.getContext(sessionId);
        context.lastSearchResults = candidates;
    }
    setPendingConfirmation(sessionId, confirmation) {
        const context = this.getContext(sessionId);
        const value = {
            ...confirmation,
            expiresAt: Date.now() + this.confirmationTtlMs,
        };
        context.pendingConfirmation = value;
        return value;
    }
    getPendingConfirmation(sessionId) {
        const context = this.getContext(sessionId);
        return context.pendingConfirmation;
    }
    clearPendingConfirmation(sessionId) {
        const context = this.getContext(sessionId);
        context.pendingConfirmation = undefined;
    }
    startEditSession(sessionId, projectUid, submissionId, submission) {
        const context = this.getContext(sessionId);
        const populatedFields = Object.entries(submission)
            .filter(([fieldName, value]) => !fieldName.startsWith("_") && value !== null && value !== "")
            .map(([fieldName]) => fieldName);
        const sections = this.groupFields(populatedFields);
        const session = {
            id: randomUUID(),
            projectUid,
            submissionId,
            state: "INIT",
            sections,
            currentSectionIndex: 0,
            originalSubmission: submission,
            pendingChanges: {},
            updatedAt: Date.now(),
        };
        context.activeEditSession = session;
        return session;
    }
    getEditSession(sessionId) {
        const context = this.getContext(sessionId);
        const session = context.activeEditSession;
        if (!session) {
            return undefined;
        }
        if (Date.now() - session.updatedAt > this.sessionTtlMs) {
            context.activeEditSession = undefined;
            return undefined;
        }
        session.updatedAt = Date.now();
        return session;
    }
    updateEditSession(sessionId, updater) {
        const current = this.getEditSession(sessionId);
        if (!current) {
            return undefined;
        }
        const next = updater(current);
        next.updatedAt = Date.now();
        this.getContext(sessionId).activeEditSession = next;
        return next;
    }
    clearEditSession(sessionId) {
        this.getContext(sessionId).activeEditSession = undefined;
    }
    pruneExpired() {
        const now = Date.now();
        for (const [sessionId, context] of this.contexts.entries()) {
            if (now - context.lastTouchedAt > this.sessionTtlMs) {
                this.contexts.delete(sessionId);
                continue;
            }
        }
    }
    groupFields(fields) {
        const buckets = new Map();
        for (const field of fields) {
            const prefix = field.includes("_") ? field.split("_")[0] ?? "general" : "general";
            const current = buckets.get(prefix) ?? [];
            current.push(field);
            buckets.set(prefix, current);
        }
        return [...buckets.entries()].map(([key, bucket]) => ({
            key,
            label: key === "general" ? "General" : key.replace(/_/g, " "),
            fields: bucket.slice(0, 8),
        }));
    }
}
//# sourceMappingURL=contextManager.js.map