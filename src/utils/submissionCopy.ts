import type { KoboSubmission, ProjectFieldSchema } from "../types.js";
import { normalizeText } from "./fieldNormalizer.js";
import { FieldResolver, text } from "./qualityEngine.js";

/**
 * Planificación determinista de la copia de datos entre dos envíos del mismo formulario.
 * No escribe nada: produce, campo por campo, qué se copiaría y por qué se omite lo demás.
 */

const MEDIA_TYPES = new Set(["image", "audio", "video", "file", "signature", "draw", "annotate"]);
const SYSTEM_TYPES = new Set([
  "start", "end", "today", "deviceid", "username", "phonenumber", "audit", "note",
  "begin_group", "end_group", "begin_repeat", "end_repeat",
]);

export type CopyAction =
  | "copiar"
  | "igual"
  | "origen_vacio"
  | "conflicto"
  | "invalido"
  | "grupo_repetido"
  | "sistema"
  | "medio_omitido"
  | "medio_sin_archivo"
  | "no_existe";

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
  validate: (field: ProjectFieldSchema | undefined, raw: string) => { ok: true } | { ok: false; reason: string };
}

export interface CopyOptions {
  instructions?: FieldInstruction[];
  fields?: string[];
  exclude?: string[];
  fieldMap?: Record<string, string>;
  overwrite: boolean;
  includeMedia: boolean;
}

export function isSystemKey(key: string): boolean {
  return key.startsWith("_") || key.startsWith("meta/") || key === "meta" || key.startsWith("formhub/") || key.includes("__version__");
}

export function attachmentsOf(record: KoboSubmission): Attachment[] {
  const raw = (record as unknown as { _attachments?: unknown })._attachments;
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
    .filter((item) => !item.is_deleted && typeof (item.download_url ?? item.download_large_url) === "string")
    .map((item) => {
      const url = String(item.download_url ?? item.download_large_url);
      const filename = String(item.media_file_basename ?? String(item.filename ?? url).split("/").pop() ?? "archivo");
      return {
        url,
        name: filename,
        mimeType: String(item.mimetype ?? "application/octet-stream"),
        xpath: typeof item.question_xpath === "string" ? item.question_xpath : undefined,
      };
    });
}

export function completeness(record: KoboSubmission): number {
  return Object.entries(record).filter(([key, value]) => !isSystemKey(key) && text(value) !== "").length;
}

function typeOf(field: ProjectFieldSchema | undefined): string {
  return (field?.type ?? "").split(" ")[0] ?? "";
}

function findAttachment(
  attachments: Attachment[],
  key: string,
  value: string,
): Attachment | undefined {
  const tail = key.split("/").pop();
  return (
    attachments.find((item) => item.name === value) ??
    attachments.find((item) => item.xpath === key || item.xpath?.split("/").pop() === tail)
  );
}

export function planCopy(
  source: KoboSubmission,
  target: KoboSubmission,
  context: CopyContext,
  options: CopyOptions,
): FieldDecision[] {
  const sourceId = String(source._id);
  const targetId = String(target._id);
  const excluded = new Set((options.exclude ?? []).map((name) => normalizeText(name)));
  const sourceAttachments = attachmentsOf(source);

  let candidates: FieldInstruction[];
  if (options.instructions && options.instructions.length > 0) {
    candidates = options.instructions;
  } else if (options.fields && options.fields.length > 0) {
    candidates = options.fields.map((from) => ({ from }));
  } else {
    candidates = Object.keys(source).map((from) => ({ from }));
  }
  const explicit = Boolean(options.instructions?.length || options.fields?.length);

  const decisions: FieldDecision[] = [];
  const seen = new Set<string>();
  for (const candidate of candidates) {
    const sourceKey = context.resolver.resolve(candidate.from) ?? candidate.from;
    const mapped = candidate.to ?? options.fieldMap?.[candidate.from] ?? options.fieldMap?.[sourceKey] ?? candidate.from;
    const targetKey = context.resolver.resolve(mapped) ?? mapped;
    const dedupe = `${sourceKey}→${targetKey}`;
    if (seen.has(dedupe)) {
      continue;
    }
    seen.add(dedupe);
    if (excluded.has(normalizeText(sourceKey)) || excluded.has(normalizeText(sourceKey.split("/").pop() ?? ""))) {
      continue;
    }

    const field = context.schemaByKey.get(targetKey);
    const type = typeOf(field);
    const rawSource = source[sourceKey];
    const base = {
      sourceId,
      targetId,
      sourceKey,
      targetKey,
      sourceValue: text(rawSource),
      targetValue: text(target[targetKey]),
    };
    const make = (action: CopyAction, extra: Partial<FieldDecision> = {}): FieldDecision => ({
      ...base,
      action,
      media: false,
      ...extra,
    });

    if (isSystemKey(sourceKey) || isSystemKey(targetKey) || SYSTEM_TYPES.has(type) || (type === "calculate" && !explicit)) {
      decisions.push(make("sistema"));
      continue;
    }
    if (Array.isArray(rawSource) || (rawSource && typeof rawSource === "object")) {
      decisions.push(make("grupo_repetido", { reason: "Grupo repetido: no se copia automáticamente para no alterar su jerarquía." }));
      continue;
    }
    if (context.schemaByKey.size > 0 && !field) {
      decisions.push(make("no_existe", { reason: `'${targetKey}' no es una pregunta del formulario.` }));
      continue;
    }
    if (base.sourceValue === "") {
      decisions.push(make("origen_vacio"));
      continue;
    }

    const attachment = findAttachment(sourceAttachments, sourceKey, base.sourceValue);
    const media = MEDIA_TYPES.has(type) || (!field && Boolean(attachment) && attachment!.name === base.sourceValue);
    if (media && !options.includeMedia) {
      decisions.push(make("medio_omitido", { media: true }));
      continue;
    }
    if (media && !attachment) {
      decisions.push(make("medio_sin_archivo", { media: true, reason: "El envío origen no tiene el archivo adjunto disponible." }));
      continue;
    }
    if (base.targetValue === base.sourceValue) {
      decisions.push(make("igual", { media }));
      continue;
    }
    const overwrite = candidate.overwrite ?? options.overwrite;
    if (base.targetValue !== "" && !overwrite) {
      decisions.push(make("conflicto", { media, reason: "El destino ya tiene un valor distinto (no se sobrescribe sin indicarlo)." }));
      continue;
    }
    if (!media) {
      const check = context.validate(field, base.sourceValue);
      if (!check.ok) {
        decisions.push(make("invalido", { reason: check.reason }));
        continue;
      }
    }
    decisions.push(make("copiar", { media, attachment: media ? attachment : undefined }));
  }
  return decisions;
}

/** Aplica en memoria lo que se va a copiar, para que un 2.º origen solo rellene lo que siga vacío. */
export function applyDecisions(target: KoboSubmission, decisions: FieldDecision[]): KoboSubmission {
  const next = { ...target } as Record<string, unknown>;
  for (const decision of decisions) {
    if (decision.action === "copiar") {
      next[decision.targetKey] = decision.sourceValue;
    }
  }
  return next as unknown as KoboSubmission;
}
