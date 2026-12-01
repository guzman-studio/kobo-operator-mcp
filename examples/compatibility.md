# Compatibilidad MCP

## Transporte soportado en V1

- `stdio`: soportado oficialmente
- HTTP / Streamable HTTP: no incluido en V1

## Clientes objetivo

### Claude Desktop

- Funciona con la configuración de [claude-desktop.config.json](D:/MCP%20KOBO/examples/claude-desktop.config.json)
- Recomendado para flujos de confirmación y uso conversacional general

### Claude Code

- Funciona con [claude-code.project.mcp.json](D:/MCP%20KOBO/examples/claude-code.project.mcp.json)
- Pensado para `.mcp.json` en la raíz del proyecto o para `claude mcp add`

### VS Code

- Funciona con [vscode.mcp.json](D:/MCP%20KOBO/examples/vscode.mcp.json)
- Útil para revisar schema, exportaciones y administración desde el editor

### OpenCode

- Funciona con [opencode.json](D:/MCP%20KOBO/examples/opencode.json)
- Usa `mcp` con `type: "local"` y `command` como arreglo

### Gemini CLI

- Funciona con [gemini.settings.json](D:/MCP%20KOBO/examples/gemini.settings.json)
- Pensado para `~/.gemini/settings.json` o `.gemini/settings.json`

### Trae

- Dejé [trae.generic-mcp.json](D:/MCP%20KOBO/examples/trae.generic-mcp.json) como plantilla genérica
- No pude verificar documentación oficial indexada para su formato/ruta exacta

### Clientes MCP `stdio` genéricos

- OpenCode
- OpenClaw
- TREAE
- Eigent
- otros clientes que permitan:
  - ejecutar un comando local,
  - pasar `env`,
  - leer/escribir JSON-RPC por `stdin/stdout`

## Limitaciones conocidas de V1

- No incluye OAuth ni multiusuario
- No incluye HTTP remoto
- `kobo_export_repeat_groups` conserva `groupName` como naming lógico; la exportación sigue siendo a nivel de proyecto completo
- La metadata MCP es bilingüe, pero el contenido al usuario final sale en español
- `kobo_healthcheck` y otras futuras tools de infraestructura quedan ocultas por defecto; se reactivan con `KOBO_ENABLE_LEGACY_TOOLS=true`
