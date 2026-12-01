import type {
  BulkFileAnalysis,
  BulkColumnMapping,
  CandidateItem,
  DataDictionaryEntry,
  DuplicateSubmissionGroup,
  KoboApiError,
  KoboDeploymentSummary,
  KoboEffectivePermissions,
  KoboExportSetting,
  KoboLiveLinks,
  KoboLogEntry,
  KoboPermissionAssignment,
  KoboProject,
  KoboSubmission,
  KoboToolArtifact,
  ProjectFieldSchema,
  ProjectSchema,
  ReviewQueueItem,
  SubmissionUpsertResult,
} from "../types.js";
import { humanizeFieldName, isMetadataField } from "../utils/fieldNormalizer.js";

function formatTable(headers: string[], rows: string[][]): string {
  const head = `| ${headers.join(" | ")} |`;
  const separator = `| ${headers.map(() => "---").join(" | ")} |`;
  const body = rows.map((row) => `| ${row.join(" | ")} |`).join("\n");
  return [head, separator, body].filter(Boolean).join("\n");
}

function summarizePreview(preview: Record<string, string>): string {
  return Object.entries(preview)
    .map(([key, value]) => `${key}: ${value}`)
    .join(", ");
}

function compactUrl(url: string | undefined): string {
  return url ?? "—";
}

export class ResponseFormatter {
  public formatProjects(projects: KoboProject[]): string {
    if (projects.length === 0) {
      return "No encontré proyectos que coincidan con tu búsqueda.";
    }

    return [
      "Proyectos disponibles:",
      "",
      formatTable(
        ["Nombre", "Estado", "Envíos", "Última actualización"],
        projects.map((project) => [
          project.name,
          project.status === "archived" ? "Archivado" : project.deployment__active ? "Desplegado" : "Borrador",
          String(project.deployment__submission_count ?? 0),
          project.date_modified ?? project.date_created ?? "—",
        ]),
      ),
    ].join("\n");
  }

  public formatProject(project: KoboProject): string {
    const tags = typeof project.tag_string === "string" && project.tag_string.trim()
      ? `- Etiquetas: ${project.tag_string}`
      : "";

    return [
      `Proyecto '${project.name}'`,
      `- UID: ${project.uid}`,
      `- Estado: ${project.status === "archived" ? "Archivado" : project.deployment__active ? "Desplegado" : project.status}`,
      `- Propietario: ${project.owner__username ?? project.owner ?? "desconocido"}`,
      `- Envíos: ${project.deployment__submission_count ?? 0}`,
      `- Despliegue activo: ${project.deployment__active ? "sí" : "no"}`,
      project.settings?.description ? `- Descripción: ${project.settings.description}` : "",
      tags,
      `- Última actualización: ${project.date_modified ?? project.date_created ?? "—"}`,
    ]
      .filter(Boolean)
      .join("\n");
  }

  public formatSubmission(submission: KoboSubmission): string {
    const lines = Object.entries(submission)
      .filter(([key, value]) => !isMetadataField(key) && value !== null && value !== "")
      .map(([key, value]) => `- ${humanizeFieldName(key)}: ${String(value)}`);

    if (lines.length === 0) {
      return `Registro ${submission._id}: no hay campos visibles con valor.`;
    }

    return [`Registro ${submission._id}:`, ...lines].join("\n");
  }

  public formatCandidates(candidates: CandidateItem[]): string {
    return candidates
      .map((candidate, index) => {
        const preview = summarizePreview(candidate.preview);
        return `${index + 1}. ${candidate.label}${preview ? ` — ${preview}` : ""}`;
      })
      .join("\n");
  }

  public formatBulkResult(
    action: "actualizar" | "eliminar" | "revocar" | "crear",
    successCount: number,
    failedCount: number,
    failures: string[] = [],
  ): string {
    const lines = [
      `Se pudo ${action} ${successCount} registro(s) correctamente.`,
      `Fallaron ${failedCount} operación(es).`,
    ];

    if (failures.length > 0) {
      lines.push("", ...failures.slice(0, 5).map((failure) => `- ${failure}`));
    }

    return lines.join("\n");
  }

  public formatBulkAnalysis(analysis: BulkFileAnalysis, mode: "preview" | "validate"): string {
    const lines = [
      `${mode === "preview" ? "Vista previa" : "Validación"} del archivo '${analysis.fileName}'`,
      `- Formato: ${analysis.sourceFormat.toUpperCase()}`,
      `- Filas: ${analysis.totalRows}`,
      `- Columnas: ${analysis.totalColumns}`,
      `- Columnas reconocidas: ${analysis.mappedColumns.length}`,
      `- Columnas desconocidas: ${analysis.unknownColumns.length}`,
      `- Errores: ${analysis.errors.length}`,
      `- Advertencias: ${analysis.warnings.length}`,
    ];

    if (analysis.unknownColumns.length > 0) {
      lines.push(`- Desconocidas: ${analysis.unknownColumns.join(", ")}`);
    }

    if (analysis.missingRequiredFields.length > 0) {
      lines.push(`- Faltan obligatorios: ${analysis.missingRequiredFields.join(", ")}`);
    }

    if (analysis.sample.length > 0) {
      lines.push("", "Muestra de filas mapeadas:");
      for (const sample of analysis.sample) {
        const preview = Object.entries(sample)
          .slice(0, 4)
          .map(([key, value]) => `${key}: ${String(value)}`)
          .join(", ");
        lines.push(`- ${preview}`);
      }
    }

    if (analysis.errors.length > 0) {
      lines.push("", "Errores principales:");
      lines.push(
        ...analysis.errors
          .slice(0, 5)
          .map((issue) => `- Fila ${issue.row}, ${issue.field}: ${issue.message}`),
      );
    }

    if (analysis.warnings.length > 0) {
      lines.push("", "Advertencias principales:");
      lines.push(
        ...analysis.warnings
          .slice(0, 5)
          .map((issue) => `- Fila ${issue.row}, ${issue.field}: ${issue.message}`),
      );
    }

    return lines.join("\n");
  }

  public formatColumnMappings(mappings: BulkColumnMapping[]): string {
    if (mappings.length === 0) {
      return "No encontré columnas para mapear.";
    }

    return [
      "Mapeo propuesto de columnas:",
      "",
      formatTable(
        ["Columna", "Campo Kobo", "Confianza", "Razón"],
        mappings.map((mapping) => [
          mapping.sourceColumn,
          mapping.targetField ?? "—",
          mapping.confidence,
          mapping.reason,
        ]),
      ),
    ].join("\n");
  }

  public formatUpsertResult(result: SubmissionUpsertResult): string {
    if (result.mode === "created") {
      return `No encontré coincidencias por ${result.matchedBy.join(", ")}. Se creó un registro nuevo.${
        result.submission && typeof result.submission === "object" && "_id" in result.submission
          ? `\n\n${this.formatSubmission(result.submission as KoboSubmission)}`
          : ""
      }`;
    }

    if (result.mode === "updated") {
      return `Encontré 1 coincidencia por ${result.matchedBy.join(", ")}. El registro fue actualizado.${
        result.submission && typeof result.submission === "object" && "_id" in result.submission
          ? `\n\n${this.formatSubmission(result.submission as KoboSubmission)}`
          : ""
      }`;
      }

    const lines = [
      `Encontré ${result.matchedCount} coincidencias por ${result.matchedBy.join(", ")}. No apliqué cambios para evitar una actualización ambigua.`,
    ];

    if (result.candidates?.length) {
      lines.push("");
      lines.push(...result.candidates.slice(0, 5).map((candidate) => this.formatSubmission(candidate)));
    }

    return lines.join("\n");
  }

  public formatPermissions(assignments: KoboPermissionAssignment[]): string {
    if (assignments.length === 0) {
      return "No encontré permisos asignados en este proyecto.";
    }

    return [
      "Permisos del proyecto:",
      "",
      formatTable(
        ["Usuario", "Permiso", "Restricciones"],
        assignments.map((assignment) => [
          String(assignment.username ?? assignment.user ?? "—"),
          String(assignment.label ?? assignment.permission ?? "—"),
          assignment.partial_permissions?.length ? "Sí" : "No",
        ]),
      ),
    ].join("\n");
  }

  public formatEffectivePermissions(summary: KoboEffectivePermissions): string {
    const currentLabels =
      summary.currentUser.labels.length > 0 ? summary.currentUser.labels.join(", ") : "No expuestos por Kobo";

    return [
      "Permisos efectivos del proyecto:",
      `- Usuario actual: ${currentLabels}`,
      `- Envíos sin login: ${summary.anonymousAccess.allowAnonymousSubmission ? "sí" : "no"}`,
      `- Formulario público: ${summary.anonymousAccess.publicForm ? "sí" : "no"}`,
      `- Datos públicos: ${summary.anonymousAccess.publicSubmissions ? "sí" : "no"}`,
      `- Asignaciones totales: ${summary.assignments.length}`,
    ].join("\n");
  }

  public formatLogs(entries: KoboLogEntry[]): string {
    if (entries.length === 0) {
      return "No encontré actividad para el criterio indicado.";
    }

    return entries
      .map(
        (entry) =>
          `- ${entry.date_created ?? "sin fecha"} · ${entry.action}${
            entry.actor ? ` · ${entry.actor}` : ""
          }`,
      )
      .join("\n");
  }

  public formatExport(exportSetting: KoboExportSetting): string {
    const format =
      exportSetting.export_type ??
      exportSetting.export_settings?.type ??
      exportSetting.data?.type ??
      "desconocido";

    return [
      `Exportación '${exportSetting.name ?? exportSetting.uid ?? "sin nombre"}'`,
      `- Formato: ${format}`,
      `- Estado: ${exportSetting.status ?? "desconocido"}`,
      exportSetting.download_url || exportSetting.result
        ? `- Descarga: ${exportSetting.download_url ?? exportSetting.result}`
        : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  public formatExportList(exports: KoboExportSetting[]): string {
    if (exports.length === 0) {
      return "No encontré exportaciones o configuraciones guardadas para este proyecto.";
    }

    return [
      "Exportaciones/configuraciones disponibles:",
      "",
      formatTable(
        ["ID", "Nombre", "Formato", "Estado"],
        exports.map((item) => [
          String(item.uid ?? item.id ?? "—"),
          String(item.name ?? "sin nombre"),
          String(item.export_type ?? item.export_settings?.type ?? item.data?.type ?? "—"),
          String(item.status ?? "guardada"),
        ]),
      ),
    ].join("\n");
  }

  public formatSchema(schema: ProjectSchema): string {
    return [
      `Esquema del proyecto '${schema.projectName}'`,
      `- Preguntas: ${schema.metadata.totalQuestions}`,
      `- Grupos: ${schema.groups.length}`,
      `- Repeticiones: ${schema.repeats.length}`,
      `- Idiomas: ${schema.metadata.languages.join(", ") || "—"}`,
      schema.metadata.version ? `- Versión: ${schema.metadata.version}` : "",
      "",
      ...schema.fields.slice(0, 20).map((field) => {
        const optionPreview =
          field.options && field.options.length > 0
            ? ` [${field.options.map((option) => option.label).join(", ")}]`
            : "";
        return `- ${field.label} (${field.name}) · ${field.type}${field.isRequired ? " · obligatorio" : ""}${optionPreview}`;
      }),
    ]
      .filter(Boolean)
      .join("\n");
  }

  public formatDataDictionary(
    schema: ProjectSchema,
    entries: DataDictionaryEntry[],
  ): string {
    if (entries.length === 0) {
      return `El proyecto '${schema.projectName}' no tiene campos para documentar.`;
    }

    return [
      `Diccionario de datos del proyecto '${schema.projectName}'`,
      `- Campos documentados: ${entries.length}`,
      `- Idiomas: ${schema.metadata.languages.join(", ") || "—"}`,
      "",
      formatTable(
        ["Campo", "Etiqueta", "Tipo", "Obligatorio", "Grupo/Repeat"],
        entries.slice(0, 15).map((entry) => [
          entry.name,
          entry.label,
          entry.type,
          entry.required ? "sí" : "no",
          [entry.groupPath, entry.repeatPath].filter(Boolean).join(" · ") || "—",
        ]),
      ),
    ].join("\n");
  }

  public formatFields(fields: ProjectFieldSchema[]): string {
    if (fields.length === 0) {
      return "El formulario no tiene campos visibles.";
    }

    return [
      "Campos disponibles:",
      "",
      ...fields.map((field) => {
        const pathParts = [
          field.groupPath?.length ? `grupo=${field.groupPath.join("/")}` : "",
          field.repeatPath?.length ? `repeat=${field.repeatPath.join("/")}` : "",
        ].filter(Boolean);
        return `- ${field.label} (${field.name}) · ${field.type}${field.isRequired ? " · obligatorio" : ""}${
          pathParts.length ? ` · ${pathParts.join(" · ")}` : ""
        }`;
      }),
    ].join("\n");
  }

  public formatDeployment(summary: KoboDeploymentSummary): string {
    return [
      "Estado de despliegue:",
      `- Activo: ${summary.active ? "sí" : "no"}`,
      `- ID despliegue: ${summary.deploymentId ?? "—"}`,
      `- Envíos: ${summary.submissionCount ?? 0}`,
      `- Último envío: ${summary.lastSubmissionTime ?? "—"}`,
      `- Links disponibles: ${Object.values(summary.links.raw ?? {}).length}`,
    ].join("\n");
  }

  public formatLiveLinks(links: KoboLiveLinks): string {
    return [
      "Links del formulario:",
      `- Formulario/Enketo: ${compactUrl(links.formUrl)}`,
      `- Envío único: ${compactUrl(links.singleSubmissionUrl)}`,
      `- Envío único de un solo uso: ${compactUrl(links.singleOnceUrl)}`,
      `- Offline: ${compactUrl(links.offlineUrl)}`,
      `- Preview: ${compactUrl(links.previewUrl)}`,
      `- Formulario público: ${compactUrl(links.publicFormUrl)}`,
      `- Datos públicos: ${compactUrl(links.publicSubmissionsUrl)}`,
    ].join("\n");
  }

  public formatAnalysisResult(
    mode: "count" | "group_count" | "distribution" | "validation_summary",
    data: {
      totalMatched: number;
      rows?: Array<Record<string, unknown>>;
      count?: number;
    },
  ): string {
    if (mode === "count") {
      return `Encontré ${data.count ?? data.totalMatched} registro(s) que coinciden con el criterio.`;
    }

    if (mode === "group_count") {
      const rows = (data.rows ?? []).map((row) => [
        String(row.group ?? row.key ?? "—"),
        String(row.count ?? 0),
      ]);
      return [
        `Conteos agrupados sobre ${data.totalMatched} registro(s):`,
        "",
        formatTable(["Grupo", "Conteo"], rows.slice(0, 15)),
      ].join("\n");
    }

    if (mode === "distribution") {
      const rows = (data.rows ?? []).map((row) => [
        String(row.value ?? "vacío"),
        String(row.count ?? 0),
      ]);
      return [
        `Distribución calculada sobre ${data.totalMatched} registro(s):`,
        "",
        formatTable(["Valor", "Conteo"], rows.slice(0, 15)),
      ].join("\n");
    }

    const rows = (data.rows ?? []).map((row) => [
      String(row.status ?? "sin_estado"),
      String(row.count ?? 0),
    ]);
    return [
      `Resumen de validación sobre ${data.totalMatched} registro(s):`,
      "",
      formatTable(["Estado", "Conteo"], rows.slice(0, 15)),
    ].join("\n");
  }

  public formatReviewQueue(queue: ReviewQueueItem[]): string {
    if (queue.length === 0) {
      return "No encontré registros con issues para la cola de revisión.";
    }

    return [
      "Cola de revisión generada:",
      "",
      formatTable(
        ["Registro", "Issues", "Severidad", "Vista previa"],
        queue.slice(0, 15).map((item) => [
          item.submissionId,
          String(item.issueCount),
          item.highestSeverity,
          summarizePreview(item.preview),
        ]),
      ),
    ].join("\n");
  }

  public formatDuplicateGroups(groups: DuplicateSubmissionGroup[]): string {
    if (groups.length === 0) {
      return "No encontré grupos duplicados con los campos indicados.";
    }

    return [
      "Candidatos a duplicado:",
      "",
      formatTable(
        ["Clave", "Campos", "Registros"],
        groups.slice(0, 15).map((group) => [
          group.matchKey,
          group.matchBy.join(", "),
          group.submissions.map((submission) => submission._id).join(", "),
        ]),
      ),
    ].join("\n");
  }

  public formatLineage(events: Array<Record<string, string>>): string {
    if (events.length === 0) {
      return "No encontré historial MCP/Kobo para este registro.";
    }

    return events
      .slice(0, 20)
      .map(
        (event) =>
          `- ${event.timestamp || "sin fecha"} · ${event.source ?? "mcp"} · ${event.action ?? "evento"}${
            event.detail ? ` · ${event.detail}` : ""
          }`,
      )
      .join("\n");
  }

  public formatFormDiff(diff: {
    addedFields: string[];
    removedFields: string[];
    changedFields: Array<{ field: string; changes: string[] }>;
    titleChanged: boolean;
  }): string {
    const lines = [
      "Resumen de diferencias del formulario:",
      `- Campos agregados: ${diff.addedFields.length}`,
      `- Campos removidos: ${diff.removedFields.length}`,
      `- Campos modificados: ${diff.changedFields.length}`,
      `- Título cambiado: ${diff.titleChanged ? "sí" : "no"}`,
    ];

    if (diff.addedFields.length > 0) {
      lines.push("", `Agregados: ${diff.addedFields.join(", ")}`);
    }

    if (diff.removedFields.length > 0) {
      lines.push("", `Removidos: ${diff.removedFields.join(", ")}`);
    }

    if (diff.changedFields.length > 0) {
      lines.push("", "Campos modificados:");
      lines.push(
        ...diff.changedFields
          .slice(0, 10)
          .map((item) => `- ${item.field}: ${item.changes.join("; ")}`),
      );
    }

    return lines.join("\n");
  }

  public formatArtifacts(artifacts: KoboToolArtifact[]): string {
    return artifacts
      .map((artifact) =>
        artifact.kind === "url"
          ? `- ${artifact.name}: ${artifact.url}`
          : `- ${artifact.name}: archivo inline (${artifact.mimeType})`,
      )
      .join("\n");
  }

  public formatError(error: unknown): string {
    if (this.isApiError(error)) {
      return error.userMessage;
    }

    if (error instanceof Error) {
      return error.message;
    }

    return "Ocurrió un error inesperado al procesar la solicitud.";
  }

  private isApiError(error: unknown): error is KoboApiError {
    return typeof error === "object" && error !== null && "userMessage" in error;
  }
}
