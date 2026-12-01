# Mejoras del MCP antes de publicarlo (surgidas del trabajo real del 2026-11-06)

Principio: todo debe ser **universal** (sin rutas, campos ni valores de un proyecto). Cada punto sale de algo que pasó de verdad, con 3.000+ envíos, grupos repetibles y unas 12.000 ediciones.

## A. Críticas (hoy bloquean o ponen datos en riesgo)

1. **La edición directa de Kobo falla con error 5xx.** `kobo_edit_submission` con campos simples y `kobo_bulk_edit` (patch/clean/trim) fallan; `kobo_excel_update` y OpenRosa funcionan. 
   Mejora: una única capa de escritura que use OpenRosa (como Enketo) cuando el PATCH falle o siempre, y que todas las herramientas la compartan.
2. **Mensajes de error que ocultan la causa** ("error desconocido", "servidor con problemas"). 
   Mejora: mostrar código HTTP, cuerpo recortado, endpoint y qué reintento se hizo.
3. **Reenviar por OpenRosa borra la validación y no recalcula campos `calculate`.** Se resolvió restaurando el estado y recalculando la edad a mano. 
   Mejora: opción `preserveValidation` por defecto, y recalcular o al menos **avisar** de los campos `calculate` dependientes (leyendo el XLSForm), p. ej. edad, menor de 18, totales.
4. **Auditoría y deshacer incompletos.** El log de auditoría no registró las ediciones OpenRosa ni los borrados; el "deshacer" solo existe para algunas herramientas; los respaldos XML caen en la carpeta de trabajo (1.190 archivos sueltos). 
   Mejora: auditoría común a toda escritura, directorio de respaldos configurable, y `kobo_restore` que reenvíe un XML respaldado (deshacer de ediciones y de borrados).
5. **Tope fijo de 500 sin forma de superarlo**, y cuenta todos los envíos del rango, no solo los que cambian; `excel_update` no tiene tope (inconsistente). 
   Mejora: tope configurable, cuenta de "realmente afectados" y confirmación explícita con la cifra para pasar el límite.
6. **Sin condiciones previas al escribir.** Si el envío cambió entre el análisis y la edición (llegan envíos o se editan en campo), se sobrescribe. 
   Mejora: `expect` por cambio (solo si el valor actual es X / la versión es Y) y avisar de conflictos.

## B. Importantes

7. **Direccionar repeticiones por posición es frágil** (`r_miembro[3]`) si ya se retiraron filas. Mejora: direccionar por clave (`r_miembro[@member_key='…']`).
8. **`kobo_excel_update` ignora diferencias de solo espacios** (trim) y no permite forzarlas. Mejora: opción de comparación exacta.
9. **Salidas gigantes** (`kobo_get_project`/`list_projects` miles de líneas; ediciones devolvían el envío completo). Mejora: `fields`, paginación y modo resumen; derramar a archivo con puntero.
10. **Ejecuciones largas** dependen de que el cliente las mande a segundo plano (>120 s). Mejora: patrón de trabajos (`start` → `status` → `resume`), con progreso, reintentos y reanudación; planes sin tope de 500 por archivo.
11. **Exportaciones**: la URL requiere token; hubo que descargar con `curl`. Mejora: `kobo_export_data` con `localPath` que deje el archivo descargado.
12. **Caché**: lecturas posteriores a una escritura mostraron datos viejos. Mejora: invalidar caché al escribir y `skipCache` por defecto después de mutar.
13. **Borrado**: ya existe `kobo_delete_submissions_by_ids` (estado esperado, respaldo, verificación). Falta documentar el flag `KOBO_ENABLE_DELETE_TOOLS` y cómo permitir la herramienta en clientes con clasificadores de permisos.

## C. Calidad de datos que hicimos con scripts y deberían ser herramientas genéricas

14. **Detección de duplicados por clave** (ficha) con puntuación de la mejor encuesta y propuesta de fusión de adjuntos/campos vacíos.
15. **Reglas de consistencia configurables** (p. ej. `base + nuevos = total = repeticiones`, fechas futuras o marcador `1900-01-01`, DNI de relleno, campos obligatorios vacíos).
16. **Normalización de nombres** (mayúsculas, espacios, tildes, errores de tecla, nombres incompletos) con revisión del mapa antes de aplicar y sin mezclar personas.
17. **Lectura de documentos con foto** (comparar nombre/DNI/fecha con lo registrado): hoy es manual y costosa; al menos una herramienta que descargue y prepare la imagen.
18. **Reconciliación libro (Excel) ↔ Kobo**: comparar el libro con los datos vivos y generar el plan de cambios.

## D. Para publicar

19. **Pruebas**: hoy hay pruebas del XML y de copia; faltan pruebas de `apply_edit_plan`, retiro de filas, borrado por ids, restauración de validación y de los errores 5xx (servidor simulado).
20. **Documentación**: README con flujo recomendado (respaldar → vista previa → confirmar → verificar), variables de entorno, límites, seguridad de los datos personales (respaldos con DNI/teléfonos sin cifrar), versión y changelog.
21. **Idioma**: descripciones ya son ES/EN; los mensajes de ejecución solo en español → opción de idioma.
22. **Datos personales**: opción para enmascarar DNI y teléfonos en logs, reportes y respaldos.
23. **Sin datos de este proyecto en `src`** (revisado: no los hay), y `.env` con token nunca en el repositorio publicado.

## Orden sugerido
1) puntos 1, 2, 3, 4 → 2) 5, 6, 7, 8 → 3) 10, 11, 12 → 4) 19, 20 → 5) 14 a 18.

## Avance (2026-11-06, segunda parte)
Hecho y con pruebas (113 en total):
- **1** Escritura unificada: PATCH con caída automática a OpenRosa (`KOBO_WRITE_ROUTE`), circuito de 10 min, también en la edición masiva.
- **2** Errores con causa (HTTP, método, ruta, cuerpo).
- **3** Validación restaurada siempre y **aviso** de campos `calculate` dependientes (no se recalculan; falta recalcular).
- **4** Respaldos en `KOBO_BACKUP_DIR`, auditoría en edición/planes/borrado y nueva `kobo_restore_from_backup`.
- **6** Condiciones previas (`expect`) en los planes. **10 (parcial)** planes reanudables y sin tope de 500 por archivo.
Pendiente: 5 (tope 500 configurable), 7 (direccionar por clave), 8, 9, 11, 12, 13, 14-18, 20-22.

## Avance (2026-11-06, tercera parte) — 131 pruebas
- **14/15** Motor de reglas genérico (`kobo_check_rules`): vacío, patrón, relleno, fechas, duplicados y conteos, con repeticiones `[*]` y condiciones.
- **18 (parcial)** `kobo_changes_from_table`: Excel/CSV → plan verificado contra Kobo, con `expect`.
- **5** Tope por operación configurable (`KOBO_MAX_BULK_RECORDS`) con mensaje que dice qué hacer.
- **7** Direccionamiento de repeticiones por clave (`rep[@clave=X]`) en edición, planes y lectura.
- **8** `kobo_excel_update` compara de forma exacta (ya no ignora espacios sobrantes).
Pendiente: 9, 11, 12, 13, 16 (normalización de nombres como herramienta), 17, 20-22; simplificar a ~10 herramientas por intención; probar contra un Kobo real antes de publicar.

## Avance (2026-11-06, cuarta parte) — 163 pruebas
Hecho en `src`: tope universal de salida con volcado a archivo (9), `localPath` en `kobo_export_data` (11), invalidación de caché tras reenvío OpenRosa (12), documentación de `KOBO_ENABLE_DELETE_TOOLS` y nuevas variables (13, 20), herramienta `kobo_normalize_values` (16), pruebas de apply_changes avanzado y borrado por ids (19).
Pendiente: lectura de documentos con foto (17), idioma de los mensajes (21), enmascarar datos personales (22) y prueba final contra un Kobo real antes de publicar. Criterio: "simple" no significa tener menos herramientas, sino que el MCP cubra cualquier solicitud sobre Kobo y sea fácil de usar; no se recortan capacidades.

## Avance (quinta parte) — 170 pruebas
Hecho: `kobo_fetch_attachments` (17: descarga fotos y muestra lo registrado de su fila para comparar), `KOBO_MASK_PII` (22: enmascarado opcional en respuestas), idioma (21): se decide dejar solo español.
Pendiente: prueba final contra un Kobo real antes de publicar.
