# Configuraciones por cliente

## Claude Desktop

- Archivo típico en Windows: `%APPDATA%\Claude\claude_desktop_config.json`
- Ejemplo listo: [claude-desktop.config.json](/D:/MCP KOBO/examples/claude-desktop.config.json)

## Claude Code

- Configuración compartida por proyecto: `.mcp.json` en la raíz del repo
- Ejemplo listo: [claude-code.project.mcp.json](/D:/MCP KOBO/examples/claude-code.project.mcp.json)
- Si prefieres agregarlo por CLI:

```bash
claude mcp add kobotoolbox --scope project -- node D:/MCP KOBO/dist/index.js
```

Luego define `KOBO_API_TOKEN` en tu entorno o edita el bloque `env`.

## VS Code

- Archivo del workspace: `.vscode/mcp.json`
- Ejemplo listo: [vscode.mcp.json](/D:/MCP KOBO/examples/vscode.mcp.json)
- Este ejemplo usa `inputs` para que VS Code te pida el token una vez y lo guarde de forma segura.

## OpenCode

- Archivo típico del proyecto: `opencode.json`
- Ejemplo listo: [opencode.json](/D:/MCP KOBO/examples/opencode.json)

## Gemini CLI

- Archivo por usuario: `~/.gemini/settings.json`
- Archivo por proyecto: `.gemini/settings.json`
- Ejemplo listo: [gemini.settings.json](/D:/MCP KOBO/examples/gemini.settings.json)

## Trae

- No encontré documentación oficial indexada de configuración MCP para Trae al momento de esta guía.
- Dejé una plantilla genérica basada en el formato `mcpServers`: [trae.generic-mcp.json](/D:/MCP KOBO/examples/trae.generic-mcp.json)
- Úsala solo como punto de partida y verifica la ruta o nombre exacto del archivo en tu build de Trae.

## Genérico `stdio`

- Para clientes MCP que aceptan un JSON simple con `mcpServers`
- Ejemplo listo: [generic-stdio.json](/D:/MCP KOBO/examples/generic-stdio.json)
