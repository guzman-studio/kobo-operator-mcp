<p align="center">
  <img src="./docs/assets/kobo-operator-banner.jpg" alt="Kobo Operator MCP Banner" width="100%" />
</p>

<h1 align="center">Kobo Operator MCP</h1>

<p align="center">
  <strong>Operador MCP completo para KoBoToolbox</strong> — Diseño de formularios XLSForm, despliegue, permisos, carga masiva con <em>repeat groups</em>, auditoría matemática de calidad de datos (DQA), corrección segura con respaldos y exportación.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-%3E%3D20.0.0-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js 20+" />
  <img src="https://img.shields.io/badge/TypeScript-5.8-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/MCP-Stdio%20Server-0EA5E9?style=for-the-badge" alt="MCP Server" />
  <img src="https://img.shields.io/badge/Tools-73%20activas%20(77%20total)-6366F1?style=for-the-badge" alt="77 Tools" />
  <img src="https://img.shields.io/badge/Tests-204%20passing-10B981?style=for-the-badge" alt="Tests Passing" />
  <img src="https://img.shields.io/badge/License-PolyForm%20Noncommercial-F59E0B?style=for-the-badge" alt="License PolyForm Noncommercial 1.0.0" />
</p>

---

## Tabla de contenido

1. [¿Qué es Kobo Operator MCP?](#-qué-es-kobo-operator-mcp)
2. [Arquitectura y Flujo de Calidad](#-arquitectura-y-flujo-de-calidad)
3. [Instalación paso a paso](#-instalación-paso-a-paso)
4. [Instrucciones, Skills y Hooks para las IAs](#-instrucciones-skills-y-hooks-para-las-ias)
5. [Tutorial de uso práctico (Prompts reales)](#-tutorial-de-uso-práctico-prompts-reales)
6. [Catálogo completo de 77 herramientas](#-catálogo-completo-de-77-herramientas)
7. [Escritura segura, respaldos y CLI](#-escritura-segura-respaldos-y-cli)
8. [Variables de entorno](#-variables-de-entorno)
9. [Creador y Licencia](#-creador-y-licencia)

---

## ¿Qué es Kobo Operator MCP?

**Kobo Operator MCP** permite administrar todo el ciclo de vida de proyectos **MEAL** en **KoBoToolbox** desde lenguaje natural en cualquier cliente compatible con *Model Context Protocol* (**Claude Desktop, Claude Code, VS Code, Gemini CLI, Antigravity, OpenCode, Trae**).

A diferencia de un conector básico de solo lectura, opera de extremo a extremo:

- **Auditoría científica agnóstica (`kobo_dqa` y `kobo_quality_audit`):** no depende de nombres fijos de columnas (`dni`, `ficha`, etc.); infiere tipos ODK/XLSForm, aplica Z-score modificado (MAD), IQR, valores centinela, entropía de Shannon, distancia de Levenshtein, intersección temporal de entrevistas solapadas y colisiones GPS, asignando un índice escalar $Q_i \in [0, 1]$ para clasificar envíos en `approved`, `pending` o `not_approved`.
- **Edición y carga masiva inteligente:** lee **CSV, XLSX (incluyendo multi-hoja con `repeat groups`) y JSON anidado**, mapea etiquetas legibles a nombres técnicos y opciones internas, compara contra Kobo en flujos `upsert` y exige confirmación explícita (`requiresConfirmation`) antes de mutar datos.
- **Respaldo y reversión (`undo`):** guarda snapshots locales y XML previos antes de escribir por OpenRosa o `PATCH`, permitiendo revertir lotes completos con `kobo_bulk_edit` (`operation: "undo"`) o `kobo_restore_from_backup`.
- **Nunca elimina por defecto:** las herramientas destructivas de borrado están ocultas salvo que actives `KOBO_ENABLE_DELETE_TOOLS=true`.

---

## Arquitectura y Flujo de Calidad

```mermaid
flowchart LR
    IA["Cliente IA\n(Claude / Gemini / VS Code)"] -->|MCP stdio| SRV["Kobo Operator MCP\n(73 tools activas)"]
    SRV --> PROF["Schema Profiler & DQA\n(MAD, IQR, Shannon, Overlaps)"]
    SRV --> BULK["Bulk Engine\n(CSV / XLSX multi-hoja / JSON)"]
    SRV --> WRITE["Write Layer\n(API v2 PATCH + OpenRosa fallback)"]
    WRITE --> KOBO[("KoBoToolbox\nAPI v2 & OpenRosa")]
    WRITE --> BKP[("Snapshots & XML Backups\n(.kobo-local-state / respaldos-kobo)")]
```

> Documentación técnica interna: [ARQUITECTURA-MCP-KOBO.md](./docs/ARQUITECTURA-MCP-KOBO.md) · [Referencias](./references/00-architecture.md)

---

## Instalación paso a paso

### Requisitos previos
- **Node.js 20 o superior** (incluye `npx`)
- **Token de API de KoboToolbox** (en Kobo: *Account Settings* → *Security* → *API Key*)
- **URL de tu servidor de Kobo**: `https://kf.kobotoolbox.org` o la de tu organización (por ejemplo `https://eu.kobotoolbox.org`)

### 1. Registrar el MCP en tu IA

No hace falta clonar ni instalar nada aparte: `npx` descarga `kobo-operator-mcp` la primera vez y lo ejecuta.

**Claude Code** (un solo comando):

```bash
claude mcp add kobotoolbox --scope user -e KOBO_API_URL=https://kf.kobotoolbox.org -e KOBO_API_TOKEN=TU_TOKEN -- npx -y kobo-operator-mcp
```

**Otros clientes** (Claude Desktop, VS Code, Gemini, etc.): agrega este bloque al archivo de configuración MCP del cliente:

```json
{
  "mcpServers": {
    "kobotoolbox": {
      "command": "npx",
      "args": ["-y", "kobo-operator-mcp"],
      "env": {
        "KOBO_API_URL": "https://kf.kobotoolbox.org",
        "KOBO_API_TOKEN": "TU_TOKEN"
      }
    }
  }
}
```

| Cliente | Ubicación de configuración |
|---|---|
| **Claude Code** | `claude mcp add` (comando de arriba) o `.mcp.json` |
| **Claude Desktop** | `%APPDATA%\Claude\claude_desktop_config.json` (Windows) · `~/Library/Application Support/Claude/claude_desktop_config.json` (macOS) |
| **VS Code** | `.vscode/mcp.json` |
| **Gemini CLI / Antigravity** | `~/.gemini/settings.json` o `.gemini/settings.json` |
| **OpenCode / Trae / Genérico** | `opencode.json` / `mcpServers` ([guía](./examples/client-setup.md)) |

Reinicia el cliente después de agregarlo.

### 2. Verificar

En Claude Code, `claude mcp list` debe mostrar `kobotoolbox`, y `/mcp` debe listar sus herramientas. En otros clientes, revisa que aparezca el servidor `kobotoolbox` con sus herramientas.

### Solución de problemas

- **"KOBO_API_TOKEN not set" o error de autenticación:** revisa que el token esté en el bloque `env` y que no haya expirado o sido revocado.
- **Servidor EU o instancia propia:** cambia `KOBO_API_URL` por la URL de tu servidor.
- **La primera ejecución tarda:** `npx` descarga el paquete; las siguientes veces arranca directo.
- **`npx: command not found`:** instala Node.js 20 o superior y abre una terminal nueva.

### Para desarrolladores (clonar el repositorio)

Solo si vas a modificar el código:

```bash
git clone https://github.com/guzman-studio/kobo-operator-mcp.git
cd kobo-operator-mcp
npm install
npm run build
npm run typecheck
npm run test
```

Para pruebas locales, copia [`.env.example`](./.env.example) a `.env` y coloca tu token. Los registros de cliente pueden apuntar a `node /ruta/al/proyecto/dist/index.js` en vez de `npx`.

---

## Instrucciones, Skills y Hooks para las IAs

Este repositorio incluye archivos listos para que los agentes operen con buenas prácticas y guardias de seguridad:

| Recurso | Ruta en el repo | Qué aporta |
|---|---|---|
| **Guía general de agentes** | [`AGENTS.md`](./AGENTS.md) | Reglas operativas para Codex, Antigravity y OpenCode |
| **Guía de Claude** | [`CLAUDE.md`](./CLAUDE.md) | Convenciones y flujo de trabajo en Claude Code |
| **Skill `kobo-operar`** | [`SKILL.md`](./SKILL.md), [`.agents/skills/kobo-operar/`](./.agents/skills/kobo-operar/SKILL.md), [`.claude/skills/kobo-operar/`](./.claude/skills/kobo-operar/SKILL.md) | Instruye a la IA cómo resolver proyectos, validar archivos y confirmar cambios |
| **Write Guard Hooks** | [`.claude/hooks/kobo-write-guard.mjs`](./.claude/hooks/kobo-write-guard.mjs), [`.codex/hooks/kobo-write-guard.mjs`](./.codex/hooks/kobo-write-guard.mjs) | Refuerzo de seguridad antes de ejecutar escrituras |

> **Tip:** Si vas a usar el MCP desde **cualquier otro directorio** en tu PC (o desde Claude Desktop), copia la carpeta `.agents/skills/kobo-operar` a tu carpeta global de skills (`~/.agents/skills/` o `~/.claude/skills/`), o pega el contenido de [`SKILL.md`](./SKILL.md) en las instrucciones del proyecto de tu cliente IA.

---

## Tutorial de uso práctico (Prompts reales)

### Caso 1: Auditoría universal de calidad de datos (DQA)
> *"Analiza la calidad de datos del proyecto X con `kobo_dqa` en modo `profile`. Muéstrame cuántos registros tienen outliers, duplicados, solapamiento temporal o baja precisión GPS, y dime cuáles quedarían aprobados, pendientes o rechazados."*

Luego, para explicar un caso concreto o aplicar los estados:
> *"Explícame por qué penalizó el envío `123456` (`explain_record`). Después ejecuta `remediate` para etiquetar los limpios como aprobados."*

### Caso 2: Auditoría detallada + corrección desde Excel
> *"Corre `kobo_quality_audit` sobre el formulario Y y genérame el Excel de hallazgos. Luego aplica los cambios corregidos en `corregidos.xlsx` usando `kobo_excel_update` y re-valida lo editado."*

### Caso 3: Carga masiva con grupos repetidos (`repeat groups`)
> *"Descarga la plantilla del proyecto Z con `kobo_download_import_template`. Luego valida este Excel multi-hoja (`datos.xlsx`) que trae la hoja principal y la hoja `r_miembro`, y haz `kobo_bulk_upsert` comparando por `id_ficha`."*

### Caso 4: Aprobar o corregir en lote con posibilidad de deshacer
> *"Busca los envíos con estado `pending` donde `municipio` sea `Gracias`, estandariza el campo `comunidad` a `titlecase` con `kobo_bulk_edit` y luego dime el `batchId` por si necesito hacer `undo`."*

### Caso 5: Cruce de bases y monitoreo de metas
> *"Compara los envíos de Kobo contra `seleccionados.xlsx` con `kobo_compare_datasets` para ver quién falta por encuestar, y muéstrame el avance por encuestador con `kobo_monitor_progress`."*

---

## Catálogo completo de 77 herramientas

El catálogo público expone **73 herramientas activas por defecto**, más **3 herramientas de borrado** (`KOBO_ENABLE_DELETE_TOOLS=true`) y **1 herramienta legacy** (`KOBO_ENABLE_LEGACY_TOOLS=true`).

<details>
<summary><strong>1. Proyectos y Conexiones (9 tools)</strong></summary>

| Tool | Descripción |
|---|---|
| `kobo_list_projects` | Lista proyectos disponibles en la cuenta |
| `kobo_get_project` | Obtiene detalle y metadatos de un proyecto |
| `kobo_resolve_project` | Resuelve un proyecto por nombre o alias fuzzy |
| `kobo_create_project` | Crea un nuevo proyecto en KoBoToolbox |
| `kobo_update_project` | Actualiza nombre, descripción o settings |
| `kobo_clone_project` | Clona un proyecto existente |
| `kobo_archive_project` | Archiva o desarchiva un proyecto |
| `kobo_transfer_ownership` | Transfiere la propiedad del proyecto |
| `kobo_connect_project` | Inspecciona, registra y refresca proyectos conectados |

</details>

<details>
<summary><strong>2. Formularios XLSForm, Esquemas y Despliegue (14 tools)</strong></summary>

| Tool | Descripción |
|---|---|
| `kobo_get_project_schema` | Obtiene esquema completo y genera diccionario de datos (MD/CSV/JSON) |
| `kobo_get_form` | Devuelve el contenido XLSForm/JSON del formulario |
| `kobo_list_fields` | Lista campos, etiquetas, tipos y opciones |
| `kobo_create_form_nl` | Construye un formulario XLSForm desde lenguaje natural |
| `kobo_create_form_file` | Crea formulario desde archivo (CSV, XLSX, DOCX, etc.) |
| `kobo_validate_xlsform` | Valida sintaxis, lógica y referencias del XLSForm |
| `kobo_diff_form` | Compara versiones del formulario |
| `kobo_replace_form` | Reemplaza el formulario de un proyecto |
| `kobo_get_deployment` | Consulta estado del despliegue activo |
| `kobo_get_live_links` | Obtiene enlaces Enketo (web, offline, preview, único) |
| `kobo_deploy_form` | Despliega el formulario por primera vez |
| `kobo_redeploy_form` | Redespliega una nueva versión del formulario |

*(Más `kobo_export_repeat_groups` y `kobo_download_import_template` en la categoría de exportación.)*

</details>

<details>
<summary><strong>3. Permisos y Sharing (6 tools)</strong></summary>

| Tool | Descripción |
|---|---|
| `kobo_list_permissions` | Lista asignaciones de permisos del proyecto |
| `kobo_get_effective_permissions` | Consulta permisos efectivos y acceso anónimo |
| `kobo_grant_permission` | Otorga permisos a un usuario |
| `kobo_revoke_permission` | Revoca permisos a un usuario |
| `kobo_copy_team` | Copia permisos de equipo desde otro proyecto |
| `kobo_update_sharing_settings` | Configura privacidad y envíos públicos |

</details>

<details>
<summary><strong>4. Calidad de Datos, Auditoría DQA y Monitoreo MEAL (12 tools)</strong></summary>

| Tool | Descripción |
|---|---|
| `kobo_dqa` | Motor DQA matemático agnóstico ($Q_i \in [0,1]$, MAD, IQR, Shannon, Overlaps, `profile` / `remediate` / `explain_record`) |
| `kobo_quality_audit` | Auditoría autónoma integral con reporte Excel por categoría y `planId` |
| `kobo_quality_apply` | Ejecuta el plan de calidad, re-analiza y etiqueta estados nativos |
| `kobo_review_submissions` | Colas de revisión, reglas, detección/fusión de duplicados y `lineage` |
| `kobo_analyze_submissions` | Conteos, agrupaciones, distribución por campo y resumen de validación |
| `kobo_check_rules` | Evalúa reglas declarativas (`required`, `pattern`, `placeholder`, `date`, `duplicate`, `count`) |
| `kobo_normalize_values` | Propone unificación de texto (tildes, mayúsculas, typos) |
| `kobo_indicator` | Cálculo de indicadores con cascada de filtros y conciliación |
| `kobo_compare_datasets` | Cruza dos fuentes (Kobo/Excel/CSV) infiriendo la clave |
| `kobo_monitor_progress` | Avance de recolección, productividad por encuestador y metas |
| `kobo_audit_log` | Bitácora local de cambios y batches MCP |
| `kobo_set_validation_status` | Cambia estado de validación (`approved`, `pending`, `not_approved`) en uno o miles de registros |

</details>

<details>
<summary><strong>5. Envíos Individuales, Edición Segura y Operaciones Masivas (21 tools)</strong></summary>

| Tool | Descripción |
|---|---|
| `kobo_create_submission` | Crea un envío (con fallback automático a OpenRosa) |
| `kobo_upsert_submission` | Crea o actualiza un envío según `matchBy` |
| `kobo_search_submissions` | Busca y filtra envíos por texto, campos, fechas o estado |
| `kobo_resolve_submission` | Resuelve un envío ambiguo por nombre/ID |
| `kobo_get_submission` | Obtiene un envío completo por `_id` |
| `kobo_edit_submission` | Edita campos (soporta rutas `grupo/rep[i]/campo`) |
| `kobo_apply_changes` | Aplica lote de cambios reanudable con precondiciones `expect` y `addRepeatRows`/`removeRepeatRows` |
| `kobo_changes_from_table` | Convierte Excel/CSV en plan de cambios para `kobo_apply_changes` |
| `kobo_copy_between_submissions` | Copia campos y adjuntos entre envíos del mismo proyecto |
| `kobo_restore_from_backup` | Restaura envíos o ediciones desde el respaldo XML local |
| `kobo_duplicate_submission` | Duplica un envío existente con overrides |
| `kobo_bulk_edit` | Edición masiva (`patch`, `map_values`, `standardize`, `clean`, `undo`) |
| `kobo_bulk_preview_file` | Previsualiza CSV, XLSX o JSON antes de importar |
| `kobo_bulk_map_columns` | Muestra el mapeo automático columnas $\leftrightarrow$ formulario |
| `kobo_bulk_validate` | Valida filas, opciones y obligatorios contra el esquema |
| `kobo_bulk_create` | Crea envíos masivos (soporta JSON anidado y XLSX multi-hoja con `repeat groups`) |
| `kobo_bulk_upsert` | Upsert masivo por `matchBy` (soporta `repeat groups`) |
| `kobo_bulk_standardize` | Estandariza texto masivamente (`trim`, `titlecase`, `normalize_accents`, etc.) |
| `kobo_bulk_clean` | Limpia o enmascara campos masivamente |
| `kobo_bulk_result_report` | Genera reporte de resultados de operaciones masivas |
| `kobo_excel_update` | Actualiza envíos existentes desde Excel validando cada celda y re-etiquetando |

</details>

<details>
<summary><strong>6. Multimedia, Exportación y Trazabilidad (13 tools)</strong></summary>

| Tool | Descripción |
|---|---|
| `kobo_list_submission_media` | Lista adjuntos (fotos, audio, archivos) de un envío |
| `kobo_get_media_file` | Descarga u obtiene URL de un archivo multimedia |
| `kobo_fetch_attachments` | Descarga adjuntos filtrados por campo a carpeta local junto a metadatos |
| `kobo_export_data` | Exporta datos (CSV/XLSX) con soporte para subconjuntos filtrados y descarga a `localPath` |
| `kobo_export_repeat_groups` | Exporta grupos repetibles en Excel multi-hoja |
| `kobo_get_sync_url` | Obtiene URL de sincronización de datos |
| `kobo_export_list` | Lista exportaciones del proyecto |
| `kobo_export_get` | Consulta estado/detalle de una exportación |
| `kobo_export_delete` | Elimina una exportación |
| `kobo_download_import_template` | Genera plantilla XLSX/CSV lista para importar (incluye hojas por `repeat group`) |
| `kobo_get_project_activity` | Historial de actividad del proyecto en Kobo |
| `kobo_get_project_logs` | Logs del proyecto |
| `kobo_get_account_logs` | Logs de la cuenta |

</details>

<details>
<summary><strong>7. Herramientas Opcionales (Borrado y Legacy — 4 tools ocultas por defecto)</strong></summary>

| Tool | Variable para habilitar | Descripción |
|---|---|---|
| `kobo_delete_submission` | `KOBO_ENABLE_DELETE_TOOLS=true` | Elimina un envío por `_id` |
| `kobo_bulk_delete` | `KOBO_ENABLE_DELETE_TOOLS=true` | Elimina envíos filtrados masivamente |
| `kobo_delete_submissions_by_ids` | `KOBO_ENABLE_DELETE_TOOLS=true` | Elimina por lista exacta de `_id` tras respaldar JSON/XML/adjuntos |
| `kobo_healthcheck` | `KOBO_ENABLE_LEGACY_TOOLS=true` | Diagnóstico legacy de conectividad |

</details>

---

## Escritura segura, respaldos y CLI

- **Ruta de escritura (`KOBO_WRITE_ROUTE=auto`):** intenta `PATCH` en API v2 y, si Kobo devuelve error de servidor, reenvía automáticamente la instancia XML por **OpenRosa** manteniendo `_id`, restaurando `_validation_status` y guardando respaldo XML previo en `KOBO_BACKUP_DIR`.
- **Confirmación obligatoria:** las mutaciones sensibles devuelven `requiresConfirmation` con vista previa de filas afectadas y un `confirmationToken` temporal antes de ejecutarse.
- **CLI `kobo` (solo lectura):** tras `npm run build && npm link`, puedes consultar rápido desde cualquier terminal:

```bash
kobo help
kobo find mi-form codigo=123 --fields codigo,estado,_validation_status
kobo fields mi-form --search hogar --limit 20
kobo export mi-form --out ./datos.csv --approved --names
```

*(Los alias de proyecto van en `.kobo-aliases.json`: `{ "mi-form": "aAbBcC..." }`.)*

---

## Variables de entorno

| Variable | Valor por defecto | Descripción |
|---|---|---|
| `KOBO_API_URL` | `https://kf.kobotoolbox.org` | URL base de tu instancia KoBoToolbox |
| `KOBO_API_TOKEN` | — | Token API de Kobo (`KOBO_TOKEN` funciona como alias) |
| `KOBO_DEFAULT_PROJECT_UID` | — | UID por defecto si no se especifica proyecto |
| `KOBO_WRITE_ROUTE` | `auto` | `auto`, `openrosa` o `patch` |
| `KOBO_LOCAL_STATE_DIR` | `.kobo-local-state` | Directorio local de snapshots, auditoría y `undo` |
| `KOBO_BACKUP_DIR` | `respaldos-kobo` | Directorio local de respaldos XML/JSON y salidas largas |
| `KOBO_MAX_BULK_RECORDS` | `500` | Límite máximo por operación masiva |
| `KOBO_MAX_OUTPUT_CHARS` | `60000` | Tope de salida antes de volcar a archivo local |
| `KOBO_ENABLE_DELETE_TOOLS` | `false` | Habilita herramientas de borrado |
| `KOBO_ENABLE_LEGACY_TOOLS` | `false` | Habilita `kobo_healthcheck` |
| `KOBO_MASK_PII` | `false` | Enmascara correos y números largos en respuestas al cliente |
| `KOBO_REQUEST_TIMEOUT_MS` | `30000` | Timeout HTTP en milisegundos |
| `KOBO_MAX_RETRIES` | `3` | Reintentos automáticos ante fallos transitorios |

---

## Creador y Licencia

- **Creador y mantenedor:** **Eladio Sanchez** ([@eladioguzman99-a11y](https://github.com/eladioguzman99-a11y))
- **Repositorio oficial:** [github.com/eladioguzman99-a11y/kobo-operator-mcp](https://github.com/eladioguzman99-a11y/kobo-operator-mcp)
- **Licencia:** **PolyForm Noncommercial 1.0.0**. Puedes usar, estudiar y modificar el MCP para fines **no comerciales**. Cualquier uso destinado principalmente a una ventaja comercial o a una compensación monetaria necesita permiso escrito del creador. Consulta [`LICENSE`](./LICENSE).
