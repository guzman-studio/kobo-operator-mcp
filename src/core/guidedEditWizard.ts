import type { KoboToolResult } from "../types.js";
import { humanizeFieldName } from "../utils/fieldNormalizer.js";
import { ContextManager } from "./contextManager.js";

export class GuidedEditWizard {
  public constructor(private readonly contextManager: ContextManager) {}

  public start(
    sessionId: string,
    projectUid: string,
    submissionId: string,
    submission: Record<string, unknown>,
  ): KoboToolResult {
    const session = this.contextManager.startEditSession(
      sessionId,
      projectUid,
      submissionId,
      submission as never,
    );
    const section = session.sections[0];

    return {
      success: true,
      data: {
        editSessionId: session.id,
        section,
      },
      message: section
        ? `Inicié una edición guiada del registro ${submissionId}. Primera sección: ${section.label}.`
        : `Inicié una edición guiada del registro ${submissionId}.`,
      nextStep: section
        ? `Indica los cambios para estos campos: ${section.fields
            .map((field) => humanizeFieldName(field))
            .join(", ")}`
        : "Indica qué campos deseas modificar.",
    };
  }

  public review(sessionId: string): KoboToolResult {
    const session = this.contextManager.getEditSession(sessionId);
    if (!session) {
      return {
        success: false,
        message: "No hay una sesión de edición guiada activa.",
      };
    }

    const changes = Object.entries(session.pendingChanges).map(
      ([field, value]) => `- ${humanizeFieldName(field)}: ${String(value)}`,
    );

    return {
      success: true,
      data: session,
      message: changes.length
        ? `Resumen de cambios acumulados:\n${changes.join("\n")}`
        : "La sesión de edición guiada aún no tiene cambios acumulados.",
      nextStep: "Confirma cuando quieras aplicar los cambios completos.",
    };
  }
}
