export class LogicBuilder {
    inferRelevant(text, knownFields) {
        const normalized = text.toLowerCase();
        for (const field of knownFields) {
            const humanField = field.replace(/_/g, " ");
            if (normalized.includes(`si ${humanField} es sí`) || normalized.includes(`si ${humanField} es si`)) {
                return `\${${field}} = 'yes'`;
            }
            const equalsMatch = normalized.match(new RegExp(`si\\s+${humanField}\\s+es\\s+([a-záéíóú0-9_\\-\\s]+)`, "u"));
            if (equalsMatch?.[1]) {
                return `\${${field}} = '${equalsMatch[1].trim().replace(/\s+/g, "_")}'`;
            }
            const greaterThanMatch = normalized.match(new RegExp(`si\\s+${humanField}\\s+es\\s+mayor\\s+que\\s+(\\d+)`, "u"));
            if (greaterThanMatch?.[1]) {
                return `\${${field}} > ${greaterThanMatch[1]}`;
            }
        }
        return undefined;
    }
    inferConstraint(text) {
        const normalized = text.toLowerCase();
        const between = normalized.match(/entre\s+(\d+)\s+y\s+(\d+)/u);
        if (between?.[1] && between[2]) {
            return {
                constraint: `. >= ${between[1]} and . <= ${between[2]}`,
                message: `El valor debe estar entre ${between[1]} y ${between[2]}.`,
            };
        }
        const maxChars = normalized.match(/máximo\s+(\d+)\s+caracteres|maximo\s+(\d+)\s+caracteres/u);
        const max = maxChars?.[1] ?? maxChars?.[2];
        if (max) {
            return {
                constraint: `string-length(.) <= ${max}`,
                message: `El texto no puede superar ${max} caracteres.`,
            };
        }
        if (normalized.includes("solo números positivos") || normalized.includes("solo numeros positivos")) {
            return {
                constraint: ". > 0",
                message: "El valor debe ser positivo.",
            };
        }
        if (normalized.includes("teléfono de 10 dígitos") || normalized.includes("telefono de 10 digitos")) {
            return {
                constraint: "regex(., '^\\d{10}$')",
                message: "El teléfono debe tener 10 dígitos.",
            };
        }
        if (normalized.includes("email válido") || normalized.includes("email valido")) {
            return {
                constraint: "regex(., '^[^@]+@[^@]+\\.[^@]+$')",
                message: "Ingresa un correo válido.",
            };
        }
        return {};
    }
    inferCalculation(text, knownFields) {
        const normalized = text.toLowerCase();
        const addition = normalized.match(/suma de ([a-z0-9_\s]+) y ([a-z0-9_\s]+)/u);
        if (addition?.[1] && addition[2]) {
            const left = this.matchKnownField(addition[1].trim(), knownFields);
            const right = this.matchKnownField(addition[2].trim(), knownFields);
            if (left && right) {
                return `\${${left}} + \${${right}}`;
            }
        }
        const concat = normalized.match(/concatenar ([a-z0-9_\s]+) y ([a-z0-9_\s]+)/u);
        if (concat?.[1] && concat[2]) {
            const left = this.matchKnownField(concat[1].trim(), knownFields);
            const right = this.matchKnownField(concat[2].trim(), knownFields);
            if (left && right) {
                return `concat(\${${left}}, ' ', \${${right}})`;
            }
        }
        return undefined;
    }
    matchKnownField(fragment, knownFields) {
        return knownFields.find((field) => fragment.includes(field.replace(/_/g, " ")));
    }
}
//# sourceMappingURL=logicBuilder.js.map