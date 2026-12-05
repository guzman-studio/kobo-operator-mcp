import { config as loadDotenv } from "dotenv";
import { z } from "zod";
loadDotenv();
const envSchema = z.object({
    KOBO_API_URL: z.string().url(),
    KOBO_TOKEN: z.string().min(1),
    KOBO_DEFAULT_PROJECT_UID: z.string().optional().default(""),
    KOBO_REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().default(30_000),
    KOBO_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(3),
    KOBO_CACHE_TTL_SECONDS: z.coerce.number().int().min(0).default(60),
    KOBO_CONFIRMATION_TTL_MS: z.coerce.number().int().positive().default(300_000),
    KOBO_SESSION_TTL_MS: z.coerce.number().int().positive().default(1_800_000),
});
export function loadConfig(source = process.env) {
    return envSchema.parse(source);
}
//# sourceMappingURL=config.js.map