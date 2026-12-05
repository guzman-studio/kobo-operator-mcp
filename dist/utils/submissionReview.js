import { isMetadataField } from "./fieldNormalizer.js";
import { isSubmissionValueEmpty } from "./submissionQuery.js";
function previewSubmission(submission) {
    const preview = {};
    for (const [key, value] of Object.entries(submission)) {
        if (isMetadataField(key) || value == null || value === "") {
            continue;
        }
        preview[key] = String(value);
        if (Object.keys(preview).length >= 4) {
            break;
        }
    }
    return preview;
}
export function buildDuplicateGroups(submissions, matchBy) {
    const groups = new Map();
    for (const submission of submissions) {
        const values = matchBy.map((field) => String(submission[field] ?? "").trim());
        if (values.some((value) => !value)) {
            continue;
        }
        const key = values.join("||");
        const current = groups.get(key) ?? [];
        current.push(submission);
        groups.set(key, current);
    }
    return [...groups.entries()]
        .filter(([, candidates]) => candidates.length > 1)
        .map(([matchKey, candidates]) => ({
        matchKey,
        matchBy,
        submissions: candidates,
    }));
}
export function collectQualityIssues(submission, schema, rules, duplicateGroups = []) {
    const issues = [];
    const activeRules = rules.length > 0 ? rules : [{ kind: "required_fields" }];
    for (const rule of activeRules) {
        if (rule.kind === "required_fields") {
            for (const field of schema.fields.filter((item) => item.isRequired)) {
                if (isSubmissionValueEmpty(submission[field.name])) {
                    issues.push({
                        code: `required:${field.name}`,
                        severity: "error",
                        field: field.name,
                        ruleKind: rule.kind,
                        message: `Falta el campo obligatorio '${field.label}'.`,
                    });
                }
            }
        }
        if (rule.kind === "key_fields_not_empty") {
            for (const fieldName of rule.fields ?? []) {
                if (isSubmissionValueEmpty(submission[fieldName])) {
                    issues.push({
                        code: `key_empty:${fieldName}`,
                        severity: "error",
                        field: fieldName,
                        ruleKind: rule.kind,
                        message: `El campo clave '${fieldName}' está vacío.`,
                    });
                }
            }
        }
        if (rule.kind === "missing_media") {
            const targetFields = rule.fields ?? Object.keys(submission).filter((key) => /foto|image|audio|media|file/iu.test(key));
            if (targetFields.length > 0 && targetFields.every((fieldName) => isSubmissionValueEmpty(submission[fieldName]))) {
                issues.push({
                    code: "missing_media",
                    severity: "warning",
                    ruleKind: rule.kind,
                    message: "No encontré evidencia multimedia en los campos esperados.",
                });
            }
        }
        if (rule.kind === "missing_gps") {
            const lat = submission.lat ?? submission.latitude ?? submission._geolocation_latitude;
            const lon = submission.lon ?? submission.longitude ?? submission._geolocation_longitude;
            const combined = submission._geolocation ?? submission.gps ?? submission.geopoint;
            if (isSubmissionValueEmpty(lat) || isSubmissionValueEmpty(lon)) {
                if (isSubmissionValueEmpty(combined)) {
                    issues.push({
                        code: "missing_gps",
                        severity: "warning",
                        ruleKind: rule.kind,
                        message: "No encontré coordenadas GPS en el registro.",
                    });
                }
            }
        }
        if (rule.kind === "duplicates" && rule.matchBy?.length) {
            const matchKey = rule.matchBy.map((field) => String(submission[field] ?? "").trim()).join("||");
            if (matchKey &&
                duplicateGroups.some((group) => group.matchKey === matchKey &&
                    group.submissions.some((candidate) => candidate._id === submission._id))) {
                issues.push({
                    code: "duplicate_candidate",
                    severity: "warning",
                    ruleKind: rule.kind,
                    message: `El registro parece duplicado según ${rule.matchBy.join(", ")}.`,
                });
            }
        }
        if (rule.kind === "numeric_range" && rule.field) {
            const rawValue = submission[rule.field];
            if (!isSubmissionValueEmpty(rawValue)) {
                const numericValue = Number(rawValue);
                if (!Number.isNaN(numericValue)) {
                    if ((rule.min != null && numericValue < rule.min) || (rule.max != null && numericValue > rule.max)) {
                        issues.push({
                            code: `numeric_range:${rule.field}`,
                            severity: "warning",
                            field: rule.field,
                            ruleKind: rule.kind,
                            message: `El valor de '${rule.field}' (${numericValue}) está fuera del rango esperado.`,
                        });
                    }
                }
            }
        }
        if (rule.kind === "invalid_id_value" && rule.field) {
            const rawValue = submission[rule.field];
            const strValue = String(rawValue ?? "").trim();
            const invalidDefaults = ["0", "999", "9999", "99999", "NA", "N/A", "na", "n/a", "000", "0000", "00000000", "PRUEBA", "TEST", "prueba", "test"];
            const invalidValues = rule.invalidValues ?? invalidDefaults;
            if (isSubmissionValueEmpty(rawValue)) {
                issues.push({
                    code: `invalid_id:empty:${rule.field}`,
                    severity: "error",
                    field: rule.field,
                    ruleKind: rule.kind,
                    message: `El campo ID '${rule.field}' está vacío.`,
                });
            }
            else if (invalidValues.map(v => v.toLowerCase()).includes(strValue.toLowerCase())) {
                issues.push({
                    code: `invalid_id:bad_value:${rule.field}`,
                    severity: "error",
                    field: rule.field,
                    ruleKind: rule.kind,
                    message: `El campo ID '${rule.field}' tiene un valor inválido: '${strValue}'.`,
                });
            }
            else if (rule.expectedLength != null && /^\d+$/.test(strValue) && strValue.length !== rule.expectedLength) {
                issues.push({
                    code: `invalid_id:wrong_length:${rule.field}`,
                    severity: "warning",
                    field: rule.field,
                    ruleKind: rule.kind,
                    message: `El campo ID '${rule.field}' tiene ${strValue.length} dígitos, se esperan ${rule.expectedLength}.`,
                });
            }
        }
        if (rule.kind === "invalid_name_value" && rule.field) {
            const rawValue = submission[rule.field];
            const strValue = String(rawValue ?? "").trim();
            const junkNames = ["test", "prueba", "n/a", "na", "sin nombre", "sin_nombre", "xxx", "aaa", "000"];
            if (isSubmissionValueEmpty(rawValue)) {
                issues.push({
                    code: `invalid_name:empty:${rule.field}`,
                    severity: "error",
                    field: rule.field,
                    ruleKind: rule.kind,
                    message: `El campo nombre '${rule.field}' está vacío.`,
                });
            }
            else if (junkNames.some(j => strValue.toLowerCase() === j)) {
                issues.push({
                    code: `invalid_name:junk:${rule.field}`,
                    severity: "error",
                    field: rule.field,
                    ruleKind: rule.kind,
                    message: `El campo nombre '${rule.field}' tiene un valor de prueba/junk: '${strValue}'.`,
                });
            }
        }
        if (rule.kind === "gps_low_precision") {
            const accuracy = submission._accuracy ?? submission.accuracy ?? submission._geolocation_precision;
            if (!isSubmissionValueEmpty(accuracy)) {
                const numericAccuracy = Number(accuracy);
                const threshold = rule.maxAccuracyMeters ?? 30;
                if (!Number.isNaN(numericAccuracy) && numericAccuracy > threshold) {
                    issues.push({
                        code: "gps_low_precision",
                        severity: "warning",
                        ruleKind: rule.kind,
                        message: `GPS con baja precisión: ${numericAccuracy}m (umbral: ${threshold}m).`,
                    });
                }
            }
        }
        if (rule.kind === "gps_out_of_bounds" && rule.boundingBox) {
            const lat = Number(submission.lat ?? submission.latitude ?? submission._geolocation_latitude ?? NaN);
            const lon = Number(submission.lon ?? submission.longitude ?? submission._geolocation_longitude ?? NaN);
            const { minLat, maxLat, minLon, maxLon } = rule.boundingBox;
            if (!Number.isNaN(lat) && !Number.isNaN(lon)) {
                if (lat < minLat || lat > maxLat || lon < minLon || lon > maxLon) {
                    issues.push({
                        code: "gps_out_of_bounds",
                        severity: "warning",
                        ruleKind: rule.kind,
                        message: `GPS fuera del área esperada: lat=${lat}, lon=${lon}.`,
                    });
                }
            }
        }
    }
    return issues;
}
export function buildReviewQueue(submissions, schema, rules) {
    const duplicateGroups = rules
        .filter((rule) => rule.kind === "duplicates" && rule.matchBy?.length)
        .flatMap((rule) => buildDuplicateGroups(submissions, rule.matchBy ?? []));
    return submissions
        .map((submission) => {
        const issues = collectQualityIssues(submission, schema, rules, duplicateGroups);
        if (issues.length === 0) {
            return undefined;
        }
        return {
            submissionId: String(submission._id),
            issueCount: issues.length,
            highestSeverity: issues.some((issue) => issue.severity === "error") ? "error" : "warning",
            issues,
            preview: previewSubmission(submission),
        };
    })
        .filter((item) => Boolean(item))
        .sort((left, right) => right.issueCount - left.issueCount);
}
export function buildDistribution(submissions, field, topN = 10) {
    const counts = new Map();
    for (const submission of submissions) {
        const rawValue = submission[field];
        const values = Array.isArray(rawValue) ? rawValue : [rawValue];
        for (const value of values) {
            const key = String(value ?? "vacío");
            counts.set(key, (counts.get(key) ?? 0) + 1);
        }
    }
    return [...counts.entries()]
        .map(([value, count]) => ({ value, count }))
        .sort((left, right) => right.count - left.count)
        .slice(0, topN);
}
export function buildGroupCounts(submissions, groupBy) {
    const counts = new Map();
    for (const submission of submissions) {
        const values = Object.fromEntries(groupBy.map((field) => [field, String(submission[field] ?? "vacío")]));
        const key = groupBy.map((field) => values[field]).join("||");
        const current = counts.get(key) ?? { values, count: 0 };
        current.count += 1;
        counts.set(key, current);
    }
    return [...counts.entries()]
        .map(([key, value]) => ({
        key,
        values: value.values,
        count: value.count,
    }))
        .sort((left, right) => right.count - left.count);
}
export function buildValidationSummary(submissions) {
    return buildDistribution(submissions.map((submission) => ({
        ...submission,
        __validation: submission._validation_status?.label ?? submission._validation_status?.uid ?? "sin_estado",
    })), "__validation", 20).map((item) => ({
        status: item.value,
        count: item.count,
    }));
}
export function buildLineage(submissionId, auditBatches, logs) {
    const auditEvents = auditBatches
        .filter((batch) => batch.entries.some((entry) => entry.submissionId === submissionId))
        .map((batch) => ({
        source: "mcp",
        timestamp: batch.createdAt,
        action: batch.toolName,
        detail: batch.summary,
    }));
    const logEvents = logs
        .filter((entry) => JSON.stringify(entry).includes(submissionId))
        .map((entry) => ({
        source: "kobo",
        timestamp: String(entry.date_created ?? ""),
        action: entry.action,
        detail: entry.actor ? `actor=${entry.actor}` : "sin detalle",
    }));
    return [...auditEvents, ...logEvents].sort((left, right) => right.timestamp.localeCompare(left.timestamp));
}
export function mergeSubmissionRecords(primary, secondaryRecords, strategy) {
    const merged = {};
    const candidates = strategy === "source_wins" ? secondaryRecords : secondaryRecords.slice().reverse();
    for (const record of candidates) {
        for (const [field, value] of Object.entries(record)) {
            if (isMetadataField(field)) {
                continue;
            }
            if (strategy === "source_wins") {
                if (!isSubmissionValueEmpty(value)) {
                    merged[field] = value;
                }
                continue;
            }
            if (isSubmissionValueEmpty(primary[field]) && isSubmissionValueEmpty(merged[field]) && !isSubmissionValueEmpty(value)) {
                merged[field] = value;
            }
        }
    }
    return merged;
}
//# sourceMappingURL=submissionReview.js.map