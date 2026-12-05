# Changelog

## Sin publicar — 2026-12-05

- **Licencia cambiada a PolyForm Noncommercial 1.0.0** (`LICENSE`, `package.json`, README). Uso libre para fines no comerciales; cualquier uso comercial requiere permiso escrito del creador. Las versiones que ya estaban publicadas en GitHub con MIT siguen bajo MIT.
- **Dependencias sin vulnerabilidades** (`npm audit`: 0 en producción y desarrollo; antes 24).
  - `zod` 3 → 4.6.7 (cambio incompatible). Ajustes en código: `z.record(clave, valor)` (v4 exige clave); `KoboToolModule` usa `z.ZodType<any, any>`; `src/server.ts` desenvuelve `ZodPipe` (lo que antes era `ZodEffects` de `preprocess`/`transform`) en lugar de `ZodEffects`. Verificado: las 76 herramientas registradas dan un objeto con `shape` tras desenvolver.
  - `xlsx` 0.18.5 (sin parche en npm) → 0.20.3 desde el CDN oficial de SheetJS (`https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`). Es una dependencia por URL: si se publica el paquete, conviene revisar ese origen.
  - `vitest` 3 → 5.1.2 (solo desarrollo).
  - `npm audit fix` aplicado para las transitivas.
- Pruebas: 204 pasan; `npx tsc --noEmit` sin errores; `npm run build` correcto.
- **Instalación para cualquiera**: `npx -y kobo-operator-mcp` (sin clonar). `src/index.ts` ahora empieza con `#!/usr/bin/env node`; sin eso, en Windows el atajo de npx abría el `.js` con la asociación del sistema y salía sin error. `dist/` se incluye en el repositorio y se quitó el script `prepare`, porque `npm install -g github:...` dejaba una copia incompleta en Windows. README reescrito: `npx` como forma principal y clonar solo para desarrollo.

## Sin publicar — 2026-11-12

- **Confirmación «una sola vez»** (`KOBO_CONFIRM_ONCE=true`, apagado por defecto): tras confirmar una herramienta de escritura, las siguientes llamadas a esa misma herramienta en la misma sesión se confirman solas con el token que ella misma emite (los parámetros siguen validándose). Es genérico (`src/server.ts`, `src/config.ts`), sin tocar cada herramienta; solo se marca como confirmada si la primera llamada con token terminó bien. Al reiniciar el MCP vuelve a pedirse una vez. Pruebas: 201 pasan; los `mockServices`/contratos llevan `KOBO_CONFIRM_ONCE: false`.

## 2026-11-11

Mejoras de lectura y búsqueda (sin cambios en escrituras). Pruebas: `tests/unit/queryAndOutputImprovements.test.ts` (201 pruebas en total).

- **Filtros por nombre corto y operadores** (`kobo_search_submissions`, `kobo_export_data`): `filters` acepta `{"idficha": "123"}` sin la ruta completa; el nombre se busca en el formulario y, si existe en varios grupos, falla pidiendo la ruta (no adivina). Un número se busca como número y como texto; una lista es «cualquiera de»; objetos `contains`, `startsWith`, `in`, `notIn`, `ne`, `gt`, `gte`, `lt`, `lte`, `exists`, `regex` se traducen a la consulta de Kobo, y los que ya traen `$` pasan tal cual. Módulo nuevo `src/utils/filterResolver.ts`.
- **`kobo_search_submissions`**: el índice de texto de Kobo no encuentra números ni códigos; si no hay resultados con `query`, repite la búsqueda leyendo los envíos que cumplen el resto de filtros y lo avisa en el mensaje. `fields` acepta nombres cortos y prefijos de grupo.
- **`kobo_get_submission`**: nuevo `fields` para traer solo lo pedido (más `_id`); un grupo trae todo lo que contiene.
- **`kobo_export_data`**: `multipleSelect` acepta los valores reales de Kobo (`both`, `summary`, `details`); `labels` y `names` siguen aceptándose como alias de `summary` (antes daban HTTP 400). `useLabels: false` ahora pide los encabezados con el nombre técnico (`lang: "_xml"`); antes solo cambiaba la jerarquía y las columnas seguían con etiquetas. Nueva opción `hierarchyInLabels`.
- **`kobo_list_fields`**: nuevos `search`, `group`, `type`, `limit` (200 por defecto), `offset` y `detail`. Cada campo trae su ruta completa (`xpath`). La lista va solo en `data`; antes se repetía en el mensaje y la respuesta se cortaba.
- **`kobo_get_form`**: por defecto devuelve un resumen (proyecto sin el contenido, grupos, repeticiones, conteo de campos y listas de opciones); `view: "full"` trae todo. Antes superaba 1 000 000 de caracteres.
- **CLI `kobo` (solo lectura)**: `src/cli.ts` → `dist/cli.js`, comando `kobo` en el PATH con `npm link`. Subcomandos `projects`, `fields`, `find`, `get`, `export` y `call`, sobre las mismas herramientas del MCP; solo deja pasar herramientas que no escriben (las demás se rechazan). Alias de proyectos opcionales en `.kobo-aliases.json` (ignorado por git) o en `KOBO_ALIASES_FILE`; lee el `.env` junto al MCP desde cualquier carpeta.
- **Panel visual: probado y retirado.** Se construyó un panel localhost (`kobo panel`) que cruzaba formularios por clave; se archivó en `trabajos/_archivo/panel-kobo-experimental/` porque lo universal ya son las herramientas (`kobo_check_rules`, `kobo_dqa`, `kobo_quality_audit`), las reglas útiles son de cada proyecto y no van en `src`, y era un servidor más que mantener. Si se retoma, como proyecto aparte que consuma el MCP o el CLI.
- **Tope de salida** (`KOBO_MAX_OUTPUT_CHARS`): antes de caer en el extracto de texto, recorta listas y textos en varias pasadas hasta que la respuesta quepa, manteniendo JSON utilizable.

## Sin publicar — 2026-11-10

- `kobo_create_submission`: nueva opción `allowIncomplete` (por defecto `false`). Crea el registro reenviando una instancia XML por OpenRosa sin exigir los campos obligatorios (fichas levantadas en papel). Las claves son la ruta completa del campo (`grupo/campo`) y guarda el XML enviado en `KOBO_BACKUP_DIR`. Prueba: `tests/unit/submissionXmlNewInstance.test.ts`.
- `kobo_edit_submission`: nueva opción `createMissing` (por defecto `false`). Crea en la instancia los campos y grupos que aún no existen (p. ej. un bloque que nunca se contestó) y reenvía el XML por OpenRosa. Sin la opción, un campo ausente sigue reportándose como error. Prueba: `tests/unit/submissionXmlCreateMissing.test.ts`.

- `kobo_edit_submission` con `createMissing`: ahora también crea grupos, campos y repeticiones anidadas que faltan **dentro de una fila concreta** de un grupo repetible (`g_miembros/r_miembro[6]/g_mcs6/r_ocup[1]/ocup_trabajo`). El ancestro se busca solo dentro de esa fila y las demás filas no se tocan. Antes solo creaba si el padre inmediato ya existía. Pruebas añadidas en `tests/unit/submissionXmlCreateMissing.test.ts`.

## 1.0.0 — 2026-11-06

Primera versión estable.

### Escritura
- Capa de escritura única: PATCH de la API y, si Kobo responde con error de servidor, reenvío por OpenRosa (el mecanismo de Enketo). `KOBO_WRITE_ROUTE`: `auto`, `patch` u `openrosa`.
- Cada edición conserva el `_id`, restaura el estado de validación, respalda el XML anterior en `KOBO_BACKUP_DIR`, registra auditoría y verifica releyendo.
- `kobo_apply_changes`: lista de cambios (directa o desde archivo) con una sola confirmación; modificar campos (también en grupos repetibles por posición o clave), copiar adjuntos entre envíos, **añadir** y **quitar** filas de grupos repetibles, condiciones previas (`expect`), reanudable.
- `kobo_restore_from_backup`: deshace una edición o vuelve a crear un envío eliminado.
- `kobo_delete_submissions_by_ids`: borra solo lo indicado, exige el estado esperado, respalda JSON, XML y adjuntos y verifica.

### Calidad de datos
- `kobo_check_rules` (reglas descritas en datos), `kobo_changes_from_table` (Excel/CSV → cambios), `kobo_normalize_values` (unificar variantes de texto), `kobo_fetch_attachments` (descargar adjuntos con los valores registrados para compararlos).

### Robustez
- Errores con causa (estado HTTP, método, ruta y cuerpo recortado).
- Tope de respuesta (`KOBO_MAX_OUTPUT_CHARS`) con volcado del resultado completo a archivo; la respuesta siempre es JSON válido.
- Tope de operaciones masivas configurable (`KOBO_MAX_BULK_RECORDS`).
- Caché invalidada tras cada escritura.
- `kobo_export_data` con `localPath` para descargar el archivo.
- Enmascarado opcional de datos personales en las respuestas (`KOBO_MASK_PII`).

### Notas
- Mensajes en español únicamente.
- Los respaldos contienen datos personales sin cifrar: proteger `KOBO_BACKUP_DIR`.
- Kobo no recalcula los campos `calculate` al reenviar una instancia; el MCP avisa de los afectados.
