import { z } from "zod";

import { normalizeText } from "./fieldNormalizer.js";

export type CanonicalValidationStatus = "approved" | "pending" | "not_approved";

const LABELS: Record<string, CanonicalValidationStatus | "all"> = {
  approved: "approved",
  aprobado: "approved",
  aprobar: "approved",
  validation_status_approved: "approved",
  pending: "pending",
  pendiente: "pending",
  "en espera": "pending",
  espera: "pending",
  "on hold": "pending",
  on_hold: "pending",
  validation_status_on_hold: "pending",
  not_approved: "not_approved",
  "not approved": "not_approved",
  "no aprobado": "not_approved",
  "no aprobar": "not_approved",
  rejected: "not_approved",
  rechazado: "not_approved",
  validation_status_not_approved: "not_approved",
  all: "all",
  todos: "all",
};

/** Acepta las etiquetas de la interfaz de Kobo (en español o inglés) y los uid nativos. */
export function normalizeValidationLabel(value: unknown): unknown {
  if (typeof value !== "string") {
    return value;
  }
  return LABELS[value.trim().toLowerCase()] ?? LABELS[normalizeText(value)] ?? value;
}

export const validationStatusInput = z.preprocess(
  normalizeValidationLabel,
  z.enum(["approved", "pending", "not_approved"]),
);
