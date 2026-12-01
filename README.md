# Kobo Operator MCP

Servidor MCP en Node.js + TypeScript para operar KoboToolbox con enfoque **MEAL**: diseño del instrumento, despliegue, sharing, recolección, revisión de calidad, corrección, exportación y trazabilidad.

## Qué hace hoy

El catálogo público por defecto está organizado alrededor del ciclo de vida del dato:

- Diseño:
  `kobo_list_projects`, `kobo_get_project`, `kobo_create_project`, `kobo_update_project`, `kobo_clone_project`, `kobo_archive_project`, `kobo_transfer_ownership`, `kobo_resolve_project`, `kobo_get_project_schema`, `kobo_get_form`, `kobo_list_fields`, `kobo_create_form_nl`, `kobo_create_form_file`, `kobo_validate_xlsform`, `kobo_diff_form`, `kobo_replace_form`
- Despliegue:
  `kobo_get_deployment`, `kobo_get_live_links`, `kobo_deploy_form`, `kobo_redeploy_form`
- Sharing:
  `kobo_list_permissions`, `kobo_get_effective_permissions`, `kobo_grant_permission`, `kobo_revoke_permission`, `kobo_copy_team`, `kobo_update_sharing_settings`
- Recolección y calidad:
  `kobo_create_submission`, `kobo_upsert_submission`, `kobo_search_submissions`, `kobo_resolve_submission`, `kobo_get_submission`, `kobo_edit_submission`, `kobo_duplicate_submission`, `kobo_set_validation_status`, `kobo_delete_submission`
- Operaciones masivas:
  `kobo_bulk_edit`, `kobo_bulk_delete`, `kobo_bulk_preview_file`, `kobo_bulk_map_columns`, `kobo_bulk_validate`, `kobo_bulk_create`, `kobo_bulk_upsert`, `kobo_bulk_standardize`, `kobo_bulk_clean`, `kobo_bulk_result_report`
- Media, exportación y trazabilidad:
  `kobo_list_submission_media`, `kobo_get_media_file`, `kobo_export_data`, `kobo_export_repeat_groups`, `kobo_get_sync_url`, `kobo_export_list`, `kobo_export_get`, `kobo_export_delete`, `kobo_download_import_template`, `kobo_get_project_activity`, `kobo_get_project_logs`, `kobo_get_account_logs`

Además, el catálogo alto nivel ya consolida estas superficies MEAL:

- `kobo_export_data`
  ahora también exporta subconjuntos filtrados
- `kobo_get_project_schema`
  ahora también publica diccionario de datos con artifacts Markdown/CSV/JSON
- `kobo_bulk_edit`
  ahora cubre patch, `map_values`, `standardize`, `clean` y `undo` con snapshots MCP
- `kobo_analyze_submissions`
  cuenta, agrupa, distribuye y resume validación
- `kobo_review_submissions`
  arma review queues, corre checks, detecta duplicados, fusiona y muestra lineage
- `kobo_connect_project`
  inspecciona, registra y refresca conexiones entre proyectos

Las responses siguen un contrato consistente:

- `success`
- `message`
- `data`
- `warnings`
- `artifacts`
- `requiresConfirmation`

> Documentación completa de arquitectura, flujos y herramientas: [ARQUITECTURA-MCP-KOBO.md](./docs/ARQUITECTURA-MCP-KOBO.md)

## Calidad de datos autónoma (masivo, sin eliminar)

El análisis **no depende de nombres de campo ni de reglas**: infiere del formulario y de los datos reales. Si hay un identificador único (documento, código, folio...) lo reconoce por su forma (casi todo distinto, longitud y formato homogéneos), no por su nombre; si no hay ninguno, lo omite y sigue revisando lo demás. Las instrucciones del usuario (reglas, identidad, tablas maestras, `ignoreFields`) son opcionales y, cuando existen, mandan sobre lo inferido.

- `kobo_quality_audit` — solo lectura y monitoreo. Detecta atípicos (MAD+IQR), centinelas, negativos, fechas futuras/imposibles, GPS inválido, capturas muy rápidas o solapadas por dispositivo, opciones inválidas, espacios/formatos corregibles, duplicados reales vs claves repetidas con datos distintos y registros idénticos. Compara con la corrida anterior. Genera un Excel con pestaña por categoría y por estado y un `planId`.
- `kobo_quality_apply` — ejecuta el plan en masa: corrige lo seguro, **relee y re-analiza**, y recién entonces etiqueta con los estados nativos de Kobo: **Aprobado** (limpio), **En espera** (dudoso/atípico), **No aprobado** (duplicado confirmado). Snapshots para deshacer.
- `kobo_excel_update` — edita desde un Excel enlazando por `_id`, `_uuid` u otro identificador; valida cada celda contra el formulario (etiqueta→código de opción, números, fechas), no escribe celdas inválidas, y tras editar re-analiza solo lo tocado y lo etiqueta.
- `kobo_copy_between_submissions` — copia información (incluidas fotos, audio y archivos) de un envío a otro del mismo proyecto: por pares, con un Excel de instrucciones por fila o detectando envíos repetidos; rellena vacíos, valida contra las preguntas, verifica releyendo y etiqueta sin borrar nada.
- `kobo_indicator` — indicador con cascada de filtros, IDs de evidencia y conciliación («esa cifra no cuadra»).
- `kobo_compare_datasets` — cruza dos fuentes (Kobo/Excel/CSV) infiriendo la clave por solapamiento de valores.
- `kobo_monitor_progress` — avance, productividad por agrupación (p. ej. quien capturó), metas, cierre proyectado y calidad por grupo.
- `kobo_audit_log` — bitácora de cambios y cómo deshacerlos.
- `kobo_set_validation_status` — uno o miles de registros; acepta "Aprobado / En espera / No aprobado".

**Nunca elimina**: los duplicados quedan No aprobado. Las tools de borrado (`kobo_delete_submission`, `kobo_bulk_delete`, `kobo_delete_submissions_by_ids`) están ocultas salvo `KOBO_ENABLE_DELETE_TOOLS=true`. `kobo_delete_submissions_by_ids` borra solo los `_id` indicados, exige que todos estén en el estado de validación esperado (por defecto No aprobado), respalda JSON y adjuntos antes de borrar y verifica releyendo.

## Legacy

Las tools de infraestructura no desaparecen del código, pero se ocultan del catálogo público por defecto.

Para volver a exponerlas:

```bash
KOBO_ENABLE_LEGACY_TOOLS=true
```

Hoy eso vuelve a publicar `kobo_healthcheck`.

## Organización de la carpeta

| Carpeta | Contenido |
|---|---|
| `src/` | Código del MCP (lo único que se publica junto con `package.json`, `README.md` y `docs/`) |
| `tests/` | Pruebas (usan carpetas temporales del sistema; no dejan nada aquí) |
| `docs/` | Arquitectura y roadmap de mejoras |
| `references/`, `examples/`, `scripts/` | Guías de diseño, configuraciones por cliente y prueba de humo |
| `trabajos/` | Datos de los proyectos que se trabajan con el MCP (libros, informes, respaldos). No se publica |
| `trabajos/respaldos-kobo/` | Respaldos automáticos del MCP (`KOBO_BACKUP_DIR`) |
| `.kobo-local-state/` | Estado interno del MCP (auditoría y snapshots) |



- Node.js 20+
- API key de KoboToolbox
- Acceso al servidor Kobo objetivo

## Instalación

```bash
npm install
npm run build
```

## Variables de entorno

Usa [.env.example](/D:/MCP KOBO/.env.example) como plantilla.

```bash
KOBO_API_URL=https://kf.kobotoolbox.org
KOBO_API_TOKEN=your_api_token_here
KOBO_DEFAULT_PROJECT_UID=
KOBO_ENABLE_LEGACY_TOOLS=false
KOBO_REQUEST_TIMEOUT_MS=30000
KOBO_MAX_RETRIES=3
KOBO_CACHE_TTL_SECONDS=60
KOBO_CONFIRMATION_TTL_MS=300000
KOBO_SESSION_TTL_MS=1800000
KOBO_LOCAL_STATE_DIR=.kobo-local-state
KOBO_WRITE_ROUTE=auto
KOBO_BACKUP_DIR=respaldos-kobo
KOBO_MAX_BULK_RECORDS=500
KOBO_MAX_OUTPUT_CHARS=60000
KOBO_ENABLE_DELETE_TOOLS=false
KOBO_MASK_PII=false
```

Notas:

- `KOBO_API_TOKEN` es el nombre preferido; `KOBO_TOKEN` sigue funcionando como alias.
- Si no defines `KOBO_API_URL`, el servidor usa `https://kf.kobotoolbox.org`.
- `KOBO_MAX_OUTPUT_CHARS`: si una respuesta lo supera, el resultado completo se guarda en `<KOBO_BACKUP_DIR>/salidas/` y al cliente le llega una versión recortada con la ruta (0 = sin tope).
- `KOBO_ENABLE_DELETE_TOOLS=true` habilita `kobo_delete_submissions_by_ids` y las demás herramientas de borrado (ocultas por defecto). Algunos clientes piden además permitirlas expresamente en su lista de permisos.
- `KOBO_MASK_PII=true` oculta correos y números largos (documentos, teléfonos; deja los 2 últimos dígitos) en lo que el MCP devuelve al cliente. No cambia lo que se escribe en Kobo ni los respaldos, que necesitan los valores reales. Los mensajes del MCP están solo en español.
- `kobo_export_data` acepta `localPath` para descargar el archivo listo (la URL de Kobo exige el token).
- `KOBO_LOCAL_STATE_DIR` guarda snapshots y lineage locales del MCP para `undo` y auditoría.

## Ejecutar

```bash
npm run dev
```

O compilado:

```bash
node dist/index.js
```

También quedan disponibles los bins:

- `kobo-operator-mcp`
- `kobo-mcp`

## Configuración MCP

Ejemplos listos:

- [Claude Desktop](./examples/claude-desktop.config.json)
- [Claude Code](./examples/claude-code.project.mcp.json)
- [VS Code MCP](./examples/vscode.mcp.json)
- [OpenCode](./examples/opencode.json)
- [Gemini CLI](./examples/gemini.settings.json)
- [Trae genérico](./examples/trae.generic-mcp.json)
- [Genérico stdio](./examples/generic-stdio.json)
- [Guía por cliente](./examples/client-setup.md)
- [Compatibilidad](./examples/compatibility.md)

Ejemplo mínimo:

```json
{
  "mcpServers": {
    "kobotoolbox": {
      "type": "stdio",
      "command": "node",
      "args": ["D:/MCP KOBO/dist/index.js"],
      "env": {
        "KOBO_API_TOKEN": "your-token-here",
        "KOBO_API_URL": "https://kf.kobotoolbox.org"
      }
    }
  }
}
```

## Seguridad

- Las mutaciones sensibles usan confirmación con token.
- Las operaciones bulk siguen limitadas a 500 registros.
- Los flujos `upsert` exigen `matchBy` explícito para evitar fusiones ambiguas.
- La metadata MCP es bilingüe; el contenido al usuario final sale en español.
- `kobo_create_submission` conserva fallback técnico a OpenRosa cuando la API v2 no acepta `POST /data/`.

## Scripts

```bash
npm run typecheck
npm run build
npm test
```

## Referencias

- Arquitectura: [00-architecture.md](./references/00-architecture.md)
- Intelligence core: [01-intelligence-core.md](./references/01-intelligence-core.md)
- Tool registry: [02-tool-registry.md](./references/02-tool-registry.md)
- API client: [03-api-client.md](./references/03-api-client.md)
- Form builder: [04-form-builder.md](./references/04-form-builder.md)
- Safety patterns: [05-safety-patterns.md](./references/05-safety-patterns.md)

## Escritura segura, respaldos y restauración

Todas las herramientas que modifican contenido comparten una capa de escritura:

- **`KOBO_WRITE_ROUTE`** (`auto` por defecto): intenta el PATCH de la API y, si Kobo responde con error de servidor (5xx/404/405), reenvía la instancia por **OpenRosa** (el mecanismo de Enketo). Recuerda 10 minutos que el PATCH falló para no repetirlo. `openrosa` lo usa siempre; `patch` nunca.
- Cada edición por OpenRosa **conserva el `_id`**, **restaura el estado de validación** (Kobo lo borra al reenviar), acepta rutas con posición de repetición (`grupo/repeticion[2]/campo`) y **guarda el XML anterior** en `KOBO_BACKUP_DIR`.
- **Aviso de campos calculados:** Kobo no recalcula los campos `calculate` al reenviar. Las herramientas detectan los que dependen de lo editado (p. ej. edad respecto de la fecha de nacimiento) y los listan.
- **Errores con causa:** los mensajes incluyen el estado HTTP, el método, la ruta y un trozo del cuerpo de la respuesta.
- **Auditoría:** `kobo_edit_submission`, `kobo_apply_changes`, `kobo_delete_submissions_by_ids` y `kobo_restore_from_backup` registran lotes consultables con `kobo_audit_log`.

### Herramientas

| Herramienta | Qué hace |
|---|---|
| `kobo_edit_submission` | Edita campos (con posición de repetición), copia adjuntos entre envíos y retira filas de un grupo repetible. |
| `kobo_apply_changes` | Aplica una lista de cambios (directa, de un archivo JSON o de otra herramienta) a muchos envíos con una sola confirmación: `submissionId`, `changes`, `attachFiles`, `addRepeatRows` (añade filas a un grupo repetible; con `uniqueBy` no duplica si se repite), `removeRepeatRows`, y **`expect`** (condiciones previas: solo escribe si el valor actual es el esperado). Es **reanudable**: lo que ya tiene los valores se omite. Si los cambios vienen de un archivo, escribe `<archivo>.resultados.json`; si son directos, devuelve los resultados en la respuesta. |
| `kobo_restore_from_backup` | Deshace una edición o vuelve a crear un envío eliminado desde su XML respaldado (con adjuntos). |
| `kobo_delete_submissions_by_ids` | (Requiere `KOBO_ENABLE_DELETE_TOOLS=true`.) Borra solo los `_id` indicados, exige el estado esperado, respalda JSON, XML y adjuntos y verifica releyendo. |

Flujo recomendado: **respaldar → vista previa → confirmar → verificar**. Los respaldos contienen datos personales sin cifrar: protege `KOBO_BACKUP_DIR`.

## Calidad de datos y correcciones desde Excel

Funcionan con **cualquier formulario**: nada está fijo a un proyecto. Las rutas de campos usan la sintaxis de Kobo (`grupo/campo`) y admiten grupos repetibles:

| Sintaxis | Significado |
|---|---|
| `grupo/rep[3]/campo` | la 3.ª repetición |
| `grupo/rep[@clave=ABC]/campo` | la repetición cuyo `clave` vale `ABC` (no cambia si se retiran otras filas) |
| `grupo/rep[*]/campo` | todas las repeticiones (solo en reglas) |

### `kobo_check_rules` (solo lectura)
Revisa la calidad con reglas descritas en datos: `required` (vacío), `pattern` (patrón), `placeholder` (valores de relleno o dígitos repetidos), `date` (futuras, anteriores, marcadores como 1900-01-01), `duplicate` (clave repetida) y `count` (la suma de campos debe igualar un total y/o el número de repeticiones). Cada regla acepta `when` para limitarse a ciertos casos (en repeticiones, sobre la misma fila). Devuelve resumen y muestra, y con `outputPath` guarda el informe completo en Excel o CSV.

### `kobo_changes_from_table` (adaptador de entrada; no escribe en Kobo)
Convierte una tabla (Excel/CSV) en una lista de cambios para `kobo_apply_changes`: compara con Kobo, omite lo que ya está igual, avisa de envíos y filas inexistentes y guarda como condición previa (`expect`) el valor actual. La tabla es solo una fuente posible: la lista de cambios también puede venir de otra herramienta o escribirse a mano. Con `repeat` cada fila corrige una fila de un grupo repetible identificado por su clave.

### `kobo_normalize_values` (solo lectura)
Propone unificar los valores de un campo de texto (mayúsculas, espacios, tildes, errores de tecla y, con `allowSubset`, nombres incompletos), también en repeticiones con `[*]`. Elige la variante más usada, muestra los grupos para revisarlos, permite forzar resultados con `overrides` y devuelve los cambios (con `expect`) para `kobo_apply_changes`.

### `kobo_fetch_attachments` (solo lectura)
Descarga a una carpeta local los adjuntos (fotos de documentos, etc.) de envíos concretos, filtrando por campo (`grupo/rep[*]/foto`) y devolviendo junto a cada archivo los valores registrados de su misma fila (`compareFields`). Sirve para abrir la imagen, leerla y compararla con lo registrado. No vuelve a bajar lo ya descargado y tiene un tope por llamada (`maxFiles`).

### Flujo completo
`kobo_check_rules` → corregir el Excel → `kobo_changes_from_table` → `kobo_apply_changes` (vista previa, confirmación, respaldo, verificación) → `kobo_restore_from_backup` si hace falta deshacer.

El tope por operación masiva es 500 registros y se cambia con `KOBO_MAX_BULK_RECORDS`.

## CLI `kobo`

`npm run build && npm link` instala el comando `kobo` en el PATH. Es de **solo lectura**: usa las mismas
herramientas del MCP (mismos filtros y exportaciones) y rechaza cualquier escritura. `kobo help` lista todo.

```bash
kobo find mi-form codigo=123 --fields codigo,estado,_validation_status
kobo fields mi-form --search hogar --limit 20
kobo export mi-form --out ./datos.csv --approved --names
```

Los alias de proyecto (`mi-form` → UID) van en `.kobo-aliases.json` junto al MCP (o en `KOBO_ALIASES_FILE`):
`{ "mi-form": "aAbBcC…" }`. El archivo está en `.gitignore`.
