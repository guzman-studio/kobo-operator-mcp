import { resolve } from "node:path";

import axios, {
  AxiosError,
  type AxiosInstance,
  type AxiosRequestConfig,
  type Method,
} from "axios";

import type { KoboRuntimeConfig } from "../config.js";
import type { KoboApiError } from "../types.js";
import { stableJsonStringify } from "../utils/stableJson.js";

interface CacheEntry {
  expiresAt: number;
  value: unknown;
  projectUid?: string;
}

interface KoboRequestOptions {
  params?: Record<string, unknown>;
  data?: unknown;
  headers?: Record<string, string>;
  responseType?: AxiosRequestConfig["responseType"];
  skipCache?: boolean;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function buildUserMessage(status: number, retryAfter?: number): string {
  switch (status) {
    case 400:
      return "La solicitud a Kobo no fue aceptada. Revisa los datos enviados.";
    case 401:
      return "Tu token de acceso a Kobo no es válido o ha expirado. Revisa KOBO_API_TOKEN o KOBO_TOKEN en tu configuración.";
    case 403:
      return "No tienes permisos para realizar esta operación en el proyecto indicado.";
    case 404:
      return "No se encontró el recurso solicitado. Verifica el UID del proyecto.";
    case 429:
      return retryAfter
        ? `Kobo está recibiendo demasiadas solicitudes. Reintentando en ${retryAfter} segundos.`
        : "Kobo está recibiendo demasiadas solicitudes. Intenta de nuevo en unos segundos.";
    default:
      return "El servidor de KoboToolbox está experimentando problemas. Intenta de nuevo en unos minutos.";
  }
}

/** Resumen técnico del fallo (estado HTTP, método, ruta y un trozo del cuerpo) para no ocultar la causa. */
function describeFailure(error: AxiosError, status: number): string {
  const method = (error.config?.method ?? "").toUpperCase();
  let path = String(error.config?.url ?? "");
  try {
    const parsed = new URL(path, error.config?.baseURL ?? "https://localhost");
    path = `${parsed.pathname}${parsed.search}`;
  } catch {
    // se deja la ruta tal cual
  }
  const data = error.response?.data;
  let body = "";
  if (typeof data === "string") {
    body = data.replace(/<[^>]+>/gu, " ");
  } else if (data && typeof data === "object") {
    try {
      body = JSON.stringify(data);
    } catch {
      body = "";
    }
  }
  body = body.replace(/\s+/gu, " ").trim().slice(0, 200);
  const head = status > 0 ? `HTTP ${status}` : `sin respuesta (${error.code ?? "red"})`;
  return `[${head} ${method} ${path}${body ? ` · ${body}` : ""}]`;
}

function toKoboApiError(error: unknown): KoboApiError {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status ?? 0;
    const retryAfterHeader = error.response?.headers?.["retry-after"];
    const retryAfter =
      typeof retryAfterHeader === "string" ? Number.parseInt(retryAfterHeader, 10) : undefined;

    return {
      status,
      code:
        status === 401
          ? "UNAUTHORIZED"
          : status === 403
            ? "FORBIDDEN"
            : status === 404
              ? "NOT_FOUND"
              : status === 429
                ? "RATE_LIMITED"
                : status >= 500
                  ? "SERVER_ERROR"
                  : status >= 400
                    ? "BAD_REQUEST"
                    : "NETWORK_ERROR",
      message: error.message,
      userMessage: `${buildUserMessage(status, retryAfter)} ${describeFailure(error, status)}`,
      retryAfter,
      details: error.response?.data,
    };
  }

  return {
    status: 0,
    code: "NETWORK_ERROR",
    message: error instanceof Error ? error.message : "Error desconocido",
    userMessage:
      "No fue posible comunicarse con KoboToolbox. Revisa tu conexión o vuelve a intentarlo.",
  };
}

export class KoboApiClient {
  private readonly axios: AxiosInstance;
  private readonly cache = new Map<string, CacheEntry>();
  private readonly cacheTtlMs: number;
  private readonly maxRetries: number;

  public constructor(private readonly config: KoboRuntimeConfig) {
    this.cacheTtlMs = config.KOBO_CACHE_TTL_SECONDS * 1_000;
    this.maxRetries = config.KOBO_MAX_RETRIES;
    this.axios = axios.create({
      baseURL: config.KOBO_API_URL,
      timeout: config.KOBO_REQUEST_TIMEOUT_MS,
      headers: {
        Accept: "application/json",
        Authorization: `Token ${config.KOBO_TOKEN}`,
        "Content-Type": "application/json",
      },
    });
  }

  public resolveUrl(pathOrUrl: string): string {
    if (/^https?:\/\//u.test(pathOrUrl)) {
      return pathOrUrl;
    }

    return new URL(pathOrUrl, `${this.config.KOBO_API_URL}/`).toString();
  }

  /** Ruta de escritura configurada (auto, patch u openrosa). */
  public getWriteRoute(): "auto" | "patch" | "openrosa" {
    return this.config.KOBO_WRITE_ROUTE ?? "auto";
  }

  /** Carpeta de respaldos configurada. */
  public getBackupDir(): string {
    return this.config.KOBO_BACKUP_DIR ?? resolve(process.cwd(), "respaldos-kobo");
  }

  public getToken(): string {
    return this.config.KOBO_TOKEN;
  }

  public getRequestTimeoutMs(): number {
    return this.config.KOBO_REQUEST_TIMEOUT_MS;
  }

  public async get<TResponse>(
    path: string,
    params?: Record<string, unknown>,
    options: Omit<KoboRequestOptions, "params"> = {},
  ): Promise<TResponse> {
    return this.request<TResponse>("GET", path, {
      ...options,
      params,
    });
  }

  public async post<TResponse>(
    path: string,
    data?: unknown,
    options: Omit<KoboRequestOptions, "data"> = {},
  ): Promise<TResponse> {
    return this.request<TResponse>("POST", path, {
      ...options,
      data,
    });
  }

  public async patch<TResponse>(
    path: string,
    data?: unknown,
    options: Omit<KoboRequestOptions, "data"> = {},
  ): Promise<TResponse> {
    return this.request<TResponse>("PATCH", path, {
      ...options,
      data,
    });
  }

  public async delete<TResponse>(
    path: string,
    options: KoboRequestOptions = {},
  ): Promise<TResponse> {
    return this.request<TResponse>("DELETE", path, options);
  }

  public async getBinary(pathOrUrl: string, headers?: Record<string, string>): Promise<Buffer> {
    const data = await this.request<ArrayBuffer>("GET", pathOrUrl, {
      responseType: "arraybuffer",
      skipCache: true,
      ...(headers ? { headers } : {}),
    });
    return Buffer.from(data);
  }

  public async patchMultipart<TResponse>(
    path: string,
    fields: Record<string, string | Blob>,
  ): Promise<TResponse> {
    const formData = new FormData();

    for (const [key, value] of Object.entries(fields)) {
      formData.set(key, value);
    }

    return this.request<TResponse>("PATCH", path, {
      data: formData,
      headers: {
        "Content-Type": "multipart/form-data",
      },
      skipCache: true,
    });
  }

  public async getAllPages<TItem>(
    path: string,
    params: Record<string, unknown> = {},
  ): Promise<TItem[]> {
    const collected: TItem[] = [];
    let nextPath: string | undefined = path;
    let nextParams: Record<string, unknown> | undefined = params;

    while (nextPath) {
      const page = await this.get<{
        results?: TItem[];
        next?: string | null;
        count?: number;
      }>(nextPath, nextParams);

      if (Array.isArray(page.results)) {
        collected.push(...page.results);
      }

      nextPath = page.next ? page.next : undefined;
      nextParams = undefined;
    }

    return collected;
  }

  public invalidateProjectCache(projectUid?: string): void {
    if (!projectUid) {
      this.cache.clear();
      return;
    }

    for (const [key, entry] of this.cache.entries()) {
      if (entry.projectUid === projectUid || key.includes(`/assets/${projectUid}/`)) {
        this.cache.delete(key);
      }
    }
  }

  private buildCacheKey(
    method: Method,
    path: string,
    options: KoboRequestOptions,
  ): string {
    return stableJsonStringify({
      method,
      path: this.resolveUrl(path),
      params: options.params ?? {},
      responseType: options.responseType ?? "json",
    });
  }

  private extractProjectUid(path: string): string | undefined {
    const match = path.match(/\/assets\/([^/]+)\//u);
    return match?.[1];
  }

  private async request<TResponse>(
    method: Method,
    path: string,
    options: KoboRequestOptions = {},
  ): Promise<TResponse> {
    const cacheKey = this.buildCacheKey(method, path, options);
    const isGet = method.toUpperCase() === "GET";

    if (isGet && !options.skipCache) {
      const cached = this.cache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        return cached.value as TResponse;
      }
    }

    const isFormData =
      typeof FormData !== "undefined" && options.data instanceof FormData;
    const headers: Record<string, string> = {
      Accept: "application/json",
      Authorization: `Token ${this.config.KOBO_TOKEN}`,
      ...(isFormData ? {} : { "Content-Type": "application/json" }),
      ...(options.headers ?? {}),
    };

    if (isFormData) {
      delete headers["Content-Type"];
    }

    let attempt = 0;
    let lastError: unknown;

    while (attempt <= this.maxRetries) {
      try {
        const response = await this.axios.request<TResponse>({
          url: path,
          method,
          params: options.params,
          data: options.data,
          headers,
          responseType: options.responseType,
        });

        if (isGet && !options.skipCache) {
          this.cache.set(cacheKey, {
            expiresAt: Date.now() + this.cacheTtlMs,
            value: response.data,
            projectUid: this.extractProjectUid(this.resolveUrl(path)),
          });
        } else if (!isGet) {
          this.invalidateProjectCache(this.extractProjectUid(this.resolveUrl(path)));
        }

        return response.data;
      } catch (error) {
        lastError = error;
        const axiosError = error as AxiosError;
        const status = axiosError.response?.status ?? 0;
        const shouldRetry = status === 429 || status >= 500;

        if (!shouldRetry || attempt >= this.maxRetries) {
          throw toKoboApiError(error);
        }

        const retryAfterHeader = axiosError.response?.headers?.["retry-after"];
        const retryAfterSeconds =
          typeof retryAfterHeader === "string"
            ? Number.parseInt(retryAfterHeader, 10)
            : undefined;
        const waitMs = retryAfterSeconds
          ? retryAfterSeconds * 1_000
          : 2 ** attempt * 1_000;
        await delay(waitMs);
      }

      attempt += 1;
    }

    throw toKoboApiError(lastError);
  }
}

export function isKoboApiError(error: unknown): error is KoboApiError {
  return typeof error === "object" && error !== null && "userMessage" in error && "code" in error;
}
