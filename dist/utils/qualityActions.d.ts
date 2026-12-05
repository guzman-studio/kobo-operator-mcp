import type { ServerServices } from "../services.js";
import type { KoboSubmission, ProjectSchema } from "../types.js";
import { type QualityAnalysis, type QualityPlan } from "./qualityEngine.js";
export type QualityAction = "fix" | "approve" | "hold" | "not_approve";
export declare const DEFAULT_ACTIONS: QualityAction[];
export interface StoredPlan {
    planId: string;
    projectUid: string;
    createdAt: string;
    plan: QualityPlan;
    displayFields: string[];
}
export declare function reportsDir(services: ServerServices): string;
export declare function savePlan(services: ServerServices, stored: StoredPlan): Promise<void>;
export declare function loadPlan(services: ServerServices, planId: string): Promise<StoredPlan>;
export declare function newPlanId(): string;
export declare function loadSchema(services: ServerServices, projectUid: string): Promise<ProjectSchema | undefined>;
export declare function fetchAll(services: ServerServices, projectUid: string): Promise<KoboSubmission[]>;
export interface LogRow extends Record<string, string | number> {
    _id: string;
    Operación: string;
    Resultado: string;
}
export interface ExecutionOutcome {
    analysisBefore: QualityAnalysis;
    analysisAfter: QualityAnalysis;
    recordsAfter: KoboSubmission[];
    log: LogRow[];
    stats: {
        fixed: number;
        fixFailed: number;
        verifyFailed: number;
        approved: number;
        held: number;
        notApproved: number;
        statusFailed: number;
        skippedProtected: number;
    };
    batchId?: string;
}
/** Agrupa parches idénticos para enviar un solo PATCH masivo por grupo. */
export declare function groupPatches(items: Array<{
    id: string;
    patch: Record<string, unknown>;
}>): Array<{
    patch: Record<string, unknown>;
    ids: string[];
}>;
/**
 * Ejecuta el plan en 3 fases: corregir → re-analizar sobre los datos reales → cambiar estados.
 * Nunca elimina: los duplicados quedan 'No aprobado'. El estado "Aprobado" solo se asigna a lo que sigue limpio
 * DESPUÉS de editar.
 */
export declare function executeQualityPlan(services: ServerServices, projectUid: string, plan: QualityPlan, options: {
    actions: QualityAction[];
    allowDowngrade: boolean;
    toolName: string;
    summary: string;
    /** Si se indica, solo se editan/etiquetan estos registros (p. ej. los tocados por un Excel). */
    onlyIds?: Set<string>;
}): Promise<ExecutionOutcome>;
export declare function writeReport(services: ServerServices, fileName: string, buffer: Buffer, outputPath?: string): Promise<string>;
