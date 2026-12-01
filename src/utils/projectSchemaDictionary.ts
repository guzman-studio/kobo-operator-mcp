import type { DataDictionaryEntry, ProjectFieldSchema, ProjectSchema } from "../types.js";

function collectLanguages(field: ProjectFieldSchema, schema: ProjectSchema): string[] {
  const languages = new Set<string>(schema.metadata.languages ?? []);
  for (const language of Object.keys(field.labelByLanguage ?? {})) {
    languages.add(language);
  }
  for (const language of Object.keys(field.hintByLanguage ?? {})) {
    languages.add(language);
  }

  return [...languages].filter(Boolean);
}

export function buildDataDictionaryEntries(schema: ProjectSchema): DataDictionaryEntry[] {
  return schema.fields.map((field) => ({
    name: field.name,
    label: field.label,
    type: field.type,
    required: Boolean(field.isRequired),
    groupPath: field.groupPath?.join("/") ?? "",
    repeatPath: field.repeatPath?.join("/") ?? "",
    choiceList: field.choiceList,
    options: field.options ?? [],
    languages: collectLanguages(field, schema),
    hint: field.hint,
    constraint: field.constraint,
    relevant: field.relevant,
  }));
}

export function dataDictionaryToMarkdown(
  schema: ProjectSchema,
  entries: DataDictionaryEntry[],
): string {
  const lines = [
    `# Diccionario de datos: ${schema.projectName}`,
    "",
    `- Proyecto UID: ${schema.projectUid}`,
    `- Preguntas: ${schema.metadata.totalQuestions}`,
    `- Idiomas: ${schema.metadata.languages.join(", ") || "—"}`,
    "",
    "| Campo | Label | Tipo | Obligatorio | Grupo | Repeat | Opciones | Constraint | Relevant |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  ];

  for (const entry of entries) {
    lines.push(
      `| ${entry.name} | ${entry.label} | ${entry.type} | ${entry.required ? "sí" : "no"} | ${
        entry.groupPath || "—"
      } | ${entry.repeatPath || "—"} | ${
        entry.options.map((option) => `${option.name}:${option.label}`).join("<br>") || "—"
      } | ${entry.constraint ?? "—"} | ${entry.relevant ?? "—"} |`,
    );
  }

  return lines.join("\n");
}

export function dataDictionaryToCsv(entries: DataDictionaryEntry[]): Buffer {
  const headers = [
    "name",
    "label",
    "type",
    "required",
    "groupPath",
    "repeatPath",
    "choiceList",
    "languages",
    "options",
    "hint",
    "constraint",
    "relevant",
  ];

  const escape = (value: unknown) => `"${String(value ?? "").replace(/"/gu, '""')}"`;
  const lines = [
    headers.join(","),
    ...entries.map((entry) =>
      [
        entry.name,
        entry.label,
        entry.type,
        entry.required ? "yes" : "no",
        entry.groupPath,
        entry.repeatPath,
        entry.choiceList ?? "",
        entry.languages.join("|"),
        entry.options.map((option) => `${option.name}:${option.label}`).join("|"),
        entry.hint ?? "",
        entry.constraint ?? "",
        entry.relevant ?? "",
      ]
        .map(escape)
        .join(","),
    ),
  ];

  return Buffer.from(lines.join("\n"), "utf8");
}
