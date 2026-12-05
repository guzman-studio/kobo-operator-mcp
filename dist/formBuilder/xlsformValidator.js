const validFieldNamePattern = /^[a-z0-9_]+$/u;
function collectReferencedFields(expression) {
    if (!expression) {
        return [];
    }
    return [...expression.matchAll(/\$\{([^}]+)\}/gu)]
        .map((match) => match[1])
        .filter((value) => Boolean(value));
}
export class XLSFormValidator {
    validate(form) {
        const errors = [];
        const warnings = [];
        const fieldNames = new Set();
        const choiceLists = new Set(form.choices.map((choice) => choice.list_name));
        const groupStack = [];
        const repeatStack = [];
        form.survey.forEach((row, index) => {
            const rowNumber = index + 2;
            if (row.name) {
                if (fieldNames.has(row.name)) {
                    errors.push({
                        row: rowNumber,
                        field: "name",
                        message: `El nombre '${row.name}' está duplicado.`,
                    });
                }
                fieldNames.add(row.name);
                if (!validFieldNamePattern.test(row.name)) {
                    errors.push({
                        row: rowNumber,
                        field: "name",
                        message: `El nombre '${row.name}' contiene caracteres inválidos.`,
                    });
                }
            }
            if (row.type.startsWith("select_one ") || row.type.startsWith("select_multiple ")) {
                const listName = row.type.split(/\s+/u)[1];
                if (!listName) {
                    errors.push({
                        row: rowNumber,
                        field: "type",
                        message: "La pregunta select no especifica una lista de opciones.",
                    });
                    return;
                }
                if (!choiceLists.has(listName)) {
                    errors.push({
                        row: rowNumber,
                        field: "type",
                        message: `La lista '${listName}' no existe en la hoja choices.`,
                    });
                }
                const options = form.choices.filter((choice) => choice.list_name === listName);
                if (options.length < 2) {
                    warnings.push({
                        row: rowNumber,
                        field: "type",
                        message: `La lista '${listName}' tiene menos de 2 opciones.`,
                    });
                }
            }
            if (row.type.startsWith("begin_group")) {
                groupStack.push(row.name);
            }
            if (row.type.startsWith("end_group")) {
                if (groupStack.length === 0) {
                    errors.push({
                        row: rowNumber,
                        field: "type",
                        message: "Se encontró end_group sin begin_group previo.",
                    });
                }
                else {
                    groupStack.pop();
                }
            }
            if (row.type.startsWith("begin_repeat")) {
                repeatStack.push(row.name);
            }
            if (row.type.startsWith("end_repeat")) {
                if (repeatStack.length === 0) {
                    errors.push({
                        row: rowNumber,
                        field: "type",
                        message: "Se encontró end_repeat sin begin_repeat previo.",
                    });
                }
                else {
                    repeatStack.pop();
                }
            }
            for (const expression of [row.relevant, row.constraint, row.calculation]) {
                for (const referencedField of collectReferencedFields(expression)) {
                    if (!fieldNames.has(referencedField)) {
                        errors.push({
                            row: rowNumber,
                            field: "expression",
                            message: `La expresión referencia el campo inexistente '${referencedField}'.`,
                        });
                    }
                }
            }
            if (!row.required && !row.type.startsWith("begin_") && !row.type.startsWith("end_")) {
                warnings.push({
                    row: rowNumber,
                    field: "required",
                    message: `La pregunta '${row.label}' no define si es obligatoria.`,
                });
            }
            if (row.type === "calculate" && row.readonly !== "yes") {
                warnings.push({
                    row: rowNumber,
                    field: "readonly",
                    message: `La pregunta calculada '${row.label}' debería marcarse como readonly.`,
                });
            }
        });
        if (groupStack.length > 0) {
            errors.push({
                row: form.survey.length + 1,
                field: "type",
                message: "Hay un begin_group sin su end_group correspondiente.",
            });
        }
        if (repeatStack.length > 0) {
            errors.push({
                row: form.survey.length + 1,
                field: "type",
                message: "Hay un begin_repeat sin su end_repeat correspondiente.",
            });
        }
        return {
            valid: errors.length === 0,
            errors,
            warnings,
        };
    }
}
//# sourceMappingURL=xlsformValidator.js.map