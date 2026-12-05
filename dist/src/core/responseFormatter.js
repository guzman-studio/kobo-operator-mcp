import { humanizeFieldName, isMetadataField } from "../utils/fieldNormalizer.js";
function formatTable(headers, rows) {
    const head = `| ${headers.join(" | ")} |`;
    const separator = `| ${headers.map(() => "---").join(" | ")} |`;
    const body = rows.map((row) => `| ${row.join(" | ")} |`).join("\n");
    return [head, separator, body].filter(Boolean).join("\n");
}
function summarizePreview(preview) {
    return Object.entries(preview)
        .map(([key, value]) => `${key}: ${value}`)
        .join(", ");
}
export class ResponseFormatter {
    formatProjects(projects) {
        if (projects.length === 0) {
            return "No encontré proyectos que coincidan con tu búsqueda.";
        }
        return [
            "Proyectos disponibles:",
            "",
            formatTable(["Nombre", "Estado", "Envíos", "Última actualización"], projects.map((project) => [
                project.name,
                project.status === "archived" ? "Archivado" : "Activo",
                String(project.deployment__submission_count ?? 0),
                project.date_modified ?? project.date_created ?? "—",
            ])),
        ].join("\n");
    }
    formatSubmission(submission) {
        const lines = Object.entries(submission)
            .filter(([key, value]) => !isMetadataField(key) && value !== null && value !== "")
            .map(([key, value]) => `- ${humanizeFieldName(key)}: ${String(value)}`);
        if (lines.length === 0) {
            return `Registro ${submission._id}: no hay campos visibles con valor.`;
        }
        return [`Registro ${submission._id}:`, ...lines].join("\n");
    }
    formatCandidates(candidates) {
        return candidates
            .map((candidate, index) => {
            const preview = summarizePreview(candidate.preview);
            return `${index + 1}. ${candidate.label}${preview ? ` — ${preview}` : ""}`;
        })
            .join("\n");
    }
    formatBulkResult(action, successCount, failedCount, failures = []) {
        const lines = [
            `Se pudo ${action} ${successCount} registro(s) correctamente.`,
            `Fallaron ${failedCount} operación(es).`,
        ];
        if (failures.length > 0) {
            lines.push("", ...failures.slice(0, 5).map((failure) => `- ${failure}`));
        }
        return lines.join("\n");
    }
    formatPermissions(assignments) {
        if (assignments.length === 0) {
            return "No encontré permisos asignados en este proyecto.";
        }
        return [
            "Permisos del proyecto:",
            "",
            formatTable(["Usuario", "Permiso", "Restricciones"], assignments.map((assignment) => [
                String(assignment.username ?? assignment.user ?? "—"),
                String(assignment.permission ?? "—"),
                assignment.partial_permissions?.length ? "Sí" : "No",
            ])),
        ].join("\n");
    }
    formatLogs(entries) {
        if (entries.length === 0) {
            return "No encontré actividad para el criterio indicado.";
        }
        return entries
            .map((entry) => `- ${entry.date_created ?? "sin fecha"} · ${entry.action}${entry.actor ? ` · ${entry.actor}` : ""}`)
            .join("\n");
    }
    formatExport(exportSetting) {
        return [
            `Exportación '${exportSetting.name}'`,
            `- Formato: ${exportSetting.export_type}`,
            `- Estado: ${exportSetting.status ?? "desconocido"}`,
            exportSetting.download_url ? `- Descarga: ${exportSetting.download_url}` : "",
        ]
            .filter(Boolean)
            .join("\n");
    }
    formatSchema(schema) {
        return [
            `Esquema del proyecto '${schema.projectName}'`,
            `- Preguntas: ${schema.metadata.totalQuestions}`,
            `- Grupos: ${schema.groups.length}`,
            `- Repeticiones: ${schema.repeats.length}`,
            "",
            ...schema.fields.slice(0, 20).map((field) => {
                const optionPreview = field.options && field.options.length > 0
                    ? ` [${field.options.map((option) => option.label).join(", ")}]`
                    : "";
                return `- ${field.label} (${field.name}) · ${field.type}${optionPreview}`;
            }),
        ].join("\n");
    }
    formatArtifacts(artifacts) {
        return artifacts
            .map((artifact) => artifact.kind === "url"
            ? `- ${artifact.name}: ${artifact.url}`
            : `- ${artifact.name}: archivo inline (${artifact.mimeType})`)
            .join("\n");
    }
    formatError(error) {
        if (this.isApiError(error)) {
            return error.userMessage;
        }
        if (error instanceof Error) {
            return error.message;
        }
        return "Ocurrió un error inesperado al procesar la solicitud.";
    }
    isApiError(error) {
        return typeof error === "object" && error !== null && "userMessage" in error;
    }
}
//# sourceMappingURL=responseFormatter.js.map