---
name: kobo-operator-mcp
description: >
  Usa este skill para construir el servidor MCP "Kobo Operator" de PYI-SOE-LTD: un operador conversacional
  inteligente que controla KoboToolbox completamente desde lenguaje natural. Actívalo cuando el usuario pida
  construir, implementar, extender o depurar cualquier módulo del kobo-operator-mcp — incluyendo el
  Intelligence Core (intent router, disambiguation, confirmation guard, guided edit, form builder),
  el Tool Registry (24 tools en 5 dominios), el API Client, o la capa de seguridad. También actívalo
  cuando el usuario pida agregar nuevas tools Kobo, modificar flujos de confirmación, o crear formularios
  XLSForm desde lenguaje natural. NO lo uses para consultas generales sobre KoboToolbox o para crear
  formularios directamente — aquí solo se instruye la construcción del servidor MCP.
---

# Kobo Operator MCP — Skill de construcción

Este skill instruye la construcción del servidor MCP `kobo-operator-mcp`: un operador conversacional
que permite administrar KoboToolbox completo (proyectos, formularios, submissions, permisos, exportaciones
y logs) desde lenguaje natural, con inteligencia para resolver ambigüedad, pedir confirmación en
operaciones destructivas y construir formularios complejos desde descripciones o archivos.

---

## Principio fundamental

Este no es un wrapper de API. Es un **operador con juicio propio**: recibe lenguaje natural, decide
qué herramienta usar, resuelve ambigüedad antes de actuar, pide confirmación antes de destruir, y
guía al usuario cuando la operación es compleja. Cada decisión de implementación debe reforzar este
principio.

---

## Mapa del sistema

```
kobo-operator-mcp/
├── SKILL.md                          ← estás aquí
├── references/
│   ├── 00-architecture.md            ← estructura de archivos + stack + contratos inter-módulo
│   ├── 01-intelligence-core.md       ← los 5 módulos inteligentes (leer primero al construir core/)
│   ├── 02-tool-registry.md           ← spec de las 24 tools (leer al construir tools/)
│   ├── 03-api-client.md              ← endpoints Kobo + auth + retry (leer al construir api/)
│   ├── 04-form-builder.md            ← pipeline NL→XLSForm (leer al construir formBuilder/)
│   └── 05-safety-patterns.md         ← confirmación, desambiguación, errores (leer antes de ops destructivas)
```

---

## Orden de implementación

Sigue este orden estrictamente — cada paso depende del anterior:

### Fase 1 — Cimientos (sin esto nada funciona)
1. Leer `references/00-architecture.md` completo antes de escribir una sola línea
2. Crear `package.json`, `tsconfig.json`, `.env.example`
3. Implementar `src/api/client.ts` (Kobo API Client con auth + retry)
4. Implementar `src/api/projects.api.ts` y `src/api/submissions.api.ts`
5. Implementar `src/server.ts` con el McpServer base y registro vacío de tools

### Fase 2 — Tools de submissions (el caso de uso más frecuente)
6. Implementar `src/tools/submissions/kobo_search_submissions.ts`
7. Implementar `src/tools/submissions/kobo_get_submission.ts`
8. Implementar `src/tools/submissions/kobo_edit_submission.ts`
9. Implementar `src/core/confirmationGuard.ts` ← ANTES de delete
10. Implementar `src/tools/submissions/kobo_delete_submission.ts`

### Fase 3 — Inteligencia básica
11. Implementar `src/core/disambiguationEngine.ts`
12. Implementar `src/core/contextManager.ts`
13. Implementar `src/tools/submissions/kobo_bulk_edit.ts`
14. Implementar `src/tools/submissions/kobo_bulk_delete.ts`

### Fase 4 — Proyectos y exportaciones
15. Implementar todas las tools en `src/tools/projects/`
16. Implementar todas las tools en `src/tools/exports/`
17. Implementar `src/api/exports.api.ts`

### Fase 5 — Motor de formularios (la joya del sistema)
18. Leer `references/04-form-builder.md` completo
19. Implementar `src/formBuilder/` en el orden indicado en ese archivo
20. Implementar `src/tools/forms/kobo_create_form_nl.ts`
21. Implementar `src/tools/forms/kobo_create_form_file.ts`
22. Implementar deploy + redeploy + validate

### Fase 6 — Permisos, logs y refinamiento
23. Implementar `src/tools/permissions/` y `src/api/permissions.api.ts`
24. Implementar `src/tools/logs/` y `src/api/logs.api.ts`
25. Implementar `src/core/guidedEditWizard.ts`
26. Implementar `src/core/responseFormatter.ts`

---

## Reglas de implementación que aplican a TODO el sistema

### Contrato de respuesta universal
Cada tool DEBE retornar exactamente este shape — nunca lanzar directamente al usuario:

```typescript
interface KoboToolResult {
  success: boolean
  data?: unknown                    // payload de la API o resultado procesado
  message: string                   // texto en español para Claude/usuario
  requiresConfirmation?: {
    action: string                  // descripción legible de lo que se va a hacer
    destructive: boolean
    affectedCount?: number
    token: string                   // token único para que confirmationGuard valide
  }
  candidates?: Array<{              // cuando hay ambigüedad en búsqueda
    id: string
    label: string
    score: number
    preview: Record<string, string> // 3-4 campos clave del registro
  }>
  nextStep?: string                 // instrucción para el siguiente turno de conversación
}
```

### Nomenclatura
- Archivos: `kebab-case.ts`
- Funciones/variables: `camelCase`
- Types/Interfaces: `PascalCase`
- Nombres de tools MCP: `snake_case` (ej: `kobo_search_submissions`)
- Todos los mensajes hacia el usuario: **en español**

### Seguridad primero
Nunca ejecutar una operación que modifique o elimine datos sin pasar primero por `confirmationGuard`.
Ver `references/05-safety-patterns.md` para el flujo completo.

### Sin datos hardcodeados
Ningún módulo puede asumir nombres de proyectos, UIDs, campos o valores. Todo debe obtenerse
dinámicamente del API o del contexto de la conversación.

---

## Cuándo leer cada reference

| Situación | Leer |
|-----------|------|
| Antes de crear cualquier archivo | `00-architecture.md` |
| Construyendo `src/core/` | `01-intelligence-core.md` |
| Construyendo `src/tools/` | `02-tool-registry.md` |
| Construyendo `src/api/` | `03-api-client.md` |
| Construyendo `src/formBuilder/` | `04-form-builder.md` |
| Cualquier op que modifique/elimine datos | `05-safety-patterns.md` |

---

## Señales de que algo está mal

- Una tool lanza una excepción directamente al usuario → debe retornar `{ success: false, message: "..." }`
- Una tool ejecuta delete/bulk sin pasar por confirmationGuard → error de diseño grave
- Un módulo asume el UID de un proyecto hardcodeado → rompe el principio de no hardcodear
- Un mensaje al usuario está en inglés → todos los mensajes van en español
- Una tool retorna los datos crudos del API de Kobo sin formatear → debe pasar por `responseFormatter`
