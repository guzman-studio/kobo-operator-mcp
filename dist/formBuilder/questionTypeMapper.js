import { slugifyFieldName } from "../utils/fieldNormalizer.js";
const predefinedChoices = {
    yes_no: [
        { list_name: "yes_no", name: "yes", label: "Sí" },
        { list_name: "yes_no", name: "no", label: "No" },
    ],
    gender: [
        { list_name: "gender", name: "male", label: "Hombre" },
        { list_name: "gender", name: "female", label: "Mujer" },
        { list_name: "gender", name: "other", label: "Otro" },
        { list_name: "gender", name: "prefer_not_to_say", label: "Prefiero no decir" },
    ],
    civil_status: [
        { list_name: "civil_status", name: "single", label: "Soltero/a" },
        { list_name: "civil_status", name: "married", label: "Casado/a" },
        { list_name: "civil_status", name: "union", label: "Unión libre" },
        { list_name: "civil_status", name: "divorced", label: "Divorciado/a" },
        { list_name: "civil_status", name: "widowed", label: "Viudo/a" },
    ],
    education: [
        { list_name: "education", name: "none", label: "Ninguna" },
        { list_name: "education", name: "primary", label: "Primaria" },
        { list_name: "education", name: "secondary", label: "Secundaria" },
        { list_name: "education", name: "university", label: "Universitaria" },
        { list_name: "education", name: "postgraduate", label: "Posgrado" },
    ],
};
function inferChoiceList(label) {
    const normalized = label.toLowerCase();
    if (/(sí\/no|si\/no|tiene|cuenta con|dispone de)/u.test(normalized)) {
        return {
            listName: "yes_no",
            choices: predefinedChoices.yes_no,
        };
    }
    if (normalized.includes("sexo") || normalized.includes("género") || normalized.includes("genero")) {
        return {
            listName: "gender",
            choices: predefinedChoices.gender,
        };
    }
    if (normalized.includes("estado civil")) {
        return {
            listName: "civil_status",
            choices: predefinedChoices.civil_status,
        };
    }
    if (normalized.includes("educación") || normalized.includes("educacion")) {
        return {
            listName: "education",
            choices: predefinedChoices.education,
        };
    }
    return undefined;
}
function parseInlineOptions(label) {
    const match = label.match(/\(([^)]+)\)/u);
    const optionsText = match?.[1];
    if (!optionsText) {
        return undefined;
    }
    return optionsText
        .split(/[,;/]/u)
        .map((item) => item.trim())
        .filter(Boolean);
}
function stripInlineOptions(label) {
    return label.replace(/\s*\([^)]+\)\s*/u, " ").replace(/\s+/gu, " ").trim();
}
export class QuestionTypeMapper {
    inferType(label) {
        const normalized = label.toLowerCase();
        const cleanLabel = stripInlineOptions(label);
        const fieldName = slugifyFieldName(cleanLabel);
        const inlineOptions = parseInlineOptions(label);
        if (inlineOptions && inlineOptions.length > 1) {
            const listName = `${fieldName}_options`;
            return {
                type: `select_one ${listName}`,
                name: fieldName,
                label: cleanLabel,
                choices: inlineOptions.map((option) => ({
                    list_name: listName,
                    name: slugifyFieldName(option),
                    label: option,
                })),
            };
        }
        const choiceList = inferChoiceList(label);
        if (choiceList) {
            return {
                type: `select_one ${choiceList.listName}`,
                name: fieldName,
                label: cleanLabel,
                choices: choiceList.choices,
            };
        }
        if (/(comentario|descripción|descripcion|observación|observacion)/u.test(normalized)) {
            return { type: "text", name: fieldName, label: cleanLabel };
        }
        if (/(edad|cantidad|número|numero|año|anio)/u.test(normalized)) {
            return { type: "integer", name: fieldName, label: cleanLabel };
        }
        if (/(peso|talla|porcentaje|decimal|promedio)/u.test(normalized)) {
            return { type: "decimal", name: fieldName, label: cleanLabel };
        }
        if (/(fecha y hora)/u.test(normalized)) {
            return { type: "datetime", name: fieldName, label: cleanLabel };
        }
        if (/(fecha|día|dia|cuándo|cuando)/u.test(normalized)) {
            return { type: "date", name: fieldName, label: cleanLabel };
        }
        if (/(hora|tiempo)/u.test(normalized)) {
            return { type: "time", name: fieldName, label: cleanLabel };
        }
        if (/(foto|imagen|captura)/u.test(normalized)) {
            return { type: "image", name: fieldName, label: cleanLabel };
        }
        if (/(audio|grabación|grabacion|voz)/u.test(normalized)) {
            return { type: "audio", name: fieldName, label: cleanLabel };
        }
        if (/(video)/u.test(normalized)) {
            return { type: "video", name: fieldName, label: cleanLabel };
        }
        if (/(gps|ubicación|ubicacion|coordenadas|punto)/u.test(normalized)) {
            return { type: "geopoint", name: fieldName, label: cleanLabel };
        }
        if (/(selección múltiple|seleccion multiple|varios|elige todos)/u.test(normalized)) {
            const listName = `${fieldName}_options`;
            return {
                type: `select_multiple ${listName}`,
                name: fieldName,
                label: cleanLabel,
                warnings: [`Faltan opciones para '${cleanLabel}'.`],
            };
        }
        return { type: "text", name: fieldName, label: cleanLabel };
    }
}
//# sourceMappingURL=questionTypeMapper.js.map