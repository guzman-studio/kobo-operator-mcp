import { z } from "zod";
export type CanonicalValidationStatus = "approved" | "pending" | "not_approved";
/** Acepta las etiquetas de la interfaz de Kobo (en español o inglés) y los uid nativos. */
export declare function normalizeValidationLabel(value: unknown): unknown;
export declare const validationStatusInput: z.ZodPreprocess<z.ZodEnum<{
    approved: "approved";
    pending: "pending";
    not_approved: "not_approved";
}>, unknown>;
