# 03 · Kobo API Client

## client.ts — el corazón de las comunicaciones

Este módulo implementa la clase `KoboApiClient` que todos los módulos `api/*.api.ts` usan.
Nunca hacer llamadas HTTP directas fuera de este cliente.

### Instanciación

```
KoboApiClient(config: {
  baseUrl: string       // KOBO_API_URL
  token: string         // KOBO_TOKEN
  timeout: number       // KOBO_REQUEST_TIMEOUT_MS, default 30000
  maxRetries: number    // KOBO_MAX_RETRIES, default 3
  cacheTtl: number      // KOBO_CACHE_TTL_SECONDS, default 60
})
```

### Headers obligatorios en cada request
```
Authorization: Token {KOBO_TOKEN}
Content-Type: application/json
Accept: application/json
```

### Estrategia de retry
- Reintentar solo en errores `5xx` y `429` (rate limit)
- Backoff exponencial: 1s, 2s, 4s entre reintentos
- En `429`: respetar el header `Retry-After` si está presente
- No reintentar en `4xx` (errores del cliente — el payload está mal)

### Cache de respuestas GET
- Cache en memoria (Map) con TTL de `KOBO_CACHE_TTL_SECONDS`
- Clave: `${method}:${url}:${JSON.stringify(params)}`
- Invalidar cache de un proyecto cuando se hace cualquier `POST/PATCH/DELETE` en ese UID
- No cachear requests con `Authorization` distintos al token configurado

### Manejo de errores
Toda respuesta de error debe ser transformada a `KoboApiError` con:
```typescript
interface KoboApiError {
  status: number
  code: string       // "UNAUTHORIZED" | "FORBIDDEN" | "NOT_FOUND" | "RATE_LIMITED" | "SERVER_ERROR"
  message: string    // mensaje técnico para logs
  userMessage: string // mensaje en español para el usuario (ver responseFormatter)
  retryAfter?: number // segundos a esperar si es 429
}
```

---

## Endpoints del REST API de KoboToolbox

Base URL: `https://kf.kobotoolbox.org` (o el KOBO_API_URL configurado)

### Proyectos (assets)

| Operación | Método | Endpoint |
|-----------|--------|----------|
| Listar proyectos | GET | `/api/v2/assets/?asset_type=survey` |
| Crear proyecto | POST | `/api/v2/assets/` |
| Obtener proyecto | GET | `/api/v2/assets/{uid}/` |
| Actualizar metadatos | PATCH | `/api/v2/assets/{uid}/` |
| Clonar proyecto | POST | `/api/v2/assets/{uid}/clone/` |
| Transferir propiedad | POST | `/api/v2/assets/{uid}/transfer/` |
| Obtener XLSForm | GET | `/api/v2/assets/{uid}/xls/` |
| Subir XLSForm | PATCH | `/api/v2/assets/{uid}/` con form-data |

**Nota sobre paginación:** La API retorna `next` y `previous` para listas. Iterar automáticamente
cuando `count > limit` y el usuario no especificó `offset`.

**Estado de un proyecto:**
- `status: "deployed"` → activo, acepta envíos
- `status: "archived"` → archivado, no acepta envíos
- `has_deployment: false` → nunca desplegado (borrador)

### Despliegue

| Operación | Método | Endpoint | Body |
|-----------|--------|----------|------|
| Desplegar | POST | `/api/v2/assets/{uid}/deployment/` | `{ active: true }` |
| Redesplegar | PATCH | `/api/v2/assets/{uid}/deployment/` | `{ active: true }` |
| Obtener estado | GET | `/api/v2/assets/{uid}/deployment/` | — |

### Submissions

| Operación | Método | Endpoint |
|-----------|--------|----------|
| Listar | GET | `/api/v2/assets/{uid}/data/` |
| Obtener uno | GET | `/api/v2/assets/{uid}/data/{id}/` |
| Editar | PATCH | `/api/v2/assets/{uid}/data/{id}/` |
| Eliminar uno | DELETE | `/api/v2/assets/{uid}/data/{id}/` |
| Bulk delete | DELETE | `/api/v2/assets/{uid}/data/` con `payload` |
| Validar estado | PATCH | `/api/v2/assets/{uid}/data/{id}/validation_status/` |

**Query params de búsqueda:**
- `?query={"campo":{"$regex":"valor","$options":"i"}}` — búsqueda regex case-insensitive
- `?query={"_submission_time":{"$gte":"2024-01-01"}}` — rango de fechas
- `?query={"campo":"valor exacto"}` — match exacto
- `?limit=20&start=0` — paginación
- `?fields=["campo1","campo2"]` — proyección de campos
- `?validation_status=approved` — filtro por estado de validación

**Formato del payload de bulk delete:**
```json
{ "payload": { "submission_ids": [1, 2, 3] } }
```
O para todos con filtro:
```json
{ "payload": { "query": { "campo": "valor" } } }
```

**Formato del payload de edición:**
```json
{ "campo_formulario": "nuevo valor" }
```
Los nombres de campo son los `name` del XLSForm (no las etiquetas).

### Permisos

| Operación | Método | Endpoint |
|-----------|--------|----------|
| Listar permisos | GET | `/api/v2/assets/{uid}/permission-assignments/` |
| Crear permiso | POST | `/api/v2/assets/{uid}/permission-assignments/` |
| Eliminar permiso | DELETE | `/api/v2/assets/{uid}/permission-assignments/{id}/` |
| Copiar equipo | PATCH | `/api/v2/assets/{uid}/permission-assignments/bulk/` |

**Formato de creación de permiso:**
```json
{
  "user": "https://kf.kobotoolbox.org/api/v2/users/{username}/",
  "permission": "https://kf.kobotoolbox.org/api/v2/permissions/view_submissions/",
  "partial_permissions": [
    {
      "permission": "https://kf.kobotoolbox.org/api/v2/permissions/view_submissions/",
      "filters": [{"_submitted_by": {"$in": ["user1","user2"]}}]
    }
  ]
}
```

### Exportaciones

| Operación | Método | Endpoint |
|-----------|--------|----------|
| Crear export job | POST | `/api/v2/assets/{uid}/export-settings/` |
| Ver estado del job | GET | `/api/v2/assets/{uid}/export-settings/{export_id}/` |
| Listar exports | GET | `/api/v2/assets/{uid}/export-settings/` |
| Export síncrono | GET | `/api/v2/assets/{uid}/export-settings/{export_id}/data.{format}` |

**Payload de creación de export:**
```json
{
  "name": "export-name",
  "export_type": "xls",
  "lang": "_default",
  "group_sep": "/",
  "hierarchy_in_labels": true,
  "multiple_select": "both",
  "include_media_url": false,
  "query": {}
}
```

**Polling de estado:** El export pasa por `processing` → `complete` | `error`. Verificar cada 2s.

### Logs

| Operación | Método | Endpoint |
|-----------|--------|----------|
| Historial de proyecto | GET | `/api/v2/assets/{uid}/history/` |
| Logs de cuenta | GET | `/api/v2/access-logs/` |

---

## projects.api.ts

Expone funciones tipadas que encapsulan los endpoints de proyectos:
- `listProjects(params)` → `KoboProject[]`
- `getProject(uid)` → `KoboProject`
- `createProject(data)` → `KoboProject`
- `patchProject(uid, data)` → `KoboProject`
- `cloneProject(uid, newName)` → `KoboProject`
- `transferOwnership(uid, newOwner)` → `void`

**Tipo KoboProject:**
```typescript
interface KoboProject {
  uid: string
  name: string
  asset_type: "survey"
  status: string
  has_deployment: boolean
  deployment__submission_count: number
  date_created: string
  date_modified: string
  settings: { description?: string; sector?: string; country?: string }
}
```

---

## submissions.api.ts

- `listSubmissions(uid, params)` → `{ count, results: KoboSubmission[] }`
- `getSubmission(uid, id)` → `KoboSubmission`
- `editSubmission(uid, id, changes)` → `KoboSubmission`
- `deleteSubmission(uid, id)` → `void`
- `bulkEdit(uid, filter, changes)` → `{ updated: number; failed: number }`
- `bulkDelete(uid, filter)` → `{ deleted: number }`
- `setValidationStatus(uid, id, status)` → `KoboSubmission`

**Tipo KoboSubmission:**
```typescript
interface KoboSubmission {
  _id: number
  _uuid: string
  _submission_time: string
  _submitted_by: string
  _validation_status: { uid: string; label: string }
  [fieldName: string]: unknown   // campos dinámicos del formulario
}
```
