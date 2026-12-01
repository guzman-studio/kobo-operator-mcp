# 00 · Arquitectura completa

## Stack tecnológico

| Pieza | Paquete | Razón |
|-------|---------|-------|
| Runtime | Node.js 20+ | LTS estable |
| Lenguaje | TypeScript 5.x strict | Tipos estrictos reducen bugs en contratos de API |
| MCP SDK | `@modelcontextprotocol/sdk` | Protocolo oficial |
| HTTP | `axios` | Interceptors para retry y auth |
| Fuzzy search | `fuse.js` | Desambiguación de registros por nombre/texto |
| Lectura Excel | `xlsx` (SheetJS) | Parseo de XLSForms existentes |
| Lectura Word | `mammoth` | Extracción de estructura de formularios en .docx |
| Escritura Excel | `xlsx` (modo write) | Serializar XLSForm JSON → .xlsx para subir a Kobo |
| Entorno | `dotenv` | Variables de entorno |
| Tests | `vitest` | Rápido, compatible con ES modules |

---

## Estructura de archivos completa

```
kobo-operator-mcp/
├── package.json
├── tsconfig.json
├── .env.example
│
└── src/
    ├── index.ts                       # Entry point: carga .env, instancia y arranca server.ts
    ├── server.ts                      # McpServer: registra todas las tools del registry
    │
    ├── core/                          # Capa de inteligencia — ver 01-intelligence-core.md
    │   ├── intentRouter.ts
    │   ├── disambiguationEngine.ts
    │   ├── confirmationGuard.ts
    │   ├── guidedEditWizard.ts
    │   ├── contextManager.ts
    │   └── responseFormatter.ts
    │
    ├── formBuilder/                   # Motor de construcción de formularios — ver 04-form-builder.md
    │   ├── nlFormBuilder.ts
    │   ├── excelParser.ts
    │   ├── wordParser.ts
    │   ├── xlsformValidator.ts
    │   ├── logicBuilder.ts
    │   ├── questionTypeMapper.ts
    │   └── xlsformSerializer.ts
    │
    ├── api/                           # Clientes del REST API de Kobo — ver 03-api-client.md
    │   ├── client.ts
    │   ├── projects.api.ts
    │   ├── submissions.api.ts
    │   ├── forms.api.ts
    │   ├── permissions.api.ts
    │   ├── exports.api.ts
    │   └── logs.api.ts
    │
    ├── tools/                         # Tool registry — ver 02-tool-registry.md
    │   ├── projects/
    │   │   ├── kobo_list_projects.ts
    │   │   ├── kobo_create_project.ts
    │   │   ├── kobo_archive_project.ts
    │   │   ├── kobo_clone_project.ts
    │   │   └── kobo_transfer_ownership.ts
    │   ├── forms/
    │   │   ├── kobo_create_form_nl.ts
    │   │   ├── kobo_create_form_file.ts
    │   │   ├── kobo_deploy_form.ts
    │   │   ├── kobo_redeploy_form.ts
    │   │   └── kobo_validate_xlsform.ts
    │   ├── submissions/
    │   │   ├── kobo_search_submissions.ts
    │   │   ├── kobo_get_submission.ts
    │   │   ├── kobo_edit_submission.ts
    │   │   ├── kobo_bulk_edit.ts
    │   │   ├── kobo_delete_submission.ts
    │   │   └── kobo_bulk_delete.ts
    │   ├── permissions/
    │   │   ├── kobo_list_permissions.ts
    │   │   ├── kobo_grant_permission.ts
    │   │   ├── kobo_revoke_permission.ts
    │   │   └── kobo_copy_team.ts
    │   ├── exports/
    │   │   ├── kobo_export_data.ts
    │   │   ├── kobo_get_sync_url.ts
    │   │   └── kobo_export_repeat_groups.ts
    │   └── logs/
    │       ├── kobo_get_project_logs.ts
    │       └── kobo_get_account_logs.ts
    │
    └── utils/
        ├── fuzzySearch.ts
        ├── fieldNormalizer.ts
        └── safetyChecks.ts
```

---

## Contratos inter-módulo

### Flujo de una tool típica (lectura/búsqueda)

```
Claude llama tool
  → tool llama api/*.api.ts
    → api llama client.ts (auth, retry)
      → KoboToolbox REST API
    ← respuesta cruda JSON
  ← api retorna datos tipados
  → tool llama responseFormatter.format(data)
← tool retorna KoboToolResult { success, data, message }
← Claude presenta message al usuario
```

### Flujo de una tool destructiva (edit/delete/bulk)

```
Claude llama tool con parámetros
  → tool construye preview de la operación
  → tool llama confirmationGuard.check(context)
    ← si no hay token de confirmación previo:
      ← retorna KoboToolResult { requiresConfirmation: { ... } }
      ← Claude muestra el resumen y pregunta "¿Confirmas?"
      → usuario dice "sí" / "confirmo" / "adelante"
      → Claude llama la misma tool con confirmationToken
    ← si hay token válido y no expirado:
      → tool ejecuta la operación en el API
      ← retorna KoboToolResult { success: true, message: "X registros eliminados" }
```

### Flujo de búsqueda ambigua

```
Usuario: "busca el registro de la señora que vino el martes"
  → kobo_search_submissions con query vaga
    → disambiguationEngine.resolve(query, submissions)
      → fuse.js con campos nombre, fecha, región
      ← array de candidatos con score
    ← si score máximo < 0.85 O hay empate:
      ← KoboToolResult { candidates: [...], message: "Encontré 3 posibles registros..." }
      ← Claude presenta candidatos numerados
      → usuario: "el segundo"
      → Claude llama kobo_get_submission con el id del segundo
```

---

## Variables de entorno requeridas

```bash
# .env.example
KOBO_API_URL=https://kf.kobotoolbox.org         # URL base del servidor Kobo
KOBO_TOKEN=your_api_token_here                   # Token de autenticación (Account Settings)
KOBO_DEFAULT_PROJECT_UID=                        # Opcional: UID del proyecto por defecto
KOBO_REQUEST_TIMEOUT_MS=30000                    # Timeout de requests (default 30s)
KOBO_MAX_RETRIES=3                               # Reintentos en error 5xx
KOBO_CACHE_TTL_SECONDS=60                        # TTL del cache de respuestas GET
```

---

## tsconfig.json requerido

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "Node16",
    "moduleResolution": "Node16",
    "outDir": "./dist",
    "rootDir": "./src",
    "strict": true,
    "esModuleInterop": true,
    "resolveJsonModule": true,
    "declaration": true
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist"]
}
```

---

## server.ts — patrón de registro de tools

`server.ts` crea el `McpServer`, importa todas las tools del registry y las registra. Cada tool
exporta un objeto `{ name, description, inputSchema, handler }`. El server itera el array y llama
`server.tool(name, description, inputSchema, handler)` para cada una.

El `handler` de cada tool recibe `(params, context)` y SIEMPRE retorna el shape `KoboToolResult`
serializado como `{ content: [{ type: "text", text: JSON.stringify(result) }] }`.

---

## index.ts — arranque

Lee `.env`, instancia `KoboApiClient` con las variables de entorno, crea el `McpServer`, lo pasa
a las factories de tools que lo necesiten (principalmente las que usan `contextManager`), y llama
`server.connect(new StdioServerTransport())`.
