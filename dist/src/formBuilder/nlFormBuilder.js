import { slugifyFieldName } from "../utils/fieldNormalizer.js";
function splitQuestions(description) {
    return description
        .split(/\n|;|\./u)
        .flatMap((item) => item.split(/,\s+(?=[a-záéíóú])/iu))
        .map((item) => item.trim())
        .filter((item) => item.length > 3);
}
function dedupeChoices(choices) {
    const seen = new Set();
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
    typeMapper;
    logicBuilder;
    validator;
    constructor(typeMapper, logicBuilder, validator) {
        this.typeMapper = typeMapper;
        this.logicBuilder = logicBuilder;
        this.validator = validator;
    }
    buildFromDescription(description, language = "Spanish") {
        const title = description.split(/\r?\n/u)[0]?.trim() || "Formulario Kobo";
        const prompts = splitQuestions(description);
        return this.buildForm(title, prompts, language);
    }
    buildFromStructure(structure, language = "Spanish") {
        const prompts = structure.questions.map((question) => {
            const optionHint = question.options && question.options.length > 0
                ? ` (${question.options.join(", ")})`
                : "";
            return `${question.label}${optionHint}`;
        });
        return this.buildForm(structure.title, prompts, language);
    }
    buildForm(title, prompts, language) {
        const survey = [];
        const choices = [];
        const pendingOptions = [];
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
        const form = {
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
    buildVersion() {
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
//# sourceMappingURL=nlFormBuilder.js.map