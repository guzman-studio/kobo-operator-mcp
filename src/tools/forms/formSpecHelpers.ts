import { extname } from "node:path";

import * as XLSX from "xlsx";
import { z } from "zod";

import type { ServerServices } from "../../services.js";
import type {
  ChoiceRow,
  ProjectSchema,
  SettingsRow,
  SurveyRow,
  ValidationReport,
  XLSFormJSON,
} from "../../types.js";
import { readToolFileInput } from "../../utils/fileInputs.js";
import { slugifyFieldName } from "../../utils/fieldNormalizer.js";
import { toolFileInputSchema } from "../helpers.js";

export const formSourceSchema = z.object({
  file: toolFileInputSchema.optional(),
  description: z.string().min(10).optional(),
  fileType: z.enum(["xlsx", "xls", "docx"]).optional(),
  language: z.string().default("Spanish"),
});

export interface CandidateFormSpec {
  form: XLSFormJSON;
  validation: ValidationReport;
  xlsxBuffer: Buffer;
  schema: ProjectSchema;
  sourceLabel: string;
}

export function assertValidFormSource(input: z.infer<typeof formSourceSchema>): void {
  if (Boolean(input.file) === Boolean(input.description)) {
    throw new Error("Debes indicar exactamente una fuente: 'file' o 'description'.");
  }
}

function toStringOrUndefined(value: unknown): string | undefined {
  return value == null || value === "" ? undefined : String(value);
}

function parseRawXlsForm(buffer: Buffer): XLSFormJSON | undefined {
  const workbook = XLSX.read(buffer, { type: "buffer" });
  const sheetNames = workbook.SheetNames;

  if (!sheetNames.includes("survey") || !sheetNames.includes("choices") || !sheetNames.includes("settings")) {
    return undefined;
  }

  const surveySheet = workbook.Sheets.survey;
  const choicesSheet = workbook.Sheets.choices;
  const settingsSheet = workbook.Sheets.settings;
  if (!surveySheet || !choicesSheet || !settingsSheet) {
    return undefined;
  }

  const survey = XLSX.utils.sheet_to_json<Record<string, unknown>>(surveySheet).map<SurveyRow>((row) => ({
    type: String(row.type ?? ""),
    name: String(row.name ?? ""),
    label: String(row.label ?? row.name ?? ""),
    ...(toStringOrUndefined(row.hint) ? { hint: String(row.hint) } : {}),
    ...(toStringOrUndefined(row.required) ? { required: String(row.required) } : {}),
    ...(toStringOrUndefined(row.relevant) ? { relevant: String(row.relevant) } : {}),
    ...(toStringOrUndefined(row.constraint) ? { constraint: String(row.constraint) } : {}),
    ...(toStringOrUndefined(row.constraint_message)
      ? { constraint_message: String(row.constraint_message) }
      : {}),
    ...(toStringOrUndefined(row.calculation) ? { calculation: String(row.calculation) } : {}),
    ...(toStringOrUndefined(row.appearance) ? { appearance: String(row.appearance) } : {}),
    ...(toStringOrUndefined(row.default) ? { default: String(row.default) } : {}),
    ...(toStringOrUndefined(row.readonly) ? { readonly: String(row.readonly) } : {}),
  }));

  const choices = XLSX.utils.sheet_to_json<Record<string, unknown>>(choicesSheet).map<ChoiceRow>((row) => ({
    list_name: String(row.list_name ?? ""),
    name: String(row.name ?? ""),
    label: String(row.label ?? row.name ?? ""),
  }));

  const settingsRow = XLSX.utils.sheet_to_json<Record<string, unknown>>(settingsSheet)[0] ?? {};
  const settings: SettingsRow = {
    form_title: String(settingsRow.form_title ?? "Formulario importado"),
    form_id: String(settingsRow.form_id ?? slugifyFieldName(String(settingsRow.form_title ?? "formulario_importado"))),
    default_language: String(settingsRow.default_language ?? "Spanish"),
    version: String(settingsRow.version ?? ""),
    ...(toStringOrUndefined(settingsRow.style) ? { style: String(settingsRow.style) } : {}),
  };

  return {
    survey,
    choices,
    settings,
  };
}

function extractChoiceList(type: string): string | undefined {
  const match = type.match(/^select_(?:one|multiple)\s+(.+)$/u);
  return match?.[1];
}

function schemaFromForm(form: XLSFormJSON): ProjectSchema {
  const choices = form.choices.reduce<Record<string, Array<{ name: string; label: string }>>>(
    (accumulator, choice) => {
      if (!accumulator[choice.list_name]) {
        accumulator[choice.list_name] = [];
      }
      accumulator[choice.list_name]!.push({
        name: choice.name,
        label: choice.label,
      });
      return accumulator;
    },
    {},
  );

  const fields = form.survey
    .filter((row) => !row.type.startsWith("begin_") && !row.type.startsWith("end_"))
    .map((row) => {
      const choiceList = extractChoiceList(row.type);
      return {
        name: row.name,
        label: row.label,
        type: row.type,
        ...(row.required ? { required: row.required, isRequired: ["true", "yes", "1"].includes(row.required.toLowerCase()) } : {}),
        ...(row.relevant ? { relevant: row.relevant } : {}),
        ...(row.constraint ? { constraint: row.constraint } : {}),
        ...(row.hint ? { hint: row.hint } : {}),
        ...(row.appearance ? { appearance: row.appearance } : {}),
        ...(row.default ? { defaultValue: row.default } : {}),
        ...(row.readonly ? { readonly: row.readonly } : {}),
        ...(choiceList ? { choiceList, options: choices[choiceList] ?? [] } : {}),
      };
    });

  return {
    projectUid: "candidate-form",
    projectName: form.settings.form_title,
    settings: form.settings,
    fields,
    groups: [],
    repeats: [],
    choices,
    metadata: {
      totalQuestions: fields.length,
      languages: [form.settings.default_language].filter(Boolean),
      totalGroups: 0,
      totalRepeats: 0,
      version: form.settings.version,
      deploymentActive: false,
    },
  };
}

export async function loadCandidateFormSpec(
  services: ServerServices,
  input: z.infer<typeof formSourceSchema>,
): Promise<CandidateFormSpec> {
  if (input.description) {
    const build = services.formBuilder.nlFormBuilder.buildFromDescription(
      input.description,
      input.language,
    );
    return {
      form: build.form,
      validation: build.validation,
      xlsxBuffer: services.formBuilder.xlsformSerializer.toXlsx(build.form),
      schema: schemaFromForm(build.form),
      sourceLabel: "descripción en lenguaje natural",
    };
  }

  const file = await readToolFileInput(input.file!);
  const fileType = input.fileType ?? extname(file.fileName).replace(".", "").toLowerCase();

  if (fileType === "xlsx" || fileType === "xls") {
    const rawForm = parseRawXlsForm(file.buffer);
    if (rawForm) {
      return {
        form: rawForm,
        validation: services.formBuilder.xlsformValidator.validate(rawForm),
        xlsxBuffer: file.buffer,
        schema: schemaFromForm(rawForm),
        sourceLabel: file.fileName,
      };
    }
  }

  const structure =
    fileType === "docx"
      ? await services.formBuilder.wordParser.parse(file.buffer)
      : services.formBuilder.excelParser.parse(file.buffer);

  const build = services.formBuilder.nlFormBuilder.buildFromStructure(
    structure,
    input.language,
  );

  return {
    form: build.form,
    validation: build.validation,
    xlsxBuffer: services.formBuilder.xlsformSerializer.toXlsx(build.form),
    schema: schemaFromForm(build.form),
    sourceLabel: file.fileName,
  };
}

export function diffSchemas(
  current: ProjectSchema,
  candidate: ProjectSchema,
): {
  addedFields: string[];
  removedFields: string[];
  changedFields: Array<{ field: string; changes: string[] }>;
  titleChanged: boolean;
} {
  const currentByName = new Map(current.fields.map((field) => [field.name, field]));
  const candidateByName = new Map(candidate.fields.map((field) => [field.name, field]));

  const addedFields = candidate.fields
    .filter((field) => !currentByName.has(field.name))
    .map((field) => field.name);
  const removedFields = current.fields
    .filter((field) => !candidateByName.has(field.name))
    .map((field) => field.name);
  const changedFields = candidate.fields
    .filter((field) => currentByName.has(field.name))
    .map((field) => {
      const currentField = currentByName.get(field.name)!;
      const changes: string[] = [];
      if (currentField.type !== field.type) {
        changes.push(`tipo: ${currentField.type} -> ${field.type}`);
      }
      if (Boolean(currentField.isRequired) !== Boolean(field.isRequired)) {
        changes.push(
          `obligatorio: ${currentField.isRequired ? "sí" : "no"} -> ${field.isRequired ? "sí" : "no"}`,
        );
      }
      const currentOptions = (currentField.options ?? []).map((option) => option.name).join(",");
      const candidateOptions = (field.options ?? []).map((option) => option.name).join(",");
      if (currentOptions !== candidateOptions) {
        changes.push("opciones cambiaron");
      }
      return {
        field: field.name,
        changes,
      };
    })
    .filter((item) => item.changes.length > 0);

  return {
    addedFields,
    removedFields,
    changedFields,
    titleChanged: current.projectName !== candidate.projectName,
  };
}
