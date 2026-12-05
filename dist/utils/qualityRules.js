import { expandPath, getRecordValue, parsePath, repeatLength } from "./recordPath.js";
function substituteWildcard(conditionField, originalPath, concretePath) {
    if (!conditionField.includes("[*]")) {
        return conditionField;
    }
    const original = parsePath(originalPath);
    const concrete = parsePath(concretePath);
    const at = original.findIndex((segment) => segment.all);
    const index = at >= 0 ? concrete[at]?.index : undefined;
    return index ? conditionField.replace("[*]", `[${index}]`) : conditionField;
}
function conditionHolds(record, condition, originalPath, concretePath) {
    const path = substituteWildcard(condition.field, originalPath, concretePath);
    const value = (getRecordValue(record, path) ?? "").trim();
    if (condition.notEmpty !== undefined && (value !== "") !== condition.notEmpty) {
        return false;
    }
    if (condition.equals !== undefined && value !== condition.equals) {
        return false;
    }
    if (condition.notEquals !== undefined && value === condition.notEquals) {
        return false;
    }
    if (condition.in !== undefined && !condition.in.includes(value)) {
        return false;
    }
    return true;
}
function whenHolds(record, rule, originalPath, concretePath) {
    const conditions = rule.when === undefined ? [] : Array.isArray(rule.when) ? rule.when : [rule.when];
    return conditions.every((condition) => conditionHolds(record, condition, originalPath, concretePath));
}
function toNumber(value) {
    if (value === undefined || value.trim() === "") {
        return undefined;
    }
    const parsed = Number(value.replace(",", "."));
    return Number.isFinite(parsed) ? parsed : undefined;
}
function isIsoDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}/u.test(value)) {
        return false;
    }
    const time = Date.parse(value.slice(0, 10));
    return !Number.isNaN(time);
}
function ruleId(rule, index) {
    if (rule.id) {
        return rule.id;
    }
    const target = "field" in rule ? rule.field : "fields" in rule ? rule.fields.join("+") : rule.parts.join("+");
    return `${rule.type}:${target || index}`;
}
export function evaluateRules(records, rules, options = {}) {
    const today = options.today ?? new Date().toISOString().slice(0, 10);
    const findings = [];
    const summary = {};
    const touched = new Map();
    const report = (rule, index, record, path, value, message) => {
        const id = ruleId(rule, index);
        const submissionId = String(record._id ?? "");
        findings.push({
            ruleId: id,
            type: rule.type,
            submissionId,
            label: options.labelField ? getRecordValue(record, options.labelField) : undefined,
            path,
            value,
            message: rule.message ?? message,
        });
        summary[id] ??= { type: rule.type, findings: 0, submissions: 0 };
        summary[id].findings += 1;
        if (!touched.has(id)) {
            touched.set(id, new Set());
        }
        touched.get(id).add(submissionId);
    };
    rules.forEach((rule, index) => {
        summary[ruleId(rule, index)] ??= { type: rule.type, findings: 0, submissions: 0 };
        if (rule.type === "duplicate") {
            const groups = new Map();
            for (const record of records) {
                const values = rule.fields.map((field) => (getRecordValue(record, field) ?? "").trim().toLowerCase());
                if (values.some((value) => value === "")) {
                    continue;
                }
                const key = values.join("\u0001");
                groups.set(key, [...(groups.get(key) ?? []), record]);
            }
            for (const [, group] of groups) {
                if (group.length > 1) {
                    for (const record of group) {
                        const shown = rule.fields.map((field) => getRecordValue(record, field) ?? "").join(" | ");
                        report(rule, index, record, rule.fields.join("+"), shown, `Clave repetida en ${group.length} envíos.`);
                    }
                }
            }
            return;
        }
        if (rule.type === "count") {
            for (const record of records) {
                if (!whenHolds(record, rule, rule.parts[0] ?? "", rule.parts[0] ?? "")) {
                    continue;
                }
                const partValues = rule.parts.map((part) => toNumber(getRecordValue(record, part)));
                if (partValues.some((value) => value === undefined)) {
                    continue;
                }
                const expected = partValues.reduce((sum, value) => sum + (value ?? 0), 0);
                const total = rule.total ? toNumber(getRecordValue(record, rule.total)) : undefined;
                const rows = rule.repeat ? repeatLength(record, rule.repeat) : undefined;
                const bad = (total !== undefined && total !== expected) || (rows !== undefined && rows !== expected);
                if (bad) {
                    report(rule, index, record, rule.repeat ?? rule.total ?? rule.parts.join("+"), `suma=${expected}${total !== undefined ? `, total=${total}` : ""}${rows !== undefined ? `, repeticiones=${rows}` : ""}`, "Los conteos no cuadran.");
                }
            }
            return;
        }
        for (const record of records) {
            for (const { path, value } of expandPath(record, rule.field)) {
                if (!whenHolds(record, rule, rule.field, path)) {
                    continue;
                }
                const text = (value ?? "").trim();
                if (rule.type === "required") {
                    if (text === "") {
                        report(rule, index, record, path, "", "El campo está vacío.");
                    }
                }
                else if (rule.type === "pattern") {
                    if (text === "") {
                        continue;
                    }
                    const matches = new RegExp(rule.pattern, "u").test(text);
                    if ((rule.mode ?? "must_match") === "must_match" ? !matches : matches) {
                        report(rule, index, record, path, text, "El valor no cumple el patrón.");
                    }
                }
                else if (rule.type === "placeholder") {
                    if (text === "") {
                        continue;
                    }
                    const minLength = rule.minLength ?? 4;
                    const repeated = rule.repeatedDigits !== false && text.length >= minLength && /^(.)\1+$/u.test(text);
                    if (rule.values?.includes(text) || repeated) {
                        report(rule, index, record, path, text, "Valor de relleno.");
                    }
                }
                else if (rule.type === "date") {
                    if (text === "") {
                        continue;
                    }
                    const iso = text.slice(0, 10);
                    const max = rule.max === "today" ? today : rule.max;
                    if (!isIsoDate(text)) {
                        report(rule, index, record, path, text, "Fecha inválida.");
                    }
                    else if (rule.invalidAs?.includes(iso)) {
                        report(rule, index, record, path, iso, "Fecha marcador (sin dato).");
                    }
                    else if (max && iso > max) {
                        report(rule, index, record, path, iso, `Fecha posterior a ${max}.`);
                    }
                    else if (rule.min && iso < rule.min) {
                        report(rule, index, record, path, iso, `Fecha anterior a ${rule.min}.`);
                    }
                }
            }
        }
    });
    for (const [id, submissions] of touched) {
        summary[id].submissions = submissions.size;
    }
    return { evaluated: records.length, findings, summary };
}
//# sourceMappingURL=qualityRules.js.map