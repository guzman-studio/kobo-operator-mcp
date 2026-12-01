# 05 · Safety Patterns

Este archivo define exactamente cómo deben comportarse los flujos de seguridad del sistema.
Leer antes de implementar cualquier operación que modifique o elimine datos.

---

## Principio de seguridad del sistema

**No es posible eliminar ni modificar datos de forma accidental conversando con este operador.**

Todo flujo destructivo requiere al menos dos turnos de conversación: uno para solicitar y uno para
confirmar. El sistema nunca interpreta "sí" o "ok" de un contexto anterior como confirmación de una
operación nueva.

---

## Flujo de confirmación — implementación exacta

### Turno 1: la tool detecta que la operación es destructiva

La tool construye el objeto `requiresConfirmation` y lo retorna SIN ejecutar la operación:

```
{
  success: false,
  requiresConfirmation: {
    action: "Eliminar 47 registros del proyecto 'Encuesta Nutrición Q1' enviados antes del 15 de enero",
    destructive: true,
    affectedCount: 47,
    token: "a3f8b2c1-d4e5-6789-abcd-ef0123456789"
  },
  message: "Estoy a punto de eliminar 47 registros permanentemente. Esta acción no puede deshacerse.\n\n¿Confirmas que deseas eliminar estos 47 registros?"
}
```

**Claude presenta el mensaje al usuario y espera respuesta.**

### Turno 2: el usuario confirma

El usuario dice "sí", "confirmo", "adelante", "elimina", "hazlo", "ok" o equivalente.

**Claude llama la misma tool con el token:**
```
kobo_bulk_delete({
  projectUid: "...",
  filter: { ... },
  confirmationToken: "a3f8b2c1-d4e5-6789-abcd-ef0123456789"
})
```

### Turno 2 alternativo: el usuario cancela

El usuario dice "no", "cancela", "espera", "mejor no" o equivalente.

**La tool no necesita hacer nada** — simplemente no se llama con el token. El token expira en 5 minutos.
Claude responde: "Operación cancelada. Los registros no fueron modificados."

### Validación del token al recibirse

```
1. ¿Existe el token en contextManager? Si no → error "Token de confirmación inválido o expirado"
2. ¿Expiró? (Date.now() > expiresAt) → error "El tiempo para confirmar expiró. Solicita la operación nuevamente."
3. ¿Coincide el toolName? Si no → error de seguridad, limpiar token
4. ¿Coinciden los params? Si no → error "Los parámetros cambiaron. Confirma nuevamente."
5. Todas las verificaciones pasaron → ejecutar la operación y limpiar el token
```

**Crítico:** Después de usar un token (exitoso o fallido), eliminarlo inmediatamente del contextManager.
Un token solo puede usarse una vez.

---

## Mensajes de confirmación por tipo de operación

### Eliminar un registro
```
"Estoy a punto de eliminar permanentemente el siguiente registro:
  - Nombre: María García López
  - Fecha de envío: 14 de enero de 2025
  - Enviado por: encuestador_norte

Esta acción no puede deshacerse. ¿Confirmas la eliminación?"
```

### Eliminar múltiples registros (bulk delete)
```
"Estoy a punto de eliminar permanentemente 47 registros del proyecto 'Encuesta Nutrición Q1'.

Muestra de los primeros 3 registros que se eliminarán:
  1. María García López — 14 ene 2025
  2. Juan Pérez Molina — 15 ene 2025
  3. Ana Rodríguez Soto — 15 ene 2025
  ... y 44 más.

Esta acción no puede deshacerse. ¿Confirmas la eliminación de los 47 registros?"
```

### Editar múltiples registros (bulk edit)
```
"Estoy a punto de actualizar el campo 'Estado' a 'Verificado' en 23 registros del proyecto 'Hogares 2025'.

Valor actual: 'Pendiente'
Nuevo valor: 'Verificado'
Registros afectados: 23

¿Confirmas este cambio masivo?"
```

### Archivar proyecto
```
"Estoy a punto de archivar el proyecto 'Encuesta Nutrición Q1'.

Al archivarlo:
  - El formulario dejará de aceptar nuevos envíos
  - Los 847 registros existentes se conservarán
  - Podrás reactivarlo en cualquier momento

¿Confirmas el archivado?"
```

### Transferir propiedad
```
"Estoy a punto de transferir la propiedad del proyecto 'Encuesta Nutrición Q1' al usuario 'jmolina_admin'.

ATENCIÓN: Esta es una operación irreversible. Una vez transferido, perderás el control de propietario
y solo podrás acceder al proyecto si jmolina_admin te otorga permisos.

¿Confirmas la transferencia?"
```

---

## Flujo de desambiguación — implementación exacta

### Escenario 1: búsqueda con múltiples candidatos

**Turno 1:** Usuario dice "busca el registro de María"

La tool retorna:
```
{
  success: true,
  candidates: [
    { id: "123", label: "María García López", score: 0.91,
      preview: { fecha: "14 ene 2025", enviado_por: "encuestador_norte", region: "Norte" } },
    { id: "456", label: "María Pérez Soto", score: 0.78,
      preview: { fecha: "10 ene 2025", enviado_por: "encuestador_sur", region: "Sur" } },
    { id: "789", label: "María Rodríguez", score: 0.65,
      preview: { fecha: "8 ene 2025", enviado_por: "encuestador_este", region: "Este" } }
  ],
  message: "Encontré 3 registros que podrían coincidir:\n\n1. María García López — 14 ene 2025 (Norte)\n2. María Pérez Soto — 10 ene 2025 (Sur)\n3. María Rodríguez — 8 ene 2025 (Este)\n\n¿Cuál es el registro que buscas? Puedes decir el número o describir más detalles."
}
```

**Turno 2:** Usuario dice "el primero" o "la del Norte" o "María García"

Claude llama `kobo_get_submission({ submissionId: "123", projectUid: "..." })`

**El contextManager guarda `lastSearchResults`** para que Claude pueda resolver "el segundo" en
el siguiente turno sin volver a buscar.

### Escenario 2: proyecto no especificado

**Turno 1:** Usuario dice "muéstrame los registros de salud"

La tool detecta que no hay `projectUid` en los parámetros. Llama `listProjects()` y filtra con
fuse.js sobre el nombre. Si hay más de un proyecto con "salud":

```
{
  candidates: [
    { id: "uid1", label: "Encuesta de Salud Materna 2024", score: 0.88, preview: { submissions: 234 } },
    { id: "uid2", label: "Vigilancia Salud Infantil Q1", score: 0.72, preview: { submissions: 89 } }
  ],
  message: "Encontré 2 proyectos relacionados con salud:\n\n1. Encuesta de Salud Materna 2024 (234 registros)\n2. Vigilancia Salud Infantil Q1 (89 registros)\n\n¿De cuál quieres ver los registros?"
}
```

---

## Errores que deben ser silenciosos para el usuario

Estos errores NO se muestran con detalles técnicos al usuario — usar `responseFormatter` para
traducirlos:

| Error interno | Mensaje al usuario |
|---------------|-------------------|
| `AxiosError 401` | "Tu token de acceso a Kobo no es válido o expiró. Verifica la variable KOBO_TOKEN." |
| `AxiosError 403` | "No tienes permisos suficientes para esta operación en el proyecto indicado." |
| `AxiosError 404` | "No se encontró el recurso. Verifica que el proyecto exista y esté accesible." |
| `AxiosError 429` | "Kobo está limitando las solicitudes. Esperando [X] segundos antes de reintentar." |
| `AxiosError 500+` | "El servidor de KoboToolbox está experimentando problemas. Intenta en unos minutos." |
| `ValidationError en XLSForm` | Lista de errores en lenguaje simple sin stack trace |
| `fuse.js no encuentra matches` | "No encontré registros que coincidan con tu búsqueda. Prueba con otros términos." |
| `Token confirmación expirado` | "El tiempo para confirmar expiró. Pide la operación nuevamente si deseas continuar." |

**Nunca mostrar:** stack traces, UIDs internos (a menos que se pidan), nombres de variables,
rutas de archivos del servidor, ni mensajes en inglés.

---

## Operaciones que NUNCA requieren confirmación

Para mantener la fluidez conversacional, estas operaciones son seguras y se ejecutan directamente:

- `kobo_list_projects` — solo lectura
- `kobo_get_submission` — solo lectura
- `kobo_search_submissions` — solo lectura
- `kobo_list_permissions` — solo lectura
- `kobo_get_project_logs` — solo lectura
- `kobo_get_account_logs` — solo lectura
- `kobo_create_project` — no es destructivo
- `kobo_clone_project` — no afecta datos existentes
- `kobo_deploy_form` — activa un formulario, no destruye
- `kobo_get_sync_url` — solo lectura
- `kobo_export_data` — solo lectura
- `kobo_validate_xlsform` — solo lectura
- `kobo_grant_permission` — agrega acceso, no lo quita
- `kobo_edit_submission` cuando afecta ≤ 5 campos y el usuario los especificó claramente

---

## Operaciones que requieren confirmación siempre

Sin excepción, sin `skipConfirmation: true` posible:

- `kobo_delete_submission`
- `kobo_bulk_delete`
- `kobo_transfer_ownership`
- `kobo_archive_project` (solo para archivar, no para desarchivar)

---

## Operaciones con confirmación configurable

Requieren confirmación por defecto pero pueden omitirse si `skipConfirmation: true`
es pasado explícitamente por Claude cuando el contexto lo hace seguro:

- `kobo_bulk_edit` — cuando afecta ≤ 5 registros y los cambios son claros
- `kobo_revoke_permission` — cuando el usuario pidió revocar explícitamente un permiso específico
- `kobo_edit_submission` — cuando hay cambios en ≤ 3 campos y el usuario los especificó

---

## Límites de seguridad del sistema

Estos límites no son configurables — están en el código para prevenir accidentes:

- **Máximo 500 registros** en una operación bulk (si el filtro produce más, pedir confirmación
  adicional con el mensaje "Esta operación afectaría más de 500 registros. Por seguridad, necesito
  confirmación especial.")
- **Máximo 3 reintentos** en operaciones de escritura (no hacer retry en mutaciones fallidas sin
  verificar el estado primero)
- **Token de confirmación TTL:** 5 minutos (no configurable, por seguridad)
- **Sesión de edición guiada TTL:** 30 minutos de inactividad

---

## Checklist de implementación para cada nueva tool

Antes de dar por terminada cualquier tool, verificar:

- [ ] Retorna siempre `KoboToolResult` — nunca lanza excepciones al usuario
- [ ] Mensajes al usuario están en español
- [ ] Operaciones destructivas pasan por `confirmationGuard`
- [ ] Búsquedas ambiguas pasan por `disambiguationEngine`
- [ ] Errores de API pasan por `responseFormatter.formatError()`
- [ ] No hay UIDs, nombres de campo o valores hardcodeados
- [ ] El handler está registrado en `server.ts`
- [ ] El type del input schema está validado (no confiar en que Claude mande siempre los tipos correctos)
