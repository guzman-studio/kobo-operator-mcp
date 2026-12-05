import type { KoboSubmission, ProjectFieldSchema } from "../types.js";
import { FieldResolver } from "./qualityEngine.js";
export type CopyAction = "copiar" | "igual" | "origen_vacio" | "conflicto" | "invalido" | "grupo_repetido" | "sistema" | "medio_omitido" | "medio_sin_archivo" | "no_existe";
export interface Attachment {
    url: string;
    name: string;
    mimeType: string;
    xpath?: string;
}
export interface FieldInstruction {
    from: string;
    to?: string;
    overwrite?: boolean;
}
export interface FieldDecision {
    sourceId: string;
    targetId: string;
    sourceKey: string;
    targetKey: string;
    sourceValue: string;
    targetValue: string;
    action: CopyAction;
    media: boolean;
    attachment?: Attachment;
    reason?: string;
}
export interface CopyContext {
    resolver: FieldResolver;
    schemaByKey: Map<string, ProjectFieldSchema>;
    validate: (field: ProjectFieldSchema | undefined, raw: string) => {
        ok: true;
    } | {
        ok: false;
        reason: string;
    };
}
export interface CopyOptions {
    instructions?: FieldInstruction[];
    fields?: string[];
    exclude?: string[];
    fieldMap?: Record<string, string>;
    overwrite: boolean;
    includeMedia: boolean;
}
export declare function isSystemKey(key: string): boolean;
export declare function attachmentsOf(record: KoboSubmission): Attachment[];
export declare function completeness(record: KoboSubmission): number;
export declare function planCopy(source: KoboSubmission, target: KoboSubmission, context: CopyContext, options: CopyOptions): FieldDecision[];
/** Aplica en memoria lo que se va a copiar, para que un 2.º origen solo rellene lo que siga vacío. */
export declare function applyDecisions(target: KoboSubmission, decisions: FieldDecision[]): KoboSubmission;
