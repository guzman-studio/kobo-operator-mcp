---
name: kobo-operar
description: >
  Guía para OPERAR KoboToolbox con el MCP kobotoolbox en los proyectos de Capital Semilla (FSU, CS-1,
  CUIDATE): buscar fichas, cruzar formularios, exportar y analizar datos, y editar envíos con respaldo.
  Úsala siempre que el usuario pida buscar, comparar, verificar, corregir o exportar datos de Kobo,
  pegue listas de IdFicha/DNI, o pregunte si una ficha tiene FSU, módulo CS o CS-1.
  NO es para construir o modificar el código del MCP (eso es el SKILL.md de la raíz del repo).
---

# Operar Kobo con el MCP

## Cómo trabajar (en este orden)

1. **Leer en grande = exportar a archivo y analizar con código.** No pegar datos en la conversación.
   `kobo_export_data` con `format: "csv"`, `validationStatus: "approved"` y `localPath` dentro del
   scratchpad de la sesión. Luego pandas (`sep=";"`, `dtype=str`) en Python, imprimiendo solo la respuesta.
   - Los CSV de Kobo vienen con `;` y UTF-8. En Windows, `sys.stdout.reconfigure(encoding="utf-8")`.
   - Encabezados: etiquetas por defecto. Con `useLabels: false` salen los nombres técnicos (`lang "_xml"`).
   - `multipleSelect`: `both`, `summary` o `details` (`names` y `labels` son alias de `summary`).
2. **Leer poco = buscar con filtros.** `kobo_search_submissions` con `filters` y el nombre corto del
   campo: `{"idficha": "4844465"}`. Operadores: `contains`, `startsWith`, `in`, `ne`, `gt`, `gte`, `lt`, `lte`,
   `exists`. Pedir solo lo necesario con `fields`. Si un nombre existe en varios grupos, el MCP pide la ruta completa.
   - `query` (texto libre) cae a una búsqueda completa si el índice no encuentra nada; es más lenta.
3. **Un envío concreto:** `kobo_get_submission` con `fields` (nombre corto, ruta o grupo entero).
4. **Estructura del formulario:** `kobo_list_fields` con `search`, `group` o `type` (pagina con `offset`).
   `kobo_get_form` devuelve un resumen; `view: "full"` solo si de verdad hace falta todo.
5. **Antes de afirmar un estado, verificarlo en vivo** (pedir `_validation_status` y los campos exactos) y
   decir qué NO se verificó.

## CLI `kobo` (solo lectura, en el PATH)

Para análisis repetibles desde Bash, sin gastar contexto. Usa las mismas herramientas del MCP (mismos filtros y
exportaciones) y **rechaza cualquier escritura**. Alias de proyectos en `.kobo-aliases.json` (`fsu`, `cs1`,
`cs1emp`, `cuidate`); `kobo help` muestra todo.

```bash
kobo find fsu idficha=4844465 --fields g_ident/idficha,hogar_cs,_validation_status
kobo get fsu 895437703 --fields g_capital
kobo fields fsu --search mcs_1_ --limit 20
kobo export cs1 --out ./cs1.csv --approved          # --names = encabezados técnicos, --xls = Excel
kobo call kobo_list_projects '{"status":"active"}'
```

Con `fields`, el estado de validación solo viene si se pide: incluir `_validation_status`.

## Escribir (siempre con cuidado)

- Todo cambio pasa por el MCP, nunca por la API directa. El MCP respalda el XML previo en `KOBO_BACKUP_DIR`,
  registra auditoría y relee para verificar.
- **Primera vez con una función de escritura: un solo envío**, verificar, y recién entonces el lote.
- Herramientas masivas o destructivas piden confirmación (hook del proyecto + confirmación del MCP). No
  saltarse esa confirmación ni pedirla "en bloque" sin decir el alcance: proyecto, cantidad y qué cambia.
- Borrar solo con `kobo_delete_submissions_by_ids` (requiere `KOBO_ENABLE_DELETE_TOOLS=true`); preferir
  marcar **No aprobado** a borrar.
- Si una herramienta falla por un límite real, se puede corregir el MCP (ver "Modificar el MCP").

## Proyectos y campos verificados

| Formulario | UID | Envíos aprox. |
|---|---|---|
| FSU Actualización · Capital Semilla · Salud · Línea Base | `a4o5EwnHPxMHumazYmncgv` | 3,758 |
| CS-1 · Línea de base del emprendimiento (Capital Semilla) | `addEN7q2ocseR2gqmVHQAY` | 70 |
| CS-1 · Emprendimiento | `aAcbMpVcP3NVzAQV6hnChf` | 25 |
| CUIDATE · Línea Base · Esposa y Esposo · SEDESOL | `afBHFWebDS2Usrmd392AWp` | 243 |

**FSU:** ficha `g_ident/idficha`; `g_miembros/hogar_cs` (Sí = tiene módulo CS); repetición
`g_miembros/r_miembro` con `m_identidad`, `m_nombre`, `m_preseleccionado_cs` (persona marcada);
módulo CS en `g_capital` (`g_mcs1`…`g_mcs8`, `g_elcsa`). **No tiene** pregunta de negocio nuevo/existente.

**CS-1 Línea de base:** `g_parte_a/idficha`, `fa02_nombre`, `fa03_dni`, `fa04_acepta_vincularse`;
`g_parte_b/g_b1/fb01_tipo_negocio` (Negocio nuevo / Fortalecer un negocio existente), `fb02_nombre_negocio`,
`g_b2/fb08_ya_vendio`, `g_b3/fb09_anio_inicio`, `g_b4/fb15_mismo_negocio_a`, `fb16_ventas_30d`, `fb17_gastos_30d`.

**CS-1 Emprendimiento:** solo ventas y gastos (FB.16/FB.17); **no** tiene FB.01. Las cifras coinciden con las
de la línea de base.

**`negocio_situacion`** (Emprendimiento establecido / Ambos o ampliación) existe solo en el Excel
`trabajos\CapitalSemilla_FSU\fuentes\_CS\FSU + CAPITAL SEMILLA RV_ES.xlsx`, hoja «oficila CS». Cubre 41 filas,
no todas las fichas. La lista «BD APP» la pega el usuario.

Los UID y rutas pueden cambiar si se redespliega un formulario: ante la duda, `kobo_list_fields` primero.

## Reglas del usuario (confirmadas)

- Una persona = una IdFicha; la ficha **nunca se cambia**.
- Dejar **un solo FSU y un solo CS-1 aprobado** por persona; el resto "No aprobado" (no borrar).
- Solo las fichas de las listas que el usuario pega deben quedar aprobadas.
- **Consistencia** = misma ficha, nombre y DNI entre FSU, módulo CS y CS-1.
- DNI: mirar la foto; si es la misma persona dos veces, dejar una fila. Niños sin DNI: `0000000000000`.
- No inventar datos. Papel pendiente → no tocar esa ficha (p. ej. 5088249).
- Un solo libro de trabajo por regla anterior: no crear Excel o informes extra salvo que se pida.

## Cómo responder

Español de Honduras, directo. Responder exactamente lo preguntado (p. ej. «cuáles no tienen CS» = lista corta
de IdFicha). Listas de fichas en tabla, con ✅/❌ cuando se compara. Al final, una línea con lo que **no** se
verificó. Sin ofertas largas.

## Modificar el MCP

Autorizado, pero siempre **avisando** qué archivos se tocaron y pidiendo `/mcp` para recargar. Cambios
**universales**: nada de rutas, campos ni valores de este proyecto dentro de `src/`; esos datos van aquí o en
planes JSON/Excel. Tras cambiar: `npx tsc --noEmit`, `npm test`, `npm run build` y anotarlo en `CHANGELOG.md`.
