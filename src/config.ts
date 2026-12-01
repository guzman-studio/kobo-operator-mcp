import { resolve } from "node:path";

import { config as loadDotenv } from "dotenv";
import { z } from "zod";

/** `z.coerce.boolean()` convierte "false" en true; este parser respeta el texto. */
const envBoolean = z.preprocess(
  (value) => (typeof value === "string" ? ["1", "true", "yes", "si", "sí"].includes(value.trim().toLowerCase()) : value),
  z.boolean(),
);

loadDotenv();

const DEFAULT_KOBO_API_URL = "https://kf.kobotoolbox.org";

const envSchema = z.object({
  KOBO_API_URL: z.string().url().default(DEFAULT_KOBO_API_URL),
  KOBO_TOKEN: z.string().min(1),
  KOBO_API_TOKEN: z.string().min(1).optional(),
  KOBO_DEFAULT_PROJECT_UID: z.string().optional().default(""),
  KOBO_ENABLE_LEGACY_TOOLS: envBoolean.default(false),
  /** Las tools que borran registros están ocultas salvo que se active explícitamente. */
  KOBO_ENABLE_DELETE_TOOLS: envBoolean.default(false),
  /**
   * Ruta de escritura de contenido: "auto" intenta el PATCH de la API y, si Kobo responde con error de
   * servidor, reenvía la instancia por OpenRosa (como Enketo); "openrosa" la usa siempre; "patch" nunca.
   */
  KOBO_WRITE_ROUTE: z.enum(["auto", "patch", "openrosa"]).default("auto"),
  /** Carpeta donde se guardan los respaldos (XML de cada envío antes de editarlo o borrarlo). */
  KOBO_BACKUP_DIR: z.string().min(1).default(resolve(process.cwd(), "respaldos-kobo")),
  KOBO_REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().default(30_000),
  KOBO_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(3),
  KOBO_CACHE_TTL_SECONDS: z.coerce.number().int().min(0).default(60),
  /**
   * Confirmación "una sola vez": tras confirmar una herramienta de escritura, las siguientes llamadas
   * a esa misma herramienta en la misma sesión se confirman solas. Apagado por defecto.
   */
  KOBO_CONFIRM_ONCE: envBoolean.default(false),
  KOBO_CONFIRMATION_TTL_MS: z.coerce.number().int().positive().default(300_000),
  KOBO_SESSION_TTL_MS: z.coerce.number().int().positive().default(1_800_000),
  KOBO_LOCAL_STATE_DIR: z.string().min(1).default(resolve(process.cwd(), ".kobo-local-state")),
}).transform(({ KOBO_API_TOKEN: _ignoredAlias, ...config }) => config);

export type KoboRuntimeConfig = z.infer<typeof envSchema>;

export function loadConfig(source: NodeJS.ProcessEnv = process.env): KoboRuntimeConfig {
  return envSchema.parse({
    ...source,
    KOBO_API_URL: source.KOBO_API_URL || DEFAULT_KOBO_API_URL,
    KOBO_TOKEN: source.KOBO_TOKEN || source.KOBO_API_TOKEN,
    KOBO_LOCAL_STATE_DIR: source.KOBO_LOCAL_STATE_DIR || resolve(process.cwd(), ".kobo-local-state"),
  });
}
