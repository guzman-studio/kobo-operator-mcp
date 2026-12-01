# 02 · Tool Registry — especificación de las 24 tools

Cada tool en este archivo sigue el formato:
- **Descripción MCP:** lo que Claude verá al elegir cuándo usar la tool
- **Input schema:** los parámetros que acepta (todos los campos en español como descripción)
- **Comportamiento:** qué hace exactamente, en qué orden, y cuándo delega a otros módulos
- **Output:** qué retorna en cada escenario

---

## DOMINIO: Projects (5 tools)

### kobo_list_projects
**Descripción MCP:** Lista todos los proyectos del workspace Kobo del usuario, con estado, conteo de envíos y fechas. Usar cuando el usuario quiere ver qué proyectos existen, buscar un proyecto por nombre, o seleccionar uno para trabajar con él.

**Input schema:**
```typescript
{ status?: "active" | "archived" | "all"  // default "active"
  search?: string                          // filtro por nombre (fuzzy)
  limit?: number }                         // default 50
```

**Comportamiento:**
1. Llamar `GET /api/v2/assets/?asset_type=survey`
2. Si `search` está presente, filtrar con `fuse.js` sobre campo `name`
3. Formatear con `responseFormatter` como tabla markdown
4. Guardar los UIDs retornados en `contextManager.recentProjectUids`

**Output:** Lista formateada + mensaje con instrucción de cómo seleccionar uno para trabajar.

---

### kobo_create_project
**Descripción MCP:** Crea un nuevo proyecto vacío en KoboToolbox. Usar cuando el usuario quiere iniciar un nuevo proyecto de recolección de datos. Si el usuario también describe el formulario, encadenar con kobo_create_form_nl después.

**Input schema:**
```typescript
{ name: string           // nombre del proyecto
  description?: string
  sector?: string        // ej: "health", "education"
  country?: string       // código ISO 3166-1 alpha-2
  tags?: string[] }
```

**Comportamiento:**
1. Llamar `POST /api/v2/assets/` con `asset_type: "survey"` y los metadatos
2. Guardar el UID retornado en `contextManager.activeProjectUid`
3. Si el usuario mencionó un formulario en el mismo mensaje, retornar `nextStep` sugiriendo llamar `kobo_create_form_nl`

---

### kobo_archive_project
**Descripción MCP:** Archiva o desarchiva un proyecto. Los proyectos archivados no aceptan nuevos envíos pero conservan sus datos. SIEMPRE pide confirmación antes de ejecutar.

**Input schema:**
```typescript
{ projectUid: string
  action: "archive" | "unarchive"
  confirmationToken?: string }
```

**Comportamiento:**
1. Si no hay `confirmationToken`: construir resumen "¿Confirmas archivar el proyecto '[nombre]'? Ya no aceptará nuevos envíos.", retornar con `requiresConfirmation`
2. Si hay token válido: `PATCH /api/v2/assets/{uid}/` con `{ settings: { status: "archived" | "deployed" } }`

---

### kobo_clone_project
**Descripción MCP:** Clona un proyecto existente (formulario + configuración, sin datos). Útil para crear variantes de un formulario ya probado.

**Input schema:**
```typescript
{ sourceProjectUid: string
  newName: string
  cloneData?: boolean }   // default false — solo clonar estructura
```

**Comportamiento:**
1. `POST /api/v2/assets/{uid}/clone/` con `{ name: newName }`
2. Retornar el UID del nuevo proyecto y guardarlo en `contextManager.activeProjectUid`

---

### kobo_transfer_ownership
**Descripción MCP:** Transfiere la propiedad de un proyecto a otro usuario de Kobo. Operación irreversible — siempre pide confirmación explícita.

**Input schema:**
```typescript
{ projectUid: string
  newOwnerUsername: string
  confirmationToken?: string }
```

**Comportamiento:** Mismo patrón de confirmación que `kobo_archive_project`. Usar
`POST /api/v2/assets/{uid}/transfer/`.

---

## DOMINIO: Forms / XLSForm (5 tools)

### kobo_create_form_nl
**Descripción MCP:** Crea un formulario completo en KoboToolbox a partir de una descripción en lenguaje natural. El usuario describe qué datos quiere recolectar y el sistema genera el XLSForm con preguntas, tipos, saltos y validaciones. Activar cuando el usuario dice "crea un formulario para...", "necesito un formulario que...", "diseña una encuesta sobre...".

**Input schema:**
```typescript
{ description: string      // descripción del formulario en lenguaje natural
  projectUid?: string      // si no se da, crear proyecto nuevo
  deployAfterCreate?: boolean  // default true
  language?: string }      // idioma del formulario, default "Spanish"
```

**Comportamiento:**
1. Llamar `nlFormBuilder.buildFromDescription(description, language)`
   → retorna `XLSFormJSON` con survey, choices y settings sheets
2. Llamar `xlsformValidator.validate(xlsFormJSON)` → si hay errores, retornarlos al usuario
3. Llamar `xlsformSerializer.toXlsx(xlsFormJSON)` → Buffer del archivo .xlsx
4. `POST /api/v2/assets/{uid}/` con el buffer como multipart/form-data
5. Si `deployAfterCreate`: llamar `kobo_deploy_form` con el UID resultante
6. Retornar resumen del formulario creado: # preguntas, tipos usados, lógica aplicada

Ver `references/04-form-builder.md` para el detalle de cómo construye el XLSForm.

---

### kobo_create_form_file
**Descripción MCP:** Crea un formulario en KoboToolbox a partir de un archivo Excel (.xlsx/.xls) o Word (.docx) subido por el usuario. El sistema extrae la estructura, la convierte a XLSForm válido y la despliega. Activar cuando el usuario sube un archivo y quiere convertirlo en formulario Kobo.

**Input schema:**
```typescript
{ filePath: string           // ruta al archivo en el filesystem del agente
  fileType: "xlsx" | "xls" | "docx"
  projectUid?: string
  deployAfterCreate?: boolean }
```

**Comportamiento:**
1. Si `fileType` es `xlsx/xls`: llamar `excelParser.parse(filePath)`
2. Si `fileType` es `docx`: llamar `wordParser.parse(filePath)`
   → ambos retornan `ParsedFormStructure` (ver `04-form-builder.md`)
3. Llamar `nlFormBuilder.buildFromStructure(parsedStructure)` → `XLSFormJSON`
4. Continuar igual que `kobo_create_form_nl` desde el paso 2

---

### kobo_deploy_form
**Descripción MCP:** Despliega un formulario para que pueda recibir envíos. Un formulario no desplegado existe pero no puede usarse para recolección.

**Input schema:** `{ projectUid: string }`

**Comportamiento:** `POST /api/v2/assets/{uid}/deployment/` con `{ active: true }`

---

### kobo_redeploy_form
**Descripción MCP:** Redespliega un formulario después de editarlo. Necesario para que los cambios al formulario sean visibles en los dispositivos de recolección.

**Input schema:** `{ projectUid: string }`

**Comportamiento:** `PATCH /api/v2/assets/{uid}/deployment/` con `{ active: true }`

---

### kobo_validate_xlsform
**Descripción MCP:** Valida un archivo XLSForm antes de subirlo a Kobo, detectando errores de sintaxis, referencias rotas y lógica inválida sin afectar datos existentes.

**Input schema:** `{ filePath: string }`

**Comportamiento:** Llamar `xlsformValidator.validate()` localmente. Retornar lista de errores y
advertencias con referencia a fila/columna donde ocurren.

---

## DOMINIO: Submissions (6 tools)

### kobo_search_submissions
**Descripción MCP:** Busca registros/envíos en un proyecto de KoboToolbox. Soporta búsqueda por texto libre, filtros por campo, rango de fechas y estado de validación. Cuando la búsqueda devuelve múltiples candidatos ambiguos, presenta opciones para que el usuario elija. Usar cuando el usuario quiere encontrar, revisar o listar registros.

**Input schema:**
```typescript
{ projectUid: string
  query?: string            // texto libre para búsqueda semántica
  filters?: Record<string, string>   // campo: valor exacto
  dateRange?: { gte?: string; lte?: string }   // ISO 8601
  validationStatus?: "approved" | "rejected" | "pending" | "not_approved"
  limit?: number            // default 20, max 100
  offset?: number }
```

**Comportamiento:**
1. Construir query string para `GET /api/v2/assets/{uid}/data/`
   - Si hay `query`: usar `?query={"campo":{"$regex":"valor"}}` con los campos de texto del formulario
   - Si hay `dateRange`: `?query={"_submission_time":{"$gte":"...","$lte":"..."}}`
2. Si el resultado tiene > 1 item y había un `query` textual, pasar por `disambiguationEngine`
3. Si hay un único match con score alto: retornar ese registro directamente
4. Si hay ambigüedad: retornar `candidates` para que el usuario elija

---

### kobo_get_submission
**Descripción MCP:** Obtiene los detalles completos de un registro específico por su ID. Usar después de una búsqueda cuando el usuario quiere ver todos los campos de un registro particular.

**Input schema:** `{ projectUid: string; submissionId: string }`

**Comportamiento:** `GET /api/v2/assets/{uid}/data/{id}/` → formatear con `responseFormatter`

---

### kobo_edit_submission
**Descripción MCP:** Edita uno o varios campos de un registro existente. Si el registro tiene muchos campos, ofrece edición guiada campo por campo. Siempre muestra los valores actuales antes de editar y pide confirmación para cambios en campos críticos.

**Input schema:**
```typescript
{ projectUid: string
  submissionId: string
  changes: Record<string, unknown>   // campo: nuevo valor
  skipConfirmation?: boolean         // default false
  confirmationToken?: string }
```

**Comportamiento:**
1. `GET` el submission actual para mostrar valores antes/después
2. Si `changes` tiene > 0 items pero el usuario no especificó qué cambiar exactamente:
   → activar `guidedEditWizard` para edición interactiva
3. Si hay `changes` específicos y no hay token: mostrar diff y pedir confirmación
4. Si hay token válido: `PATCH /api/v2/assets/{uid}/data/{id}/`

---

### kobo_bulk_edit
**Descripción MCP:** Edita el mismo campo en múltiples registros que cumplan un criterio. Por ejemplo: "actualizar el estado a 'verificado' en todos los registros de la región Norte". SIEMPRE pide confirmación mostrando cuántos registros se afectarán.

**Input schema:**
```typescript
{ projectUid: string
  filter: Record<string, unknown>    // criterio para seleccionar registros
  changes: Record<string, unknown>   // cambios a aplicar en todos
  confirmationToken?: string }
```

**Comportamiento:**
1. Primero hacer `GET` con el filtro para contar afectados
2. Si no hay token: retornar `requiresConfirmation` con `affectedCount`
3. Si hay token: iterar en lotes de 50 y hacer PATCH en cada uno
4. Retornar resumen: exitosos / fallidos / errores específicos

---

### kobo_delete_submission
**Descripción MCP:** Elimina permanentemente un registro. Operación irreversible — SIEMPRE requiere confirmación explícita mostrando los datos del registro antes de eliminar.

**Input schema:**
```typescript
{ projectUid: string
  submissionId: string
  confirmationToken?: string }
```

**Comportamiento:**
1. Obtener el submission con `GET` para mostrar en el resumen de confirmación
2. Si no hay token: construir resumen con campos principales del registro y retornar `requiresConfirmation`
3. Si hay token: `DELETE /api/v2/assets/{uid}/data/{id}/`

---

### kobo_bulk_delete
**Descripción MCP:** Elimina múltiples registros que cumplan un criterio. Operación irreversible — SIEMPRE requiere confirmación con conteo exacto de registros afectados.

**Input schema:**
```typescript
{ projectUid: string
  filter: Record<string, unknown>
  confirmationToken?: string }
```

**Comportamiento:** Igual que `kobo_bulk_edit` pero con DELETE. Mostrar muestra de los primeros 3
registros que se eliminarán en el resumen de confirmación.

---

## DOMINIO: Permissions (4 tools)

### kobo_list_permissions
**Descripción MCP:** Lista todos los usuarios y sus permisos en un proyecto, incluyendo permisos de nivel de fila y condiciones.

**Input schema:** `{ projectUid: string }`

**Comportamiento:** `GET /api/v2/assets/{uid}/permission-assignments/` → formatear como tabla.

---

### kobo_grant_permission
**Descripción MCP:** Otorga permisos a un usuario en un proyecto. Soporta los 8 tipos de permisos de Kobo: view_asset, change_asset, view_submissions, add_submissions, change_submissions, validate_submissions, delete_submissions, manage_asset. También soporta permisos a nivel de fila (por usuario o por condición de campo).

**Input schema:**
```typescript
{ projectUid: string
  username: string
  permissions: Array<"view_asset"|"change_asset"|"view_submissions"|
               "add_submissions"|"change_submissions"|"validate_submissions"|
               "delete_submissions"|"manage_asset">
  rowLevelFilter?: {
    type: "by_user" | "by_condition"
    usernames?: string[]          // para type: "by_user"
    field?: string                // para type: "by_condition"
    value?: string
  } }
```

**Comportamiento:** `POST /api/v2/assets/{uid}/permission-assignments/` con el payload correcto
según el tipo de permiso. Para permisos row-level, construir el `partial_permissions` array.

---

### kobo_revoke_permission
**Descripción MCP:** Revoca uno o todos los permisos de un usuario en un proyecto. Requiere confirmación.

**Input schema:**
```typescript
{ projectUid: string
  username: string
  permissions?: string[]          // si vacío, revocar todos
  confirmationToken?: string }
```

---

### kobo_copy_team
**Descripción MCP:** Copia todos los permisos de un proyecto a otro. Útil cuando se clona un proyecto y se quiere mantener el mismo equipo de acceso.

**Input schema:**
```typescript
{ sourceProjectUid: string
  targetProjectUid: string
  confirmationToken?: string }
```

---

## DOMINIO: Exports + Logs (5 tools)

### kobo_export_data
**Descripción MCP:** Exporta los datos de un proyecto en el formato indicado: XLS, CSV, GeoJSON, SPSS o STATA. Retorna la URL de descarga cuando el export está listo.

**Input schema:**
```typescript
{ projectUid: string
  format: "xls" | "csv" | "geojson" | "spss_labels" | "stata_labels"
  includeMedia?: boolean
  fields?: string[]               // si vacío, exportar todos
  validationStatus?: "approved" | "not_approved" | "all"  // default "all"
  lang?: string }                 // idioma de las etiquetas
```

**Comportamiento:**
1. `POST /api/v2/assets/{uid}/export-settings/` para crear el export job
2. Polling hasta que `status === "complete"` (máx. 30 intentos con 2s de espera)
3. Retornar la URL de descarga del archivo generado

---

### kobo_get_sync_url
**Descripción MCP:** Genera o recupera la URL de exportación síncrona (permanente) de un proyecto para conectar con Power BI, Excel o sistemas externos. Esta URL siempre devuelve los datos más actualizados.

**Input schema:**
```typescript
{ projectUid: string
  format: "xls" | "csv"
  name?: string }                 // nombre del export guardado
```

**Comportamiento:** `GET /api/v2/assets/{uid}/export-settings/` para ver si ya existe uno con ese
nombre. Si no existe, crearlo con `POST`. Retornar la URL del endpoint síncrono.

---

### kobo_export_repeat_groups
**Descripción MCP:** Exporta los datos de grupos repetibles de un formulario como hojas separadas en Excel, con claves foráneas para relacionar con los registros principales.

**Input schema:** `{ projectUid: string; groupName?: string }`

**Comportamiento:** Exportar con `multiple_select: "both"` y `include_groups: true`.

---

### kobo_get_project_logs
**Descripción MCP:** Obtiene el historial de actividad de un proyecto: ediciones de formulario, cambios de permisos, exportaciones, modificaciones de submissions. Útil para auditoría y trazabilidad.

**Input schema:**
```typescript
{ projectUid: string
  filterAction?: "project"|"form"|"data"|"permissions"
  limit?: number }
```

**Comportamiento:** `GET /api/v2/assets/{uid}/history/` → formatear como timeline cronológico.

---

### kobo_get_account_logs
**Descripción MCP:** Obtiene el historial de accesos a la cuenta: inicio de sesión, dispositivos, IPs. Útil para monitoreo de seguridad.

**Input schema:** `{ limit?: number }`

**Comportamiento:** `GET /api/v2/access-logs/` → formatear con fecha, IP, dispositivo, tipo de autenticación.
