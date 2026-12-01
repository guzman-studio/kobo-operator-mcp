#!/usr/bin/env node
// PreToolUse: segunda barrera para las herramientas de Kobo que escriben en bloque o son destructivas.
// Obliga a pedir confirmación al usuario (permissionDecision "ask"), aunque exista una regla "allow".
// No cubre kobo_edit_submission a propósito: el usuario la tiene permitida en settings.local.json.
// Si algo falla, no decide nada (el flujo normal de permisos sigue igual).

const GUARDED = new Set([
  "kobo_apply_changes",
  "kobo_bulk_clean",
  "kobo_bulk_create",
  "kobo_bulk_delete",
  "kobo_bulk_edit",
  "kobo_bulk_standardize",
  "kobo_bulk_upsert",
  "kobo_delete_submission",
  "kobo_delete_submissions_by_ids",
  "kobo_restore_from_backup",
  "kobo_normalize_values",
  "kobo_quality_apply",
  "kobo_excel_update",
  "kobo_copy_between_submissions",
  "kobo_upsert_submission",
  "kobo_replace_form",
  "kobo_redeploy_form",
  "kobo_deploy_form",
  "kobo_archive_project",
  "kobo_transfer_ownership",
  "kobo_grant_permission",
  "kobo_revoke_permission",
  "kobo_update_sharing_settings",
  "kobo_copy_team",
]);

let raw = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  raw += chunk;
});
process.stdin.on("end", () => {
  try {
    const input = JSON.parse(raw || "{}");
    const name = String(input.tool_name ?? "");
    const match = /^mcp__[^_]+(?:_[^_]+)*__(kobo_[a-z0-9_]+)$/u.exec(name);
    const tool = match?.[1];
    if (!tool || !GUARDED.has(tool)) {
      return;
    }
    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: "PreToolUse",
          permissionDecision: "ask",
          permissionDecisionReason: `${tool} escribe o borra datos en Kobo. Confirma el alcance (proyecto, cantidad de envíos, respaldo hecho) antes de ejecutar.`,
        },
      }),
    );
  } catch {
    // Sin decisión: se aplican los permisos normales.
  }
});
