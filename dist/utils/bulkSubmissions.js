import { createHash } from "node:crypto";
import { extname } from "node:path";
import * as XLSX from "xlsx";
import { normalizeText, slugifyFieldName } from "./fieldNormalizer.js";
function normalizeHeader(value) {
    return String(value ?? "").trim();
}
function asLanguageMap(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
        return undefined;
    }
    const entries = Object.entries(value).filter(([, item]) => typeof item === "string" && item);
    return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}
function extractFieldLabel(field) {
    return field.labelByLanguage
        ? Object.values(field.labelByLanguage).find(Boolean) ?? field.label
        : field.label;
}
function isRequiredField(field) {
    if (typeof field.isRequired === "boolean") {
        return field.isRequired;
    }
    const raw = String(field.required ?? "").trim().toLowerCase();
    return ["true", "yes", "1"].includes(raw);
}
function splitMultiValue(value) {
    if (!value.trim()) {
        return [];
    }
    if (value.includes(",")) {
        return value
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean);
    }
    return value
        .split(/\s+/u)
        .map((item) => item.trim())
        .filter(Boolean);
}
function buildChoiceAliasMap(field) {
    const aliases = new Map();
    for (const option of field.options ?? []) {
        const candidates = new Set([
            option.name,
            normalizeText(option.name),
            option.label,
            normalizeText(option.label),
            slugifyFieldName(option.label),
        ]);
        for (const candidate of candidates) {
            if (!candidate) {
                continue;
            }
            aliases.set(candidate, option.name);
        }
    }
    return aliases;
}
function resolveColumnMapping(schema, sourceColumn) {
    const normalized = normalizeText(sourceColumn);
    const slug = slugifyFieldName(sourceColumn);
    for (const field of schema.fields) {
        const label = extractFieldLabel(field);
        if (sourceColumn === field.name) {
            return {
                sourceColumn,
                targetField: field.name,
                targetLabel: label,
                status: "mapped",
                confidence: "high",
                reason: "Coincide exactamente con el nombre técnico del campo.",
            };
        }
        if (normalized === normalizeText(field.name) || slug === slugifyFieldName(field.name)) {
            return {
                sourceColumn,
                targetField: field.name,
                targetLabel: label,
                status: "mapped",
                confidence: "high",
                reason: "Coincide con el nombre técnico del campo tras normalización.",
            };
        }
        if (sourceColumn === label) {
            return {
                sourceColumn,
                targetField: field.name,
                targetLabel: label,
                status: "mapped",
                confidence: "high",
                reason: "Coincide exactamente con la etiqueta visible del campo.",
            };
        }
        if (normalized === normalizeText(label) || slug === slugifyFieldName(label)) {
            return {
                sourceColumn,
                targetField: field.name,
                targetLabel: label,
                status: "mapped",
                confidence: "medium",
                reason: "Coincide con la etiqueta del campo tras normalización.",
            };
        }
        for (const localized of Object.values(field.labelByLanguage ?? {})) {
            if (sourceColumn === localized) {
                return {
                    sourceColumn,
                    targetField: field.name,
                    targetLabel: label,
                    status: "mapped",
                    confidence: "high",
                    reason: "Coincide exactamente con una etiqueta localizada del campo.",
                };
            }
            if (normalized === normalizeText(localized) || slug === slugifyFieldName(localized)) {
                return {
                    sourceColumn,
                    targetField: field.name,
                    targetLabel: label,
                    status: "mapped",
                    confidence: "medium",
                    reason: "Coincide con una etiqueta localizada tras normalización.",
                };
            }
        }
    }
    return {
        sourceColumn,
        status: "unmapped",
        confidence: "none",
        reason: "No encontré un campo del formulario que coincida con esta columna.",
    };
}
function normalizeValue(field, rawValue, issues, rowNumber) {
    if (rawValue == null) {
        return undefined;
    }
    if (typeof rawValue === "string" && !rawValue.trim()) {
        return undefined;
    }
    const type = String(field.type ?? "").toLowerCase();
    if (type.startsWith("select_one")) {
        const choiceMap = buildChoiceAliasMap(field);
        const key = typeof rawValue === "string" ? rawValue.trim() : String(rawValue);
        const resolved = choiceMap.get(key) ?? choiceMap.get(normalizeText(key));
        if (!resolved) {
            issues.push({
                row: rowNumber,
                field: field.name,
                severity: "error",
                message: `El valor '${key}' no coincide con ninguna opción de '${extractFieldLabel(field)}'.`,
            });
            return key;
        }
        return resolved;
    }
    if (type.startsWith("select_multiple")) {
        const choiceMap = buildChoiceAliasMap(field);
        const values = Array.isArray(rawValue)
            ? rawValue.map((item) => String(item))
            : splitMultiValue(String(rawValue));
        const resolved = values.map((value) => {
            const normalized = choiceMap.get(value) ?? choiceMap.get(normalizeText(value));
            if (!normalized) {
                issues.push({
                    row: rowNumber,
                    field: field.name,
                    severity: "error",
                    message: `El valor '${value}' no coincide con ninguna opción múltiple de '${extractFieldLabel(field)}'.`,
                });
                return value;
            }
            return normalized;
        });
        return resolved.join(" ");
    }
    if (["integer", "decimal", "range"].some((token) => type.startsWith(token))) {
        const rawText = typeof rawValue === "number" ? String(rawValue) : String(rawValue).trim();
        if (!rawText) {
            return undefined;
        }
        const parsed = Number(rawText);
        if (Number.isNaN(parsed)) {
            issues.push({
                row: rowNumber,
                field: field.name,
                severity: "warning",
                message: `El valor '${rawText}' no parece numérico para '${extractFieldLabel(field)}'.`,
            });
            return rawValue;
        }
        return parsed;
    }
    if (type === "date" && rawValue instanceof Date) {
        return rawValue.toISOString().slice(0, 10);
    }
    return rawValue;
}
function parseJsonRecords(buffer) {
    const parsed = JSON.parse(buffer.toString("utf8"));
    let records;
    if (Array.isArray(parsed)) {
        records = parsed.filter((item) => !!item && typeof item === "object");
    }
    else if (parsed &&
        typeof parsed === "object" &&
        Array.isArray(parsed.records)) {
        records = parsed.records.filter((item) => !!item && typeof item === "object");
    }
    else if (parsed &&
        typeof parsed === "object" &&
        Array.isArray(parsed.results)) {
        records = parsed.results.filter((item) => !!item && typeof item === "object");
    }
    else {
        throw new Error("El archivo JSON debe contener un arreglo de registros o un objeto con 'records' o 'results'.");
    }
    const columns = [...new Set(records.flatMap((record) => Object.keys(record).map(normalizeHeader)))];
    return {
        columns,
        rows: records,
        sourceFormat: "json",
    };
}
function parseSheetRecords(buffer, sourceFormat) {
    const workbook = XLSX.read(buffer, { type: "buffer", raw: false });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
        throw new Error("El archivo no contiene hojas legibles.");
    }
    const sheet = workbook.Sheets[firstSheetName];
    if (!sheet) {
        throw new Error("No se pudo leer la primera hoja del archivo.");
    }
    const rows = XLSX.utils.sheet_to_json(sheet, {
        defval: "",
    });
    const columns = XLSX.utils.sheet_to_json(sheet, { header: 1, range: 0 })[0]
        ?.map(normalizeHeader)
        .filter(Boolean) ?? [];
    const repeatSheets = [];
    if (sourceFormat === "xlsx" && workbook.SheetNames.length > 1) {
        for (const extraSheetName of workbook.SheetNames.slice(1)) {
            if (extraSheetName.toLowerCase() === "instructions") {
                continue;
            }
            const extraSheet = workbook.Sheets[extraSheetName];
            if (!extraSheet) {
                continue;
            }
            const extraRows = XLSX.utils.sheet_to_json(extraSheet, {
                defval: "",
            });
            const extraColumns = XLSX.utils
                .sheet_to_json(extraSheet, { header: 1, range: 0 })[0]
                ?.map(normalizeHeader)
                .filter(Boolean) ?? [];
            if (extraColumns.length > 0) {
                repeatSheets.push({
                    sheetName: extraSheetName,
                    columns: extraColumns,
                    rows: extraRows,
                });
            }
        }
    }
    return {
        columns,
        rows,
        sourceFormat,
        ...(repeatSheets.length > 0 ? { repeatSheets } : {}),
    };
}
export function parseTabularRecords(buffer, fileName, mimeType) {
    const extension = extname(fileName).toLowerCase();
    if (mimeType === "application/json" || extension === ".json") {
        return parseJsonRecords(buffer);
    }
    return parseSheetRecords(buffer, extension === ".csv" || mimeType === "text/csv" ? "csv" : "xlsx");
}
const LINK_METADATA_COLUMNS = new Set([
    "_index",
    "_parent_index",
    "_submission__id",
    "_parent_table_name",
    "_id",
    "_uuid",
]);
function getRepeatFields(schema, repeatName) {
    return schema.fields.filter((field) => field.repeatPath &&
        field.repeatPath.length > 0 &&
        field.repeatPath[field.repeatPath.length - 1] === repeatName);
}
function resolveRepeatGroup(schema, candidateName) {
    const normalized = normalizeText(candidateName);
    const slug = slugifyFieldName(candidateName);
    for (const repeat of schema.repeats) {
        const joinedPath = repeat.path.join("/");
        const candidates = [
            repeat.name,
            repeat.name.slice(0, 31),
            repeat.label,
            joinedPath,
        ];
        if (candidates.some((item) => item === candidateName ||
            normalizeText(item) === normalized ||
            slugifyFieldName(item) === slug)) {
            return repeat;
        }
    }
    return undefined;
}
function resolveColumnMappingInFields(fields, sourceColumn) {
    const dummySchema = {
        projectUid: "",
        projectName: "",
        settings: {},
        fields,
        groups: [],
        repeats: [],
        choices: {},
        metadata: { totalQuestions: fields.length, languages: [] },
    };
    return resolveColumnMapping(dummySchema, sourceColumn);
}
function normalizeChildRows(repeatFields, rawRows, issues, rowOffset = 2) {
    const normalizedRows = [];
    for (const [idx, rawRow] of rawRows.entries()) {
        const rowNumber = idx + rowOffset;
        const childCanonical = {};
        for (const [rawKey, rawValue] of Object.entries(rawRow)) {
            const key = normalizeHeader(rawKey);
            if (!key || LINK_METADATA_COLUMNS.has(key.toLowerCase())) {
                continue;
            }
            const mapping = resolveColumnMappingInFields(repeatFields, key);
            if (mapping.status !== "mapped" || !mapping.targetField) {
                continue;
            }
            const field = repeatFields.find((item) => item.name === mapping.targetField);
            if (!field) {
                continue;
            }
            const value = normalizeValue(field, rawValue, issues, rowNumber);
            if (value !== undefined) {
                childCanonical[field.name] = value;
            }
        }
        for (const field of repeatFields.filter(isRequiredField)) {
            if (childCanonical[field.name] == null || childCanonical[field.name] === "") {
                issues.push({
                    row: rowNumber,
                    field: `${field.repeatPath?.join("/") ?? "repeat"}/${field.name}`,
                    severity: "error",
                    message: `Falta el campo obligatorio '${extractFieldLabel(field)}' en el grupo repetido.`,
                });
            }
        }
        if (Object.keys(childCanonical).length > 0) {
            normalizedRows.push(childCanonical);
        }
    }
    return normalizedRows;
}
function findSheetLinkKeys(mainColumns, childColumns) {
    const mainLower = new Map(mainColumns.map((c) => [c.toLowerCase(), c]));
    const childLower = new Map(childColumns.map((c) => [c.toLowerCase(), c]));
    if (mainLower.has("_index") && childLower.has("_parent_index")) {
        return { mainKey: mainLower.get("_index"), childKey: childLower.get("_parent_index") };
    }
    if (mainLower.has("_id") && childLower.has("_submission__id")) {
        return { mainKey: mainLower.get("_id"), childKey: childLower.get("_submission__id") };
    }
    for (const [lowerCol, origMain] of mainLower.entries()) {
        if (childLower.has(lowerCol)) {
            return { mainKey: origMain, childKey: childLower.get(lowerCol) };
        }
    }
    return undefined;
}
export function analyzeBulkRecords(schema, parsedFile, fileName, buffer) {
    const issues = [];
    const mappedColumns = new Set();
    const unknownColumns = new Set();
    const canonicalRecords = [];
    const mainFields = schema.fields.filter((field) => !field.repeatPath?.length);
    const columnMappings = parsedFile.columns.map((column) => {
        const repeatMatch = resolveRepeatGroup(schema, column);
        if (repeatMatch) {
            return {
                sourceColumn: column,
                targetField: repeatMatch.name,
                targetLabel: repeatMatch.label,
                status: "mapped",
                confidence: "high",
                reason: "Coincide con un grupo repetido del formulario.",
            };
        }
        return resolveColumnMappingInFields(mainFields, column);
    });
    const mappingBySource = new Map(columnMappings.map((mapping) => [mapping.sourceColumn, mapping]));
    const requiredFieldNames = new Set(mainFields.filter(isRequiredField).map((field) => field.name));
    const presentFieldNames = new Set();
    for (const [index, row] of parsedFile.rows.entries()) {
        const rowNumber = index + 2;
        const canonical = {};
        for (const [rawKey, rawValue] of Object.entries(row)) {
            const key = normalizeHeader(rawKey);
            if (!key) {
                continue;
            }
            if (LINK_METADATA_COLUMNS.has(key.toLowerCase())) {
                continue;
            }
            const repeatMatch = resolveRepeatGroup(schema, key);
            if (repeatMatch && Array.isArray(rawValue)) {
                const repeatFields = getRepeatFields(schema, repeatMatch.name);
                const normalizedChildren = normalizeChildRows(repeatFields, rawValue.filter((item) => !!item && typeof item === "object"), issues, rowNumber);
                canonical[repeatMatch.name] = normalizedChildren;
                mappedColumns.add(repeatMatch.name);
                presentFieldNames.add(repeatMatch.name);
                continue;
            }
            const mapping = mappingBySource.get(key) ?? resolveColumnMappingInFields(mainFields, key);
            if (mapping.status !== "mapped" || !mapping.targetField) {
                unknownColumns.add(key);
                continue;
            }
            const field = mainFields.find((item) => item.name === mapping.targetField);
            if (!field) {
                unknownColumns.add(key);
                continue;
            }
            mappedColumns.add(field.name);
            presentFieldNames.add(field.name);
            const value = normalizeValue(field, rawValue, issues, rowNumber);
            if (value !== undefined) {
                canonical[field.name] = value;
            }
        }
        for (const field of mainFields.filter(isRequiredField)) {
            if (canonical[field.name] == null || canonical[field.name] === "") {
                issues.push({
                    row: rowNumber,
                    field: field.name,
                    severity: "error",
                    message: `Falta el campo obligatorio '${extractFieldLabel(field)}'.`,
                });
            }
        }
        canonicalRecords.push(canonical);
    }
    // Vincular hojas de grupos repetidos en XLSX multi-hoja
    if (parsedFile.repeatSheets?.length && schema.repeats.length > 0) {
        for (const repeatSheet of parsedFile.repeatSheets) {
            const repeatMatch = resolveRepeatGroup(schema, repeatSheet.sheetName);
            if (!repeatMatch) {
                continue;
            }
            const linkKeys = findSheetLinkKeys(parsedFile.columns, repeatSheet.columns);
            if (!linkKeys) {
                issues.push({
                    row: 1,
                    field: repeatMatch.name,
                    severity: "warning",
                    message: `La hoja '${repeatSheet.sheetName}' coincide con el grupo repetido '${repeatMatch.name}', pero no tiene columna de enlace (_parent_index/_index o llave común).`,
                });
                continue;
            }
            const repeatFields = getRepeatFields(schema, repeatMatch.name);
            const childrenByParentKey = new Map();
            for (const childRow of repeatSheet.rows) {
                const parentKeyVal = String(childRow[linkKeys.childKey] ?? "").trim();
                if (!parentKeyVal) {
                    continue;
                }
                const group = childrenByParentKey.get(parentKeyVal) ?? [];
                group.push(childRow);
                childrenByParentKey.set(parentKeyVal, group);
            }
            const matchedParentKeys = new Set();
            for (const [rowIndex, parentRawRow] of parsedFile.rows.entries()) {
                const parentKeyVal = String(parentRawRow[linkKeys.mainKey] ?? "").trim();
                if (!parentKeyVal) {
                    continue;
                }
                const childRows = childrenByParentKey.get(parentKeyVal);
                if (!childRows?.length) {
                    continue;
                }
                matchedParentKeys.add(parentKeyVal);
                const normalizedChildren = normalizeChildRows(repeatFields, childRows, issues, 2);
                const targetRecord = canonicalRecords[rowIndex];
                if (targetRecord) {
                    targetRecord[repeatMatch.name] = normalizedChildren;
                }
            }
            for (const orphanKey of childrenByParentKey.keys()) {
                if (!matchedParentKeys.has(orphanKey)) {
                    issues.push({
                        row: 1,
                        field: repeatMatch.name,
                        severity: "warning",
                        message: `Hoja '${repeatSheet.sheetName}': hay filas con ${linkKeys.childKey}='${orphanKey}' sin registro padre correspondiente.`,
                    });
                }
            }
            mappedColumns.add(repeatMatch.name);
        }
    }
    const missingRequiredFields = [...requiredFieldNames].filter((fieldName) => !presentFieldNames.has(fieldName));
    for (const fieldName of missingRequiredFields) {
        issues.push({
            row: 1,
            field: fieldName,
            severity: "error",
            message: `La columna requerida '${fieldName}' no aparece en el archivo.`,
        });
    }
    return {
        fileName,
        sourceFormat: parsedFile.sourceFormat,
        totalRows: parsedFile.rows.length,
        totalColumns: parsedFile.columns.length,
        columns: parsedFile.columns,
        mappedColumns: [...mappedColumns],
        unknownColumns: [...unknownColumns],
        columnMappings,
        missingRequiredFields,
        records: canonicalRecords,
        sample: canonicalRecords.slice(0, 3),
        errors: issues.filter((issue) => issue.severity === "error").slice(0, 100),
        warnings: issues.filter((issue) => issue.severity === "warning").slice(0, 100),
        fileHash: createHash("sha256").update(buffer).digest("hex"),
    };
}
export function createTemplateWorkbook(schema) {
    const workbook = XLSX.utils.book_new();
    const mainFields = schema.fields.filter((field) => !field.repeatPath?.length);
    const hasRepeats = schema.repeats.length > 0;
    const headers = [
        ...(hasRepeats ? ["_index"] : []),
        ...mainFields.map((field) => field.name),
    ];
    const instructions = schema.fields.map((field) => ({
        field: field.name,
        label: field.label,
        type: field.type,
        required: field.isRequired ? "yes" : "no",
        options: (field.options ?? []).map((option) => option.name).join(", "),
        label_options: (field.options ?? []).map((option) => option.label).join(", "),
        group: field.groupPath?.join("/") ?? "",
        repeat: field.repeatPath?.join("/") ?? "",
    }));
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet([Object.fromEntries(headers.map((header) => [header, ""]))]), "data_template");
    for (const repeat of schema.repeats) {
        const repeatFields = getRepeatFields(schema, repeat.name);
        const repeatHeaders = ["_parent_index", ...repeatFields.map((field) => field.name)];
        const sheetName = repeat.name.slice(0, 31);
        XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet([Object.fromEntries(repeatHeaders.map((header) => [header, ""]))]), sheetName);
    }
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(instructions), "instructions");
    return XLSX.write(workbook, {
        type: "buffer",
        bookType: "xlsx",
    });
}
export function createTemplateCsv(schema) {
    const headers = schema.fields.map((field) => field.name).join(",");
    return Buffer.from(`${headers}\n`, "utf8");
}
export function describeLocalizedText(value) {
    if (typeof value === "string") {
        return { text: value };
    }
    const byLanguage = asLanguageMap(value);
    if (!byLanguage) {
        return { text: String(value ?? "") };
    }
    const text = Object.values(byLanguage).find(Boolean) ?? "";
    return {
        text,
        byLanguage,
    };
}
//# sourceMappingURL=bulkSubmissions.js.map