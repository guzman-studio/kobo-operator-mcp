# MCP Kobo — reglas del proyecto

- Operar Kobo (buscar, cruzar, exportar, editar): usar el skill **`kobo-operar`** (`.claude/skills/kobo-operar/`).
  Trae UID de formularios, rutas de campos, reglas de datos y el protocolo de escritura.
- Responder en español, corto y directo; tabla con ✅/❌ al comparar fichas; decir al final qué no se verificó.
- Datos grandes: exportar a CSV (`kobo_export_data` + `localPath` en el scratchpad) y analizar con código.
- Escribir solo por el MCP, con respaldo; primera vez con una función nueva, un solo envío. No ejecutar
  escrituras en Kobo real sin confirmación del usuario.
- Modificar `src/` del MCP está autorizado si falla algo, pero: cambios universales (nada de campos del proyecto),
  avisar qué se tocó, correr `npx tsc --noEmit` + `npm test` + `npm run build`, anotar en `CHANGELOG.md` y pedir `/mcp`.
- `SKILL.md` de la raíz es para **construir** el MCP, no para operarlo.
- `trabajos/` son datos del usuario (no se publica ni se versiona); `.env` tiene el token: no leerlo ni mostrarlo.
