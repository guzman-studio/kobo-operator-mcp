import { randomUUID } from "node:crypto";

import type {
  CandidateItem,
  ConfirmationContext,
  ConversationContext,
  EditSession,
  KoboSubmission,
} from "../types.js";

function createEmptyContext(): ConversationContext {
  return {
    recentProjectUids: [],
    lastTouchedAt: Date.now(),
  };
}

export class ContextManager {
  private readonly contexts = new Map<string, ConversationContext>();

  public constructor(
    private readonly sessionTtlMs: number,
    private readonly confirmationTtlMs: number,
  ) {}

  public getContext(sessionId: string): ConversationContext {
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

  public setActiveProject(sessionId: string, projectUid: string): void {
    const context = this.getContext(sessionId);
    context.activeProjectUid = projectUid;
    context.recentProjectUids = [projectUid, ...context.recentProjectUids.filter((item) => item !== projectUid)].slice(
      0,
      5,
    );
  }

  public setLastSearchResults(sessionId: string, candidates: CandidateItem[]): void {
    const context = this.getContext(sessionId);
    context.lastSearchResults = candidates;
  }

  public setPendingConfirmation(
    sessionId: string,
    confirmation: Omit<ConfirmationContext, "expiresAt">,
  ): ConfirmationContext {
    const context = this.getContext(sessionId);
    const value: ConfirmationContext = {
      ...confirmation,
      expiresAt: Date.now() + this.confirmationTtlMs,
    };
    context.pendingConfirmation = value;
    return value;
  }

  public getPendingConfirmation(sessionId: string): ConfirmationContext | undefined {
    const context = this.getContext(sessionId);
    return context.pendingConfirmation;
  }

  public clearPendingConfirmation(sessionId: string): void {
    const context = this.getContext(sessionId);
    context.pendingConfirmation = undefined;
  }

  public startEditSession(
    sessionId: string,
    projectUid: string,
    submissionId: string,
    submission: KoboSubmission,
  ): EditSession {
    const context = this.getContext(sessionId);
    const populatedFields = Object.entries(submission)
      .filter(([fieldName, value]) => !fieldName.startsWith("_") && value !== null && value !== "")
      .map(([fieldName]) => fieldName);
    const sections = this.groupFields(populatedFields);

    const session: EditSession = {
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

  public getEditSession(sessionId: string): EditSession | undefined {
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

  public updateEditSession(
    sessionId: string,
    updater: (session: EditSession) => EditSession,
  ): EditSession | undefined {
    const current = this.getEditSession(sessionId);
    if (!current) {
      return undefined;
    }

    const next = updater(current);
    next.updatedAt = Date.now();
    this.getContext(sessionId).activeEditSession = next;
    return next;
  }

  public clearEditSession(sessionId: string): void {
    this.getContext(sessionId).activeEditSession = undefined;
  }

  private pruneExpired(): void {
    const now = Date.now();
    for (const [sessionId, context] of this.contexts.entries()) {
      if (now - context.lastTouchedAt > this.sessionTtlMs) {
        this.contexts.delete(sessionId);
        continue;
      }

    }
  }

  private groupFields(fields: string[]): Array<{ key: string; label: string; fields: string[] }> {
    const buckets = new Map<string, string[]>();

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
