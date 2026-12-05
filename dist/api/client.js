import { resolve } from "node:path";
import axios from "axios";
import { stableJsonStringify } from "../utils/stableJson.js";
function delay(ms) {
    return new Promise((resolve) => {
        setTimeout(resolve, ms);
    });
}
function buildUserMessage(status, retryAfter) {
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
function describeFailure(error, status) {
    const method = (error.config?.method ?? "").toUpperCase();
    let path = String(error.config?.url ?? "");
    try {
        const parsed = new URL(path, error.config?.baseURL ?? "https://localhost");
        path = `${parsed.pathname}${parsed.search}`;
    }
    catch {
        // se deja la ruta tal cual
    }
    const data = error.response?.data;
    let body = "";
    if (typeof data === "string") {
        body = data.replace(/<[^>]+>/gu, " ");
    }
    else if (data && typeof data === "object") {
        try {
            body = JSON.stringify(data);
        }
        catch {
            body = "";
        }
    }
    body = body.replace(/\s+/gu, " ").trim().slice(0, 200);
    const head = status > 0 ? `HTTP ${status}` : `sin respuesta (${error.code ?? "red"})`;
    return `[${head} ${method} ${path}${body ? ` · ${body}` : ""}]`;
}
function toKoboApiError(error) {
    if (axios.isAxiosError(error)) {
        const status = error.response?.status ?? 0;
        const retryAfterHeader = error.response?.headers?.["retry-after"];
        const retryAfter = typeof retryAfterHeader === "string" ? Number.parseInt(retryAfterHeader, 10) : undefined;
        return {
            status,
            code: status === 401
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
        userMessage: "No fue posible comunicarse con KoboToolbox. Revisa tu conexión o vuelve a intentarlo.",
    };
}
export class KoboApiClient {
    config;
    axios;
    cache = new Map();
    cacheTtlMs;
    maxRetries;
    constructor(config) {
        this.config = config;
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
    resolveUrl(pathOrUrl) {
        if (/^https?:\/\//u.test(pathOrUrl)) {
            return pathOrUrl;
        }
        return new URL(pathOrUrl, `${this.config.KOBO_API_URL}/`).toString();
    }
    /** Ruta de escritura configurada (auto, patch u openrosa). */
    getWriteRoute() {
        return this.config.KOBO_WRITE_ROUTE ?? "auto";
    }
    /** Carpeta de respaldos configurada. */
    getBackupDir() {
        return this.config.KOBO_BACKUP_DIR ?? resolve(process.cwd(), "respaldos-kobo");
    }
    getToken() {
        return this.config.KOBO_TOKEN;
    }
    getRequestTimeoutMs() {
        return this.config.KOBO_REQUEST_TIMEOUT_MS;
    }
    async get(path, params, options = {}) {
        return this.request("GET", path, {
            ...options,
            params,
        });
    }
    async post(path, data, options = {}) {
        return this.request("POST", path, {
            ...options,
            data,
        });
    }
    async patch(path, data, options = {}) {
        return this.request("PATCH", path, {
            ...options,
            data,
        });
    }
    async delete(path, options = {}) {
        return this.request("DELETE", path, options);
    }
    async getBinary(pathOrUrl, headers) {
        const data = await this.request("GET", pathOrUrl, {
            responseType: "arraybuffer",
            skipCache: true,
            ...(headers ? { headers } : {}),
        });
        return Buffer.from(data);
    }
    async patchMultipart(path, fields) {
        const formData = new FormData();
        for (const [key, value] of Object.entries(fields)) {
            formData.set(key, value);
        }
        return this.request("PATCH", path, {
            data: formData,
            headers: {
                "Content-Type": "multipart/form-data",
            },
            skipCache: true,
        });
    }
    async getAllPages(path, params = {}) {
        const collected = [];
        let nextPath = path;
        let nextParams = params;
        while (nextPath) {
            const page = await this.get(nextPath, nextParams);
            if (Array.isArray(page.results)) {
                collected.push(...page.results);
            }
            nextPath = page.next ? page.next : undefined;
            nextParams = undefined;
        }
        return collected;
    }
    invalidateProjectCache(projectUid) {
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
    buildCacheKey(method, path, options) {
        return stableJsonStringify({
            method,
            path: this.resolveUrl(path),
            params: options.params ?? {},
            responseType: options.responseType ?? "json",
        });
    }
    extractProjectUid(path) {
        const match = path.match(/\/assets\/([^/]+)\//u);
        return match?.[1];
    }
    async request(method, path, options = {}) {
        const cacheKey = this.buildCacheKey(method, path, options);
        const isGet = method.toUpperCase() === "GET";
        if (isGet && !options.skipCache) {
            const cached = this.cache.get(cacheKey);
            if (cached && cached.expiresAt > Date.now()) {
                return cached.value;
            }
        }
        const isFormData = typeof FormData !== "undefined" && options.data instanceof FormData;
        const headers = {
            Accept: "application/json",
            Authorization: `Token ${this.config.KOBO_TOKEN}`,
            ...(isFormData ? {} : { "Content-Type": "application/json" }),
            ...(options.headers ?? {}),
        };
        if (isFormData) {
            delete headers["Content-Type"];
        }
        let attempt = 0;
        let lastError;
        while (attempt <= this.maxRetries) {
            try {
                const response = await this.axios.request({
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
                }
                else if (!isGet) {
                    this.invalidateProjectCache(this.extractProjectUid(this.resolveUrl(path)));
                }
                return response.data;
            }
            catch (error) {
                lastError = error;
                const axiosError = error;
                const status = axiosError.response?.status ?? 0;
                const shouldRetry = status === 429 || status >= 500;
                if (!shouldRetry || attempt >= this.maxRetries) {
                    throw toKoboApiError(error);
                }
                const retryAfterHeader = axiosError.response?.headers?.["retry-after"];
                const retryAfterSeconds = typeof retryAfterHeader === "string"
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
export function isKoboApiError(error) {
    return typeof error === "object" && error !== null && "userMessage" in error && "code" in error;
}
//# sourceMappingURL=client.js.map