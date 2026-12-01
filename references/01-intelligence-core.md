# 01 · Intelligence Core

Los 5 módulos de `src/core/` son lo que distingue a este sistema de un simple wrapper de API.
Implementarlos con cuidado determina si el operador es conversacional e inteligente o torpe y literal.

---

## intentRouter.ts

**Propósito:** Recibe el texto libre del usuario (cuando Claude no puede inferir directamente la tool)
y mapea la intención a `{ toolName, params }`. No es necesario para el protocolo MCP estándar
(Claude ya selecciona tools), pero sí es necesario como función auxiliar que otras tools llaman
cuando reciben parámetros incompletos o ambiguos.

**Responsabilidades:**
- Detectar el proyecto implícito: si el usuario dice "los registros de salud" sin especificar UID,
  buscar en la lista de proyectos del workspace el que tiene nombre más cercano a "salud"
- Detectar el rango de fecha implícito: "del mes pasado", "de esta semana", "de ayer"
  → convertir a rangos ISO 8601 `{ gte: "...", lte: "..." }`
- Detectar operaciones bulk: "todos los registros donde...", "los que tienen X en Y"
  → construir filtro para bulk_edit o bulk_delete

**Input:** `{ userText: string, availableProjects: KoboProject[], conversationContext: ConversationContext }`
**Output:** `{ toolName: string, params: Record<string, unknown>, confidence: number }`

**Regla de diseño:** Si `confidence < 0.7`, no actúa — retorna la ambigüedad para que el
`disambiguationEngine` la resuelva. Nunca adivina si no está seguro.

---

## disambiguationEngine.ts

**Propósito:** Cuando una búsqueda retorna múltiples candidatos plausibles o cuando el input del
usuario es demasiado vago para una coincidencia única, este módulo construye el array de `candidates`
que Claude presenta al usuario para que elija.

**Responsabilidades:**
- Tomar un array de submissions (o proyectos, o formularios) y un query textual
- Usar `fuse.js` para hacer fuzzy matching contra los campos más importantes del registro
- Asignar un `score` de 0 a 1 a cada candidato
- Seleccionar los top 5 candidatos con score ≥ 0.3
- Para cada candidato, construir un `preview` con los 3-4 campos más informativos
  (nombre, fecha, ubicación, estado — lo que tenga el formulario)

**Input:**
```typescript
interface DisambiguationRequest {
  query: string
  candidates: Array<Record<string, unknown>>   // submissions o assets crudos
  fuseKeys: string[]                           // campos a buscar (varía por formulario)
  threshold?: number                           // default 0.3
}
```

**Output:**
```typescript
interface DisambiguationResult {
  resolved: boolean              // true si hay un único match con score > 0.85
  uniqueMatch?: Record<string, unknown>
  candidates?: CandidateItem[]
  message: string                // "Encontré 3 posibles registros. ¿Cuál es el correcto?"
}
```

**Regla de diseño:** El threshold de resolución automática (0.85) es intencionalmente alto. Es mejor
preguntar una vez de más que actuar sobre el registro equivocado. Para operaciones destructivas,
elevar el threshold a 0.95.

**Campos de fuse.js por tipo de objeto:**
- Submissions: todos los campos de texto del formulario + `_submission_time` + `_submitted_by`
- Proyectos: `name`, `settings.description`, `uid`
- Usuarios (permisos): `username`, `email`

---

## confirmationGuard.ts

**Propósito:** Intercepta cualquier operación que modifique o elimine datos y exige confirmación
explícita antes de ejecutarla. Implementa un sistema de tokens con TTL para que la confirmación
sea válida solo dentro de un tiempo razonable.

**Responsabilidades:**
- Generar un `confirmationToken` único (UUID v4 + timestamp) cuando se detecta una op destructiva
- Almacenar el token en `contextManager` con TTL de 5 minutos
- Validar que el token entrante exista, no haya expirado, y corresponda a la operación correcta
- Construir un resumen legible en español de qué va a pasar

**Operaciones que SIEMPRE requieren confirmación:**
- `kobo_delete_submission` — siempre
- `kobo_bulk_delete` — siempre, incluir el conteo exacto de afectados
- `kobo_bulk_edit` — siempre que afecte > 5 registros
- `kobo_transfer_ownership` — siempre
- `kobo_archive_project` — siempre
- `kobo_revoke_permission` — siempre

**Operaciones que requieren confirmación condicional:**
- `kobo_edit_submission` — si el usuario modifica campos críticos (definidos en config)
- `kobo_bulk_edit` — si afecta ≤ 5 registros, puede omitirse con `skipConfirmation: true`

**Formato del token:**
```typescript
interface ConfirmationContext {
  token: string                    // UUID v4
  toolName: string                 // qué tool va a ejecutarse
  params: Record<string, unknown>  // los parámetros exactos que se van a ejecutar
  summary: string                  // resumen legible para el usuario
  affectedCount?: number
  expiresAt: number                // Date.now() + 5 * 60 * 1000
}
```

**Regla de diseño crítica:** El token debe incluir los parámetros exactos de la operación. Al
validar, verificar que los parámetros actuales coincidan con los del token. Si el usuario cambia
algo entre la solicitud y la confirmación, el token no es válido y hay que regenerarlo.

---

## guidedEditWizard.ts

**Propósito:** Cuando el usuario quiere editar un registro con muchos campos (> 10 campos con valor),
en lugar de pedirle todos los cambios de una vez, guía la edición en grupos temáticos y consolida
los cambios en un único PATCH al final.

**Responsabilidades:**
- Recibir una submission completa y agrupar sus campos en secciones lógicas
  (datos personales, ubicación, respuestas del formulario, metadatos)
- Presentar una sección a la vez con los valores actuales
- Acumular los cambios en `contextManager` bajo una `editSession`
- Al recibir confirmación final, construir el payload completo y llamar `kobo_edit_submission`

**Estados de la sesión:**
```
INIT → SECTION_1 → SECTION_2 → ... → REVIEW → CONFIRMED → PATCHED
```

**Input de inicio:** `{ submissionId: string, projectUid: string, submission: Record<string, unknown> }`

**Output en cada turno:** `KoboToolResult` con `nextStep` que describe qué preguntar en el siguiente
turno de conversación.

**Agrupación de campos:**
- Si el XLSForm tiene grupos (`begin_group`/`end_group`), respetar esa estructura
- Si no, agrupar por prefijos comunes (ej: `personal_nombre`, `personal_edad` → grupo "Personal")
- Máximo 8 campos por grupo presentado

**Regla de diseño:** El wizard NUNCA hace el PATCH hasta que el usuario confirme explícitamente
la edición completa. Presentar siempre un resumen de todos los cambios acumulados antes del paso final.

---

## contextManager.ts

**Propósito:** Mantiene estado entre turnos de conversación para los flujos multi-turn: confirmaciones
pendientes, sesiones de edición guiada, y contexto del proyecto activo.

**Estructura de estado:**
```typescript
interface ConversationContext {
  activeProjectUid?: string           // proyecto "activo" en la conversación
  pendingConfirmation?: ConfirmationContext
  activeEditSession?: EditSession
  lastSearchResults?: CandidateItem[] // para resolver "el segundo de los que encontraste"
  recentProjectUids: string[]         // últimos 5 proyectos mencionados
}
```

**Reglas:**
- El estado vive en memoria (Map<sessionId, ConversationContext>)
- TTL de sesión: 30 minutos de inactividad
- Las confirmaciones tienen TTL propio de 5 minutos (más corto por seguridad)
- `lastSearchResults` permite que el usuario diga "el tercero" y se resuelva al candidato correcto

---

## responseFormatter.ts

**Propósito:** Transforma respuestas crudas del API de Kobo en texto español legible, humanizado y
conciso que Claude puede presentar directamente al usuario.

**Responsabilidades por tipo de respuesta:**

**Lista de proyectos:** tabla markdown con nombre, estado (activo/archivado), # de submissions
y fecha de último envío.

**Submission individual:** presentar solo los campos con valor no-nulo, agrupados por sección del
formulario, con etiquetas en español si el XLSForm las tiene.

**Resultado de bulk:** "Se actualizaron 23 registros correctamente. 2 no pudieron actualizarse
por [razón]."

**Error de API:** traducir códigos HTTP a mensajes de usuario:
- 401 → "Tu token de acceso a Kobo no es válido o ha expirado. Revisa KOBO_TOKEN en tu configuración."
- 403 → "No tienes permisos para realizar esta operación en el proyecto indicado."
- 404 → "No se encontró el recurso solicitado. Verifica el UID del proyecto."
- 429 → "Kobo está recibiendo demasiadas solicitudes. Reintentando en [X] segundos."
- 5xx → "El servidor de KoboToolbox está experimentando problemas. Intenta de nuevo en unos minutos."

**Regla de diseño:** Nunca exponer IDs internos de Kobo (UIDs, `_id`) en los mensajes al usuario
a menos que el usuario los haya pedido explícitamente.
