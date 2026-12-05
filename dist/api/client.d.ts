import { type AxiosRequestConfig } from "axios";
import type { KoboRuntimeConfig } from "../config.js";
import type { KoboApiError } from "../types.js";
interface KoboRequestOptions {
    params?: Record<string, unknown>;
    data?: unknown;
    headers?: Record<string, string>;
    responseType?: AxiosRequestConfig["responseType"];
    skipCache?: boolean;
}
export declare class KoboApiClient {
    private readonly config;
    private readonly axios;
    private readonly cache;
    private readonly cacheTtlMs;
    private readonly maxRetries;
    constructor(config: KoboRuntimeConfig);
    resolveUrl(pathOrUrl: string): string;
    /** Ruta de escritura configurada (auto, patch u openrosa). */
    getWriteRoute(): "auto" | "patch" | "openrosa";
    /** Carpeta de respaldos configurada. */
    getBackupDir(): string;
    getToken(): string;
    getRequestTimeoutMs(): number;
    get<TResponse>(path: string, params?: Record<string, unknown>, options?: Omit<KoboRequestOptions, "params">): Promise<TResponse>;
    post<TResponse>(path: string, data?: unknown, options?: Omit<KoboRequestOptions, "data">): Promise<TResponse>;
    patch<TResponse>(path: string, data?: unknown, options?: Omit<KoboRequestOptions, "data">): Promise<TResponse>;
    delete<TResponse>(path: string, options?: KoboRequestOptions): Promise<TResponse>;
    getBinary(pathOrUrl: string, headers?: Record<string, string>): Promise<Buffer>;
    patchMultipart<TResponse>(path: string, fields: Record<string, string | Blob>): Promise<TResponse>;
    getAllPages<TItem>(path: string, params?: Record<string, unknown>): Promise<TItem[]>;
    invalidateProjectCache(projectUid?: string): void;
    private buildCacheKey;
    private extractProjectUid;
    private request;
}
export declare function isKoboApiError(error: unknown): error is KoboApiError;
export {};
