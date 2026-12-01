import type {
  ChoiceRow,
  ParsedFormStructure,
  SurveyRow,
  XLSFormJSON,
} from "../types.js";
import { slugifyFieldName } from "../utils/fieldNormalizer.js";
import { LogicBuilder } from "./logicBuilder.js";
import { QuestionTypeMapper } from "./questionTypeMapper.js";
import { XLSFormValidator } from "./xlsformValidator.js";

export interface BuildResult {
  form: XLSFormJSON;
  summary: {
    title: string;
    questionCount: number;
    choiceLists: number;
  };
  pendingOptions: string[];
  validation: ReturnType<XLSFormValidator["validate"]>;
}

function splitQuestions(description: string): string[] {
  const parts: string[] = [];
  let current = "";
  let parenDepth = 0;

  for (const char of description) {
    if (char === "(") {
      parenDepth += 1;
      current += char;
      continue;
    }

    if (char === ")") {
      parenDepth = Math.max(0, parenDepth - 1);
      current += char;
      continue;
    }

    const shouldSplit =
      parenDepth === 0 && (char === "\n" || char === ";" || char === "." || char === ",");

    if (shouldSplit) {
      const chunk = current.trim();
      if (chunk.length > 3) {
        parts.push(chunk);
      }
      current = "";
      continue;
    }

    current += char;
  }

  const trailing = current.trim();
  if (trailing.length > 3) {
    parts.push(trailing);
  }

  return parts;
}

function dedupeChoices(choices: ChoiceRow[]): ChoiceRow[] {
  const seen = new Set<string>();
  return choices.filter((choice) => {
    const key = `${choice.list_name}:${choice.name}`;
    if (seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}

export class NLFormBuilder {
  public constructor(
    private readonly typeMapper: QuestionTypeMapper,
    private readonly logicBuilder: LogicBuilder,
    private readonly validator: XLSFormValidator,
  ) {}

  public buildFromDescription(description: string, language = "Spanish"): BuildResult {
    const segments = splitQuestions(description);
    const title = segments[0] ?? description.split(/\r?\n/u)[0]?.trim() ?? "Formulario Kobo";
    const prompts = segments.length > 1 ? segments.slice(1) : segments;
    return this.buildForm(title, prompts, language);
  }

  public buildFromStructure(
    structure: ParsedFormStructure,
    language = "Spanish",
  ): BuildResult {
    const prompts = structure.questions.map((question) => {
      const optionHint =
        question.options && question.options.length > 0
          ? ` (${question.options.join(", ")})`
          : "";
      return `${question.label}${optionHint}`;
    });
    return this.buildForm(structure.title, prompts, language);
  }

  private buildForm(title: string, prompts: string[], language: string): BuildResult {
    const survey: SurveyRow[] = [];
    const choices: ChoiceRow[] = [];
    const pendingOptions: string[] = [];

    for (const prompt of prompts) {
      const inferred = this.typeMapper.inferType(prompt);
      const knownFields = survey.map((row) => row.name);
      const relevant = this.logicBuilder.inferRelevant(prompt, knownFields);
      const constraint = this.logicBuilder.inferConstraint(prompt);
      const calculation = this.logicBuilder.inferCalculation(prompt, knownFields);

      survey.push({
        type: inferred.type,
        name: inferred.name,
        label: inferred.label,
        required: "yes",
        ...(relevant ? { relevant } : {}),
        ...(constraint.constraint ? { constraint: constraint.constraint } : {}),
        ...(constraint.message ? { constraint_message: constraint.message } : {}),
        ...(calculation ? { calculation, readonly: "yes" } : {}),
      });

      if (inferred.choices) {
        choices.push(...inferred.choices);
      }

      if (inferred.warnings?.length) {
        pendingOptions.push(inferred.label);
      }

      if (prompt.toLowerCase().includes("otro")) {
        survey.push({
          type: "text",
          name: `${inferred.name}_otro`,
          label: `Especifica otra opción para ${prompt}`,
          required: "no",
          relevant: `\${${inferred.name}} = 'other'`,
        });
      }
    }

    const form: XLSFormJSON = {
      survey,
      choices: dedupeChoices(choices),
      settings: {
        form_title: title,
        form_id: slugifyFieldName(title),
        default_language: language,
        version: this.buildVersion(),
      },
    };
    const validation = this.validator.validate(form);

    return {
      form,
      summary: {
        title,
        questionCount: survey.filter((row) => !row.type.startsWith("end_")).length,
        choiceLists: new Set(form.choices.map((choice) => choice.list_name)).size,
      },
      pendingOptions,
      validation,
    };
  }

  private buildVersion(): string {
    const date = new Date();
    const parts = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0"),
      String(date.getHours()).padStart(2, "0"),
      String(date.getMinutes()).padStart(2, "0"),
      String(date.getSeconds()).padStart(2, "0"),
    ];
    return parts.join("");
  }
}
