# MCP KoboToolbox — Arquitectura, herramientas y funcionamiento

Servidor MCP (Node.js + TypeScript, transporte stdio) que opera KoboToolbox con API v2 y actúa como **motor de calidad y gestión de datos**: entiende cualquier formulario, analiza los datos sin que el usuario defina reglas, propone, edita en masa y etiqueta con los estados nativos de Kobo. **Nunca elimina registros.**

---

## 1. Principios de diseño

| Principio | Qué significa en la práctica |
|---|---|
| **Autónomo, no dependiente** | No hay nombres de columna, palabras clave ni formularios programados. Un identificador único (DNI, IdFicha, folio…) se reconoce por la *forma de sus datos*, no por su nombre. Si el proyecto no tiene ninguno, esa parte se omite y el resto sigue funcionando. |
| **Las instrucciones del usuario mandan** | Reglas, campos de confirmación, tablas maestras, `ignoreFields` y definiciones de indicadores son opcionales; cuando se dan, prevalecen sobre lo inferido. |
| **Determinista** | Todo cálculo lo hace código (estadística, cruces, conteos). La IA interpreta la solicitud y presenta resultados; no inventa cifras. |
| **Evidencia siempre** | Cada hallazgo, cifra o exclusión trae IDs de registro, regla y motivo. Los resultados masivos salen en Excel con una pestaña por categoría. |
| **Nunca eliminar** | Duplicados y errores graves se etiquetan **No aprobado**. Las tools de borrado están ocultas salvo `KOBO_ENABLE_DELETE_TOOLS=true`. |
| **Escritura controlada** | Detectar → proponer → simular → confirmar → aplicar → releer y verificar → auditar. Con copia previa para deshacer. |

---

## 2. Arquitectura

```
┌──────────────────────────── Cliente MCP (Claude, VS Code, Gemini CLI…) ───────────────────────────┐
│  lenguaje natural  ──►  elige tool + parámetros   ◄──  mensaje + datos + ruta del Excel           │
└───────────────────────────────────────────────┬────────────────────────────────────────────────────┘
                                                │ stdio (JSON-RPC)
┌───────────────────────────────────────────────▼────────────────────────────────────────────────────┐
│ src/server.ts            registra tools, valida entradas con Zod, formatea respuestas              │
├────────────────────────────────────────────────────────────────────────────────────────────────────┤
│ TOOLS (src/tools/)                                                                                 │
│  projects · forms · permissions · submissions · extras · exports · logs                            │
│  quality/    kobo_quality_audit · kobo_quality_apply · kobo_excel_update                           │
│  submissions/ kobo_copy_between_submissions (copia de datos y archivos entre envíos)               │
│  analytics/  kobo_indicator · kobo_compare_datasets · kobo_monitor_progress · kobo_audit_log       │
├────────────────────────────────────────────────────────────────────────────────────────────────────┤
│ MOTOR ANALÍTICO (src/utils/)  — determinista, sin red                                              │
│  autoQuality      análisis automático (atípicos, identificadores, duplicados, fechas, GPS…)        │
│  qualityEngine    reglas del usuario + identidad + tablas maestras → clasificación en buckets      │
│  qualityActions   ejecución en 3 fases, verificación por relectura, planes y reportes              │
│  qualityWorkbook  Excel multihoja · recordFilters  cascada de filtros con trazas                   │
│  mathDqa · schemaProfiler · submissionReview · bulkSubmissions · validationLabels · …              │
├────────────────────────────────────────────────────────────────────────────────────────────────────┤
│ NÚCLEO (src/core/)  confirmationGuard · auditStore · contextManager · responseFormatter            │
├────────────────────────────────────────────────────────────────────────────────────────────────────┤
│ API (src/api/)  client (reintentos, caché, 429) · submissions · forms · projects · permissions …   │
└───────────────────────────────────────────────┬────────────────────────────────────────────────────┘
                                                │ HTTPS  /api/v2/assets/…
                                        KoboToolbox (kf.kobotoolbox.org u otro servidor)

Estado local (KOBO_LOCAL_STATE_DIR, por defecto .kobo-local-state/):
  audit-batches/    snapshots antes/después de cada edición  → deshacer
  quality-plans/    planes de auditoría (reglas + maestras)   → kobo_quality_apply
  quality-monitor/  último resultado por proyecto             → comparación entre corridas
  quality-reports/  Excel generados
  indicators/       definiciones de indicadores guardadas por nombre
```

**Separación de responsabilidades:** la API solo habla con Kobo; el motor analítico es puro (recibe registros, devuelve resultados); las tools orquestan, piden confirmación y escriben reportes.

---

## 3. Cómo analiza: el motor automático (`autoQuality.ts`)

Se ejecuta sin reglas. Combina el **esquema del formulario** (tipos, obligatoriedad, listas de opciones, `relevant`) con la **distribución real de los datos**.

| Chequeo | Cómo se decide | Resultado |
|---|---|---|
| Espacios sobrantes | espacios al borde/duplicados (nunca toca texto multilínea) | **corrección segura** |
| Obligatorio vacío | `required` del esquema y sin condición `relevant` | revisión |
| Opción inválida | valor ∉ lista de la pregunta; si equivale por etiqueta/código → corrección | corrección o revisión con sugerencia |
| No numérico / no entero | campo numérico con texto o decimales en entero | revisión |
| **Atípico numérico** | z-score modificado (MAD ≥ 3,5) **y** valor extremo por IQR (3×), ≥20 datos y ≥8 valores distintos | revisión |
| Centinela | 99, 999, 9999… poco frecuentes y lejos de la mediana | revisión |
| Negativo anómalo | negativo donde ≥95 % son ≥0 | revisión |
| Fecha | futura (> envío + 1 día), anterior a 1900 o no válida | revisión |
| GPS | fuera de rango o (0,0) | revisión |
| Captura rápida | duración ≪ mediana (z-MAD negativo y < 30 %) | revisión |
| Solapamiento | intervalos start–end que se cruzan en el mismo dispositivo/usuario | revisión |
| **Identificadores inferidos** | ≥10 valores, ≥85 % distintos, sin espacios, longitud y forma homogéneas, con dígitos | habilita los siguientes |
| ↳ Formato de ID | unifica al formato dominante (p. ej. `0801-1990-12345`) | corrección segura |
| ↳ Longitud atípica / comodín | ID de otra longitud o `9999999999999` | revisión |
| ↳ **Duplicado confirmado** | misma clave **y** los demás campos de texto coinciden (similitud ≥ 90 %, ≥2 campos comparados) | **duplicado** → No aprobado |
| ↳ Clave repetida con datos distintos | misma clave, personas distintas | ambos en revisión |
| Registros idénticos | mismo contenido completo (≥5 campos) | **duplicado** → No aprobado |

La similitud de nombres ignora tildes, mayúsculas, puntuación y orden de palabras y tolera errores de digitación por palabra.

### Capas opcionales dirigidas por el usuario (`qualityEngine.ts`)
- `rules`: `required`, `format`, `allowed` (con alias), `range`, `date_order`, `regex_replace`, `set_value`.
- `identity`: campos clave + campos de confirmación (nombres, fecha de nacimiento, IdFicha…), criterio de conservación y detección de «mismos datos, clave distinta».
- `references`: tablas maestras en Excel; contrasta clave y campos, y alinea nombres levemente distintos.
- `excludeStatuses`: estados actuales que salen del análisis (se listan en su pestaña).
- `ignoreFields`, `auto:false`, `minFixConfidence`, `sameThreshold`.

---

## 4. Clasificación y etiquetas de Kobo

Cada registro cae en **un** bucket y el bucket determina el estado nativo:

| Bucket | Condición | Acción | Estado Kobo |
|---|---|---|---|
| `aprobar` | cumple todo | ninguna | **Aprobado** |
| `corregir` | todos sus problemas tienen corrección de confianza *alta* | editar → releer → re-analizar | **Aprobado** si queda limpio, si no **En espera** |
| `revision_manual` | algún problema sin corrección segura o con confianza < alta | no se edita (se conserva intacto) | **En espera** |
| `no_aprobar` | falla una regla marcada `onFail: not_approved` | — | **No aprobado** |
| `duplicado` | duplicado confirmado de otro registro | — (nunca se borra) | **No aprobado** |

Reglas de seguridad de estados:
- Un registro ya **Aprobado** no se degrada salvo `allowDowngrade:true`.
- Registros que ya tienen el estado destino no se tocan.
- «Marcado para eliminar» **no existe** en Kobo (solo Aprobado / En espera / No aprobado); aquí es la categoría *duplicado* y queda No aprobado.
- Las etiquetas se aceptan en español o inglés: *Aprobado, En espera, No aprobado* / *approved, on hold, not approved*.

---

## 5. Flujos principales

### 5.1 Auditar → aplicar (decenas a miles de registros)
```
kobo_quality_audit  (solo lectura)
   1 descarga TODOS los registros (paginado) y el esquema
   2 análisis automático + reglas/identidad/maestras del usuario
   3 guarda el plan (planId) y compara con la corrida anterior (monitoreo)
   4 Excel: Resumen · 1_Aprobar_limpios · 2_Corregir_y_aprobar (antes/después)
            3_Revision_manual (problemas + sugerencias) · 4_No_aprobar · 5_Duplicados
            Fuera_de_analisis · Detalle_problemas · Hallazgos_por_regla · Cambios_vs_anterior
            Estado_Aprobado / En_espera / No_aprobado / Sin_validar
kobo_quality_apply  (planId)   ── confirmación de 2 pasos con conteos exactos
   F1  corrige: agrupa parches idénticos → PATCH masivo data/bulk/ (snapshot ANTES de escribir)
   F2  relee y verifica: lo guardado == lo pedido; re-analiza los datos ya editados
   F3  etiqueta: PATCH masivo data/validation_statuses/ por estado (solo lo que cambia)
   → Excel final con el log de cada operación + id de lote para deshacer
```

### 5.2 Edición desde Excel (`kobo_excel_update`)
1. Lee el archivo (xlsx/csv); enlaza cada fila por `_id`, `_uuid` u otro identificador (comparación tolerante a tildes, mayúsculas y separadores).
2. Valida **cada celda contra el formulario**: etiqueta → código de opción, números, fechas (`dd/mm/aaaa` → ISO). Las celdas inválidas **no se escriben** y se listan en `Valores_invalidos`.
3. Vista previa en Excel (A actualizar / sin cambios / no encontrados / ambiguos) + confirmación.
4. Aplica con PATCH masivo y snapshot; luego **re-analiza solo los registros tocados** y los etiqueta (Aprobado / En espera / No aprobado). Una fila con celdas inválidas nunca queda Aprobada.
5. Estados explícitos del Excel (`statusColumn` o `setStatus`) se respetan; *Aprobado* lo confirma el análisis.

### 5.2b Copia entre envíos (`kobo_copy_between_submissions`)
Caso típico: se levantó una encuesta dejando 20 preguntas en blanco y se volvió a levantar solo con esas 20 → hay dos envíos de la misma unidad y los datos deben quedar en uno.

1. **Pares origen → destino** (tres formas, combinables): `pairs` explícitos; `instructions` (Excel con **una instrucción por fila**: columna origen, columna destino y, opcionalmente, campo origen, campo destino y «sobrescribir sí/no»; los nombres de columna los das tú, no hay palabras fijas); o `autoPair` (detecta envíos de la misma unidad por un identificador inferido o por `keyFields` y deja como destino el más completo, el más antiguo o el más reciente).
2. **Adaptación a las preguntas**: por defecto solo rellena lo que el destino tiene vacío (`overwrite:false`); `fields`, `exclude` y `fieldMap` (campo origen → campo destino) acotan y renombran. Cada valor se valida contra el tipo de la pregunta (opciones, enteros, fechas). Con varios orígenes para un mismo destino, el segundo solo rellena lo que siga vacío.
3. **No se copia** lo de sistema (`_*`, `meta/*`, `start/end/today/deviceid/…`), los `calculate` sin pedirlo expresamente ni los grupos repetidos (se listan).
4. **Vista previa campo por campo** (Excel: Copiar, Conflictos, Invalidos, Archivos_omitidos, Pares_sin_resolver) y confirmación.
5. **Datos**: PATCH masivo (`data/bulk/`). **Fotografías, audio, video y archivos**: se descargan del origen y el destino se reenvía por OpenRosa con `deprecatedID` (el mismo mecanismo de edición de Enketo: conserva el `_id` y suma los adjuntos). Si ese reenvío falla, los campos de texto se copian igual y los archivos quedan reportados como no copiados.
6. **Verificación por relectura** (valor y presencia del adjunto). Si algo no coincide, el destino queda *En espera*.
7. **Etiquetas, nunca borrado**: `autoLabel` re-analiza los destinos; `targetStatus` / `sourceStatus` permiten, por ejemplo, dejar el origen redundante como *No aprobado*. Snapshot en la bitácora (`kobo_audit_log`).

### 5.3 Auditoría inteligente de indicadores (`kobo_indicator`)
Definición explícita: **unidad** (campos o `auto`), **universo**, **numerador**, **denominador** (universo, filtros o meta numérica) y **estados excluidos**. Devuelve numerador/denominador/% y la **cascada** paso a paso (`base → estado → universo → unidad → numerador`) con los IDs excluidos en cada paso y el registro del que cada duplicado es repetición.

Con `expected` («esa cifra no cuadra») prueba escenarios y dice cuál reproduce la cifra: sin cada criterio de universo/numerador, contando registros en vez de unidades, con/sin exclusión por estado, excluyendo además *no aprobado* o *en espera*. Si ninguno coincide, lo dice y apunta a la hoja `Excluidos`. La definición se guarda por nombre y se reutiliza (`name` sin más parámetros).

### 5.4 Cruce de fuentes (`kobo_compare_datasets`)
Fuentes A y B = proyecto Kobo **o** Excel/CSV. Si no se indican claves, **se infieren por solapamiento real de valores** entre columnas con forma de identificador (funciona aunque se llamen distinto). Resultado: *coinciden · solo en A · solo en B · ambiguos (clave repetida) · misma clave con datos distintos · posibles coincidencias con clave mal digitada* (con `confirm`). Casos de uso: seleccionados sin encuesta, encuestados sin selección, pendientes entre instrumentos.

### 5.5 Monitoreo de levantamiento (`kobo_monitor_progress`)
Avance por día/semana/mes, productividad por encuestador o agrupación (inferida si se omite), metas total y por grupo con brechas, ritmo reciente y **fecha de cierre proyectada**, días sin captura, grupos atípicos (MAD) y **calidad por grupo** (% con alertas, duplicados).

---

## 6. Catálogo de herramientas

### Calidad y edición masiva (núcleo nuevo)
| Tool | Para qué | Escribe |
|---|---|---|
| `kobo_quality_audit` | Auditoría automática + monitoreo; clasifica y genera Excel y `planId` | No |
| `kobo_quality_apply` | Ejecuta el plan: corrige, verifica por relectura y etiqueta | Sí (confirmación) |
| `kobo_excel_update` | Edita desde Excel, valida celdas, re-analiza y etiqueta | Sí (confirmación) |
| `kobo_copy_between_submissions` | Copia datos y archivos (fotos, audio…) de un envío a otro, por pares, Excel de instrucciones o detección automática | Sí (confirmación) |
| `kobo_set_validation_status` | Uno o miles de IDs → Aprobado / En espera / No aprobado | Sí |
| `kobo_indicator` | Indicador con cascada, evidencia y conciliación | No |
| `kobo_compare_datasets` | Cruce universal de dos fuentes | No |
| `kobo_monitor_progress` | Avance, productividad, metas y calidad por grupo | No |
| `kobo_audit_log` | Bitácora local de cambios; detalle antes/después y cómo deshacer | No |

### Datos y revisión (existentes, mejoradas)
`kobo_search_submissions`, `kobo_resolve_submission`, `kobo_get_submission`, `kobo_analyze_submissions`, `kobo_review_submissions`, `kobo_dqa` (puntaje Qᵢ; sus umbrales son fijos, preferir `kobo_quality_audit`), `kobo_edit_submission`, `kobo_duplicate_submission`, `kobo_create_submission`, `kobo_upsert_submission`.

### Operaciones masivas con archivo
`kobo_bulk_edit` (patch, map_values, standardize, clean, undo), `kobo_bulk_preview_file`, `kobo_bulk_map_columns`, `kobo_bulk_validate`, `kobo_bulk_create`, `kobo_bulk_upsert`, `kobo_bulk_standardize`, `kobo_bulk_clean`, `kobo_bulk_result_report`.

### Proyecto, formulario, despliegue y permisos
`kobo_list_projects`, `kobo_get_project`, `kobo_create_project`, `kobo_update_project`, `kobo_clone_project`, `kobo_archive_project`, `kobo_transfer_ownership`, `kobo_resolve_project`, `kobo_connect_project`, `kobo_get_project_schema` (diccionario de datos), `kobo_get_form`, `kobo_list_fields`, `kobo_create_form_nl`, `kobo_create_form_file`, `kobo_validate_xlsform`, `kobo_diff_form`, `kobo_replace_form`, `kobo_get_deployment`, `kobo_get_live_links`, `kobo_deploy_form`, `kobo_redeploy_form`, `kobo_list_permissions`, `kobo_get_effective_permissions`, `kobo_grant_permission`, `kobo_revoke_permission`, `kobo_copy_team`, `kobo_update_sharing_settings`.

### Media, exportación y trazabilidad
`kobo_list_submission_media`, `kobo_get_media_file`, `kobo_export_data`, `kobo_export_repeat_groups`, `kobo_get_sync_url`, `kobo_export_list/get/delete`, `kobo_download_import_template`, `kobo_get_project_activity`, `kobo_get_project_logs`, `kobo_get_account_logs`.

### Ocultas por defecto
`kobo_delete_submission`, `kobo_bulk_delete` (`KOBO_ENABLE_DELETE_TOOLS=true`), `kobo_healthcheck` (`KOBO_ENABLE_LEGACY_TOOLS=true`).

---

## 7. Seguridad y trazabilidad

- **Confirmación en dos pasos** con token ligado a los parámetros y expiración; muestra conteos exactos antes de escribir.
- **Snapshot previo** de cada edición (`audit-batches/`) → `kobo_bulk_edit {operation:"undo", snapshotBatchId}`; consulta con `kobo_audit_log`.
- **Verificación por relectura**: tras escribir se vuelve a leer; un valor que no coincide impide aprobar ese registro y queda en el log.
- **Fallos aislados**: si un lote masivo falla, se reintenta registro a registro; los errores se informan por ID sin abortar el resto.
- **Sin borrado**; sin degradar Aprobados por defecto; celdas inválidas nunca se escriben.
- Token de Kobo solo por entorno (`KOBO_API_TOKEN`/`KOBO_TOKEN`); reintentos con espera ante 429/5xx.

---

## 8. API de Kobo utilizada

| Operación | Endpoint |
|---|---|
| Listar/leer datos (paginado, 1000 por página) | `GET /api/v2/assets/{uid}/data/` con `query={"_validation_status.uid": …}` |
| Edición masiva | `PATCH /api/v2/assets/{uid}/data/bulk/` `{payload:{submission_ids, data}}` |
| Estado de validación masivo | `PATCH /api/v2/assets/{uid}/data/validation_statuses/` `{payload:{submission_ids, "validation_status.uid"}}` |
| XML del envío / reenvío con adjuntos | `GET …/data/{id}/?format=xml` · `POST {kc}/submission` (OpenRosa, multipart, `deprecatedID`) |
| Estado individual | `PATCH …/data/{id}/validation_status/` `{"validation_status.uid": …}` |
| Esquema / despliegue / permisos / exports | `/api/v2/assets/{uid}/…` |

UIDs de estado: `validation_status_approved`, `validation_status_on_hold`, `validation_status_not_approved`.

---

## 9. Configuración

| Variable | Defecto | Uso |
|---|---|---|
| `KOBO_API_TOKEN` (`KOBO_TOKEN`) | — | Token de API (obligatorio) |
| `KOBO_API_URL` | `https://kf.kobotoolbox.org` | Servidor Kobo |
| `KOBO_DEFAULT_PROJECT_UID` | — | Proyecto por defecto |
| `KOBO_LOCAL_STATE_DIR` | `.kobo-local-state` | Snapshots, planes, reportes |
| `KOBO_ENABLE_DELETE_TOOLS` | `false` | Expone las tools de borrado |
| `KOBO_ENABLE_LEGACY_TOOLS` | `false` | Expone `kobo_healthcheck` |
| `KOBO_REQUEST_TIMEOUT_MS`, `KOBO_MAX_RETRIES`, `KOBO_CACHE_TTL_SECONDS`, `KOBO_CONFIRMATION_TTL_MS`, `KOBO_SESSION_TTL_MS` | 30000, 3, 60, 300000, 1800000 | Red y sesión |

Ejemplos de cliente en `examples/`.

---

## 10. Ejemplos de uso (lenguaje natural → tool)

| Petición | Tool y parámetros clave |
|---|---|
| «Analiza la calidad de este proyecto y dime qué aprobar, qué dejar en espera y qué rechazar» | `kobo_quality_audit {}` → revisar Excel → `kobo_quality_apply {planId}` |
| «Aprueba todos los que no tienen errores» | `kobo_quality_apply {planId, actions:["approve"]}` |
| «Aplica las correcciones del Excel que te di y aprueba lo que quede bien» | `kobo_excel_update {filePath, matchColumn:"_id"}` |
| «Los DNI iguales solo son duplicado si el nombre también coincide» | `kobo_quality_audit {identity:{keyFields:["dni"], confirmFields:["nombre"]}}` |
| «Compara la lista de seleccionados con la línea base» | `kobo_compare_datasets {a:{filePath}, b:{projectUid}}` |
| «Mi tablero dice 154 y yo esperaba 162» | `kobo_indicator {…definición…, expected:{value:162}}` |
| «¿Cómo va el levantamiento y quién rinde menos?» | `kobo_monitor_progress {target:…}` |
| «¿Qué cambió este MCP ayer y cómo lo deshago?» | `kobo_audit_log` → `kobo_bulk_edit {operation:"undo"}` |

---

## 11. Alcance frente a la propuesta «MCP Universal»

| Módulo propuesto | Estado |
|---|---|
| Conexión y descubrimiento, interpretación de formularios | ✅ esquema, tipos, opciones, obligatoriedad, `relevant` (se usa para no exigir obligatorios condicionados); diccionario de datos |
| Calidad, duplicados, normalización | ✅ automático + reglas; duplicados exactos, probables y claves repetidas con datos distintos; corrección con nivel de confianza y valor original conservado |
| Cruce entre formularios y archivos | ✅ `kobo_compare_datasets` (Kobo, Excel, CSV); clave inferida |
| Monitoreo de levantamiento | ✅ `kobo_monitor_progress` |
| Edición individual y masiva con simulación, verificación y auditoría | ✅ auditoría = simulación; confirmación; relectura; snapshots |
| Auditoría inteligente de indicadores | ✅ `kobo_indicator` con conciliación |
| Análisis descriptivo y segmentación | ✅ `kobo_analyze_submissions`, `kobo_indicator`, `kobo_monitor_progress` |
| Reportes | ✅ Excel multihoja (sin tableros web) |
| Estadística inferencial, análisis cualitativo, mapas, series longitudinales | ⏳ no implementado |
| Bases SQL como fuente | ⏳ no implementado (Excel/CSV sí) |
| Motor DuckDB/Polars | ⏳ el motor actual es TypeScript en memoria; adecuado para decenas de miles de filas |
| Repeat groups | ⚠️ se exportan con `kobo_export_repeat_groups`; el análisis y la edición automática **ignoran** los grupos repetidos (evita multiplicar filas o dañar la jerarquía) |
| Identidad persistente `rootUuid` | ⚠️ la edición usa `_id` de Kobo; `meta/rootUuid` aparece en los datos pero aún no se usa como clave de seguimiento |
| Comparación de versiones del formulario | ✅ `kobo_diff_form` (manual; el análisis aún no segmenta por versión) |

---

## 12. Límites conocidos

- **La copia de archivos (reenvío OpenRosa con `deprecatedID`) y la descarga del XML con `?format=xml` no se probaron contra un Kobo real**, solo con mocks. Prueba primero con un par de envíos de un proyecto de prueba y revisa que la foto aparezca en el destino. La copia de datos de texto usa el mismo PATCH masivo que el resto.
- La copia entre envíos es dentro de un mismo proyecto; no copia grupos repetidos.
- **Los endpoints masivos (`data/bulk/`, `data/validation_statuses/`) se implementaron según la documentación de la API y se probaron solo con mocks.** Probar primero en un proyecto de prueba. `kobo_edit_submission` conserva el PATCH individual original.
- El análisis automático es **heurístico**: puede marcar como «En espera» algo legítimo (p. ej. el mismo `IdFicha` para esposa y esposo). Es conservador a propósito (ante la duda, En espera) y se afina con `ignoreFields` o `identity`.
- Edición directa de datos en Kobo no re-ejecuta la lógica del formulario (saltos y cálculos); por eso solo se aplican correcciones de formato/equivalencia y se re-verifican al releer.
- Exportaciones con columnas por etiqueta (no por nombre técnico) sirven para análisis y cruces, pero para escribir hace falta el `_id`.
- Memoria: todos los registros del proyecto se cargan para analizar; sobre cientos de miles de filas conviene filtrar por fecha.

---

## 13. Pruebas y extensión

```bash
npm run typecheck && npm run build && npm test   # 84 tests: unitarios, contrato y MCP stdio extremo a extremo
```
- `tests/unit/autoQuality.test.ts`, `qualityEngine.test.ts`, `analyticsTools.test.ts` cubren análisis, ejecución y las tools de analítica con datos sintéticos.
- **Nueva tool:** crear `src/tools/<dominio>/kobo_x.ts` (factory con `inputSchema` Zod y `handler`), registrarla en `src/tools/index.ts`.
- **Nuevo chequeo automático:** añadirlo en `runAutoChecks` generando `Issue` (con `fixable`/`confidence` si es corregible); el bucket y el estado salen solos de la clasificación.
- **Nuevo criterio de filtro:** `FilterOp` en `src/utils/recordFilters.ts`.
