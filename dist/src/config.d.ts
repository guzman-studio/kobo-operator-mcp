import { z } from "zod";
declare const envSchema: z.ZodObject<{
    KOBO_API_URL: z.ZodString;
    KOBO_TOKEN: z.ZodString;
    KOBO_DEFAULT_PROJECT_UID: z.ZodDefault<z.ZodOptional<z.ZodString>>;
    KOBO_REQUEST_TIMEOUT_MS: z.ZodDefault<z.ZodNumber>;
    KOBO_MAX_RETRIES: z.ZodDefault<z.ZodNumber>;
    KOBO_CACHE_TTL_SECONDS: z.ZodDefault<z.ZodNumber>;
    KOBO_CONFIRMATION_TTL_MS: z.ZodDefault<z.ZodNumber>;
    KOBO_SESSION_TTL_MS: z.ZodDefault<z.ZodNumber>;
}, "strip", z.ZodTypeAny, {
    KOBO_API_URL: string;
    KOBO_TOKEN: string;
    KOBO_DEFAULT_PROJECT_UID: string;
    KOBO_REQUEST_TIMEOUT_MS: number;
    KOBO_MAX_RETRIES: number;
    KOBO_CACHE_TTL_SECONDS: number;
    KOBO_CONFIRMATION_TTL_MS: number;
    KOBO_SESSION_TTL_MS: number;
}, {
    KOBO_API_URL: string;
    KOBO_TOKEN: string;
    KOBO_DEFAULT_PROJECT_UID?: string | undefined;
    KOBO_REQUEST_TIMEOUT_MS?: number | undefined;
    KOBO_MAX_RETRIES?: number | undefined;
    KOBO_CACHE_TTL_SECONDS?: number | undefined;
    KOBO_CONFIRMATION_TTL_MS?: number | undefined;
    KOBO_SESSION_TTL_MS?: number | undefined;
}>;
export type KoboRuntimeConfig = z.infer<typeof envSchema>;
export declare function loadConfig(source?: NodeJS.ProcessEnv): KoboRuntimeConfig;
export {};
