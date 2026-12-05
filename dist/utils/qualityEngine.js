import { normalizeText } from "./fieldNormalizer.js";
const CONFIDENCE_RANK = { baja: 0, media: 1, alta: 2 };
// ───────────────────────────── helpers de texto ─────────────────────────────
export function text(value) {
    if (value == null) {
        return "";
    }
    if (Array.isArray(value)) {
        return value.map(text).filter(Boolean).join(" ").trim();
    }
    if (typeof value === "object") {
        return "";
    }
    return String(value).trim();
}
function stripAccents(value) {
    return value.normalize("NFD").replace(/[̀-ͯ]/gu, "");
}
export function applyNormalizers(value, normalizers) {
    let out = value;
    for (const normalizer of normalizers) {
        switch (normalizer) {
            case "trim":
                out = out.trim();
                break;
            case "collapse_spaces":
                out = out.replace(/\s+/gu, " ").trim();
                break;
            case "digits_only":
                out = out.replace(/\D+/gu, "");
                break;
            case "remove_separators":
                out = out.replace(/[\s\-_.\/]+/gu, "");
                break;
            case "uppercase":
                out = out.toUpperCase();
                break;
            case "lowercase":
                out = out.toLowerCase();
                break;
            case "strip_accents":
                out = stripAccents(out);
                break;
            case "title_case":
                out = out
                    .toLowerCase()
                    .replace(/(^|\s)(\p{L})/gu, (_m, space, letter) => space + letter.toUpperCase());
                break;
        }
    }
    return out;
}
function levenshtein(a, b) {
    if (a === b) {
        return 0;
    }
    if (a.length === 0) {
        return b.length;
    }
    if (b.length === 0) {
        return a.length;
    }
    let previous = Array.from({ length: b.length + 1 }, (_v, index) => index);
    for (let i = 1; i <= a.length; i += 1) {
        const current = [i];
        for (let j = 1; j <= b.length; j += 1) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            current[j] = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + cost);
        }
        previous = current;
    }
    return previous[b.length];
}
function ratio(a, b) {
    const longest = Math.max(a.length, b.length);
    return longest === 0 ? 1 : 1 - levenshtein(a, b) / longest;
}
/**
 * Similitud 0-1 entre dos textos, insensible a tildes, mayúsculas, puntuación y orden de palabras
 * ("PEREZ LOPEZ JUAN" ≈ "Juan Pérez López"). Tolera errores de digitación por palabra.
 */
export function similarity(left, right) {
    const a = normalizeText(left);
    const b = normalizeText(right);
    if (!a && !b) {
        return 1;
    }
    if (!a || !b) {
        return 0;
    }
    if (a === b) {
        return 1;
    }
    const sortedA = a.split(" ").sort().join(" ");
    const sortedB = b.split(" ").sort().join(" ");
    const wholeScore = Math.max(ratio(a, b), ratio(sortedA, sortedB));
    const tokensA = a.split(" ");
    const tokensB = b.split(" ");
    const [short, long] = tokensA.length <= tokensB.length ? [tokensA, tokensB] : [tokensB, tokensA];
    const pool = [...long];
    let matched = 0;
    for (const token of short) {
        let bestIndex = -1;
        let best = 0;
        pool.forEach((candidate, index) => {
            const score = ratio(token, candidate);
            if (score > best) {
                best = score;
                bestIndex = index;
            }
        });
        if (bestIndex >= 0 && best >= 0.8) {
            matched += best;
            pool.splice(bestIndex, 1);
        }
    }
    // Penaliza palabras sobrantes de ambos lados (un apellido de más no es "igual").
    const tokenScore = matched / Math.max(short.length, long.length);
    return Math.max(wholeScore, tokenScore);
}
// ───────────────────────────── acceso a campos ─────────────────────────────
export class FieldResolver {
    exact = new Set();
    byTail = new Map();
    byNormalized = new Map();
    unresolved = new Set();
    constructor(records) {
        for (const record of records) {
            for (const key of Object.keys(record)) {
                if (this.exact.has(key)) {
                    continue;
                }
                this.exact.add(key);
                const tail = key.split("/").pop() ?? key;
                this.byTail.set(tail, [...(this.byTail.get(tail) ?? []), key]);
                const normalized = normalizeText(tail);
                this.byNormalized.set(normalized, [...(this.byNormalized.get(normalized) ?? []), key]);
            }
        }
    }
    /** Devuelve la clave real del registro para el nombre pedido (ruta completa, último tramo o etiqueta). */
    resolve(name) {
        if (this.exact.has(name)) {
            return name;
        }
        const tail = this.byTail.get(name);
        if (tail?.length === 1) {
            return tail[0];
        }
        const normalized = this.byNormalized.get(normalizeText(name.split("/").pop() ?? name));
        if (normalized?.length === 1) {
            return normalized[0];
        }
        this.unresolved.add(name);
        return undefined;
    }
}
export function currentStatusOf(record) {
    const raw = record._validation_status;
    const uid = raw && typeof raw === "object"
        ? String(raw.uid ?? raw.label ?? "")
        : String(raw ?? "");
    const value = uid.toLowerCase();
    if (!value || value === "null" || value === "{}") {
        return "unset";
    }
    if (value.includes("not_approved") || value.includes("no aprobado") || value.includes("rejected")) {
        return "not_approved";
    }
    if (value.includes("approved") || value.includes("aprobado")) {
        return "approved";
    }
    if (value.includes("on_hold") || value.includes("en espera") || value.includes("pending")) {
        return "pending";
    }
    return "unset";
}
export function setFix(working, key, value, issue, current) {
    working.view[key] = value;
    working.patch[key] = value;
    working.issues.push({ ...issue, field: key, current, suggested: value, fixable: true });
}
function comparable(value) {
    const raw = text(value);
    if (!raw) {
        return undefined;
    }
    const asNumber = Number(raw.replace(",", "."));
    if (Number.isFinite(asNumber) && /^-?\d+([.,]\d+)?$/u.test(raw)) {
        return asNumber;
    }
    const asDate = Date.parse(raw);
    return Number.isNaN(asDate) ? undefined : asDate;
}
function applyFieldRules(working, rules, resolver) {
    rules.forEach((rule, index) => {
        const ruleId = `${rule.kind}#${index + 1}`;
        const onFail = "onFail" in rule && rule.onFail ? rule.onFail : "hold";
        if (rule.kind === "date_order") {
            const beforeKey = resolver.resolve(rule.before);
            const afterKey = resolver.resolve(rule.after);
            if (!beforeKey || !afterKey) {
                return;
            }
            const before = comparable(working.view[beforeKey]);
            const after = comparable(working.view[afterKey]);
            if (before !== undefined && after !== undefined && before > after) {
                working.issues.push({
                    rule: ruleId,
                    field: beforeKey,
                    severity: "error",
                    message: `'${beforeKey}' (${text(working.view[beforeKey])}) es posterior a '${afterKey}' (${text(working.view[afterKey])}).`,
                    fixable: false,
                    onFail,
                });
            }
            return;
        }
        const key = resolver.resolve(rule.field);
        if (!key) {
            return;
        }
        const raw = text(working.view[key]);
        switch (rule.kind) {
            case "required":
                if (!raw) {
                    working.issues.push({
                        rule: ruleId,
                        field: key,
                        severity: "error",
                        message: rule.note ?? `Falta el valor obligatorio de '${key}'.`,
                        fixable: false,
                        onFail,
                    });
                }
                break;
            case "format": {
                if (!raw) {
                    break;
                }
                let value = raw;
                if (rule.normalize?.length) {
                    value = applyNormalizers(raw, rule.normalize);
                }
                const lengthOk = (rule.length?.min === undefined || value.length >= rule.length.min) &&
                    (rule.length?.max === undefined || value.length <= rule.length.max);
                const patternOk = !rule.pattern || new RegExp(rule.pattern, "u").test(value);
                if (lengthOk && patternOk) {
                    if (value !== raw) {
                        setFix(working, key, value, {
                            rule: ruleId,
                            severity: "warning",
                            message: `Formato normalizado en '${key}'.`,
                            confidence: "alta",
                            onFail,
                        }, raw);
                    }
                }
                else {
                    working.issues.push({
                        rule: ruleId,
                        field: key,
                        severity: "error",
                        message: rule.note ??
                            `'${key}' no cumple el formato esperado${rule.pattern ? ` (${rule.pattern})` : ""}${rule.length ? ` longitud ${rule.length.min ?? 0}-${rule.length.max ?? "∞"}` : ""}.`,
                        current: raw,
                        fixable: false,
                        onFail,
                    });
                }
                break;
            }
            case "allowed": {
                if (!raw) {
                    break;
                }
                if (rule.values.includes(raw)) {
                    break;
                }
                const aliasHit = Object.entries(rule.aliases ?? {}).find(([alias]) => normalizeText(alias) === normalizeText(raw));
                const ciHits = rule.values.filter((value) => normalizeText(value) === normalizeText(raw));
                const target = aliasHit?.[1] ?? (ciHits.length === 1 ? ciHits[0] : undefined);
                if (target && rule.values.includes(target)) {
                    setFix(working, key, target, {
                        rule: ruleId,
                        severity: "warning",
                        message: `Valor equivalente homologado en '${key}'.`,
                        confidence: "alta",
                        onFail,
                    }, raw);
                    break;
                }
                const close = rule.values
                    .map((value) => ({ value, score: similarity(value, raw) }))
                    .sort((a, b) => b.score - a.score)[0];
                working.issues.push({
                    rule: ruleId,
                    field: key,
                    severity: "error",
                    message: `'${raw}' no está entre los valores permitidos de '${key}'.`,
                    current: raw,
                    suggested: close && close.score >= 0.7 ? close.value : undefined,
                    confidence: close && close.score >= 0.7 ? "media" : undefined,
                    fixable: Boolean(close && close.score >= 0.7),
                    onFail,
                });
                break;
            }
            case "range": {
                if (!raw) {
                    break;
                }
                const value = comparable(raw);
                const min = rule.min === undefined ? undefined : comparable(rule.min);
                const max = rule.max === undefined ? undefined : comparable(rule.max);
                if (value === undefined || (min !== undefined && value < min) || (max !== undefined && value > max)) {
                    working.issues.push({
                        rule: ruleId,
                        field: key,
                        severity: "error",
                        message: `'${key}' = ${raw} está fuera del rango permitido [${rule.min ?? "-∞"}, ${rule.max ?? "∞"}].`,
                        current: raw,
                        fixable: false,
                        onFail,
                    });
                }
                break;
            }
            case "regex_replace": {
                if (!raw) {
                    break;
                }
                const replaced = raw.replace(new RegExp(rule.pattern, rule.flags ?? "gu"), rule.replacement);
                if (replaced !== raw) {
                    setFix(working, key, replaced, {
                        rule: ruleId,
                        severity: "warning",
                        message: `Reemplazo solicitado aplicado en '${key}'.`,
                        confidence: "alta",
                        onFail,
                    }, raw);
                }
                break;
            }
            case "set_value": {
                if (rule.when) {
                    const whenKey = resolver.resolve(rule.when.field);
                    if (!whenKey) {
                        break;
                    }
                    const whenValue = text(working.view[whenKey]);
                    const matches = rule.when.isEmpty !== undefined
                        ? (whenValue === "") === rule.when.isEmpty
                        : rule.when.equals !== undefined &&
                            normalizeText(whenValue) === normalizeText(rule.when.equals);
                    if (!matches) {
                        break;
                    }
                }
                const target = String(rule.value);
                if (raw !== target) {
                    setFix(working, key, target, {
                        rule: ruleId,
                        severity: "warning",
                        message: `Valor fijado por instrucción del usuario en '${key}'.`,
                        confidence: "alta",
                        onFail,
                    }, raw);
                }
                break;
            }
        }
    });
}
function completeness(working) {
    return Object.entries(working.view).filter(([key, value]) => !key.startsWith("_") && text(value) !== "").length;
}
function applyIdentity(all, identity, resolver, plan) {
    const same = identity.sameThreshold ?? plan.sameThreshold ?? 0.9;
    const keyKeys = identity.keyFields.map((field) => resolver.resolve(field));
    const confirmKeys = (identity.confirmFields ?? []).map((field) => resolver.resolve(field));
    const verdicts = new Map();
    if (keyKeys.some((key) => !key)) {
        return verdicts;
    }
    const keyOf = (working) => keyKeys.map((key) => normalizeText(text(working.view[key]))).join("|");
    const groups = new Map();
    for (const working of all) {
        const key = keyOf(working);
        if (!key.replace(/\|/gu, "")) {
            continue;
        }
        groups.set(key, [...(groups.get(key) ?? []), working]);
    }
    const timeOf = (working) => text(working.record._submission_time);
    for (const [key, members] of groups) {
        if (members.length < 2) {
            continue;
        }
        const sorted = [...members].sort((a, b) => {
            if (identity.keep === "latest") {
                return timeOf(b).localeCompare(timeOf(a));
            }
            if (identity.keep === "earliest") {
                return timeOf(a).localeCompare(timeOf(b));
            }
            return completeness(b) - completeness(a) || timeOf(a).localeCompare(timeOf(b));
        });
        const keeper = sorted[0];
        for (const other of sorted.slice(1)) {
            const mismatches = [];
            let minScore = 1;
            confirmKeys.forEach((confirmKey, index) => {
                if (!confirmKey) {
                    return;
                }
                const left = text(keeper.view[confirmKey]);
                const right = text(other.view[confirmKey]);
                if (!left || !right) {
                    return;
                }
                const score = similarity(left, right);
                minScore = Math.min(minScore, score);
                if (score < same) {
                    mismatches.push(`${identity.confirmFields[index]}: '${left}' vs '${right}'`);
                }
            });
            const label = identity.keyFields.join("+");
            if (mismatches.length === 0 && confirmKeys.some(Boolean)) {
                verdicts.set(other.id, { duplicateOf: keeper.id, confirmed: true });
                other.issues.push({
                    rule: "identity.duplicate",
                    severity: "error",
                    message: `Duplicado confirmado de ${keeper.id}: misma clave (${label}=${key}) y datos de confirmación coinciden (similitud mínima ${(minScore * 100).toFixed(0)}%).`,
                    fixable: false,
                    onFail: "not_approved",
                });
            }
            else if (mismatches.length === 0) {
                // Sin campos de confirmación no se puede afirmar que sea la misma persona.
                other.issues.push({
                    rule: "identity.duplicate_unconfirmed",
                    severity: "error",
                    message: `Clave repetida (${label}=${key}) con ${keeper.id}; no hay campos de confirmación para decidir si es la misma persona.`,
                    fixable: false,
                    onFail: "hold",
                });
            }
            else {
                const conflict = {
                    rule: "identity.key_conflict",
                    severity: "error",
                    message: `Misma clave (${label}=${key}) que ${keeper.id} pero datos distintos → posible clave mal digitada. ${mismatches.join("; ")}`,
                    fixable: false,
                    onFail: "hold",
                };
                other.issues.push(conflict);
                keeper.issues.push({
                    ...conflict,
                    message: `Misma clave (${label}=${key}) que ${other.id} pero datos distintos → posible clave mal digitada. ${mismatches.join("; ")}`,
                });
            }
        }
    }
    if (identity.flagSameConfirmDifferentKey && confirmKeys.every(Boolean) && confirmKeys.length > 0) {
        const bySignature = new Map();
        for (const working of all) {
            const signature = confirmKeys.map((key) => normalizeText(text(working.view[key]))).join("|");
            if (!signature.replace(/\|/gu, "")) {
                continue;
            }
            bySignature.set(signature, [...(bySignature.get(signature) ?? []), working]);
        }
        for (const members of bySignature.values()) {
            const distinctKeys = new Set(members.map(keyOf));
            if (members.length > 1 && distinctKeys.size > 1) {
                for (const working of members) {
                    working.issues.push({
                        rule: "identity.same_person_different_key",
                        severity: "error",
                        message: `Mismos datos de confirmación que ${members
                            .filter((item) => item !== working)
                            .map((item) => item.id)
                            .join(", ")} pero con clave distinta (${identity.keyFields.join("+")}).`,
                        fixable: false,
                        onFail: "hold",
                    });
                }
            }
        }
    }
    return verdicts;
}
function applyReference(all, reference, resolver, plan) {
    const same = plan.sameThreshold ?? 0.9;
    const probable = plan.probableThreshold ?? 0.75;
    const refName = reference.name ?? "tabla maestra";
    const recordKey = resolver.resolve(reference.recordKeyField);
    if (!recordKey) {
        return;
    }
    const index = new Map();
    for (const row of reference.rows) {
        const key = normalizeText(text(row[reference.keyColumn]));
        if (key) {
            index.set(key, [...(index.get(key) ?? []), row]);
        }
    }
    for (const working of all) {
        const keyValue = normalizeText(text(working.view[recordKey]));
        if (!keyValue) {
            continue;
        }
        const matches = index.get(keyValue) ?? [];
        if (matches.length === 0) {
            if (reference.requireKeyInReference) {
                working.issues.push({
                    rule: "reference.key_missing",
                    field: recordKey,
                    severity: "error",
                    message: `'${text(working.view[recordKey])}' no existe en ${refName}.`,
                    current: text(working.view[recordKey]),
                    fixable: false,
                    onFail: "hold",
                });
            }
            continue;
        }
        if (matches.length > 1) {
            working.issues.push({
                rule: "reference.key_ambiguous",
                field: recordKey,
                severity: "error",
                message: `La clave '${text(working.view[recordKey])}' aparece ${matches.length} veces en ${refName}; no se puede contrastar sin ambigüedad.`,
                fixable: false,
                onFail: "hold",
            });
            continue;
        }
        const row = matches[0];
        for (const compare of reference.compare) {
            const fieldKey = resolver.resolve(compare.recordField);
            if (!fieldKey) {
                continue;
            }
            const have = text(working.view[fieldKey]);
            const want = text(row[compare.referenceColumn]);
            if (!want) {
                continue;
            }
            const score = compare.mode === "exact"
                ? normalizeText(have) === normalizeText(want)
                    ? 1
                    : 0
                : similarity(have, want);
            if (have && score >= 1 - 1e-9) {
                continue;
            }
            if (have && score >= same && compare.fixFromReference) {
                setFix(working, fieldKey, want, {
                    rule: "reference.align",
                    severity: "warning",
                    message: `'${fieldKey}' difiere levemente de ${refName} (similitud ${(score * 100).toFixed(0)}%); se alinea al valor oficial.`,
                    confidence: "alta",
                    onFail: "hold",
                }, have);
            }
            else if (!have && compare.fixFromReference) {
                // Rellenar desde la maestra solo se propone (confianza media): exige revisión humana.
                working.issues.push({
                    rule: "reference.fill",
                    field: fieldKey,
                    severity: "error",
                    message: `'${fieldKey}' vacío; ${refName} lo tiene para la clave ${text(working.view[recordKey])}.`,
                    current: "",
                    suggested: want,
                    confidence: "media",
                    fixable: true,
                    onFail: "hold",
                });
            }
            else {
                const level = score >= probable ? "parecido" : "distinto";
                working.issues.push({
                    rule: "reference.mismatch",
                    field: fieldKey,
                    severity: "error",
                    message: `'${fieldKey}' es ${level} a ${refName} para la clave ${text(working.view[recordKey])}: '${have}' vs '${want}' (similitud ${(score * 100).toFixed(0)}%).`,
                    current: have,
                    suggested: want,
                    confidence: score >= probable ? "media" : "baja",
                    fixable: false,
                    onFail: "hold",
                });
            }
        }
    }
}
export function analyzeQuality(records, plan, extraChecks) {
    const resolver = new FieldResolver(records);
    const excluded = new Set(plan.excludeStatuses ?? []);
    const minConfidence = CONFIDENCE_RANK[plan.minFixConfidence ?? "alta"];
    const working = records.map((record) => ({
        record,
        id: String(record._id),
        view: { ...record },
        patch: {},
        issues: [],
    }));
    const analyzable = working.filter((item) => !excluded.has(currentStatusOf(item.record)));
    for (const item of analyzable) {
        applyFieldRules(item, plan.rules ?? [], resolver);
    }
    const verdicts = plan.identity
        ? applyIdentity(analyzable, plan.identity, resolver, plan)
        : new Map();
    for (const reference of plan.references ?? []) {
        applyReference(analyzable, reference, resolver, plan);
    }
    for (const [id, verdict] of extraChecks?.(analyzable, resolver) ?? []) {
        if (!verdicts.has(id)) {
            verdicts.set(id, verdict);
        }
    }
    const analyzableIds = new Set(analyzable.map((item) => item.id));
    const results = working.map((item) => {
        const currentStatus = currentStatusOf(item.record);
        const before = {};
        for (const key of Object.keys(item.patch)) {
            before[key] = item.record[key];
        }
        const base = {
            id: item.id,
            uuid: text(item.record._uuid) || undefined,
            currentStatus,
            issues: item.issues,
            patch: item.patch,
            before,
        };
        if (!analyzableIds.has(item.id)) {
            return {
                ...base,
                bucket: "aprobar",
                targetStatus: "approved",
                reasons: [`Fuera del análisis por estado actual: ${currentStatus}.`],
                excluded: true,
            };
        }
        const verdict = verdicts.get(item.id);
        const unresolved = item.issues.filter((issue) => !issue.fixable ||
            CONFIDENCE_RANK[issue.confidence ?? "alta"] < minConfidence ||
            !(issue.field && issue.field in item.patch));
        const blocking = unresolved.filter((issue) => issue.severity === "error" && issue.onFail === "not_approved");
        let bucket;
        let targetStatus;
        const reasons = [];
        if (verdict?.confirmed) {
            bucket = "duplicado";
            targetStatus = "not_approved";
            reasons.push(`Duplicado confirmado de ${verdict.duplicateOf}.`);
        }
        else if (blocking.length > 0) {
            bucket = "no_aprobar";
            targetStatus = "not_approved";
            reasons.push(...blocking.map((issue) => issue.message));
        }
        else if (unresolved.length > 0) {
            bucket = "revision_manual";
            targetStatus = "pending";
            reasons.push(...unresolved.map((issue) => issue.message));
        }
        else if (Object.keys(item.patch).length > 0) {
            bucket = "corregir";
            targetStatus = "approved";
            reasons.push(`${Object.keys(item.patch).length} corrección(es) segura(s); se aprueba tras re-verificar.`);
        }
        else {
            bucket = "aprobar";
            targetStatus = "approved";
            reasons.push("Cumple todas las reglas.");
        }
        // Un registro que va a revisión manual no se edita a medias: se conserva intacto.
        const patch = bucket === "corregir" ? item.patch : {};
        return {
            ...base,
            patch,
            before: bucket === "corregir" ? before : {},
            bucket,
            targetStatus,
            duplicateOf: verdict?.duplicateOf,
            reasons,
            excluded: false,
        };
    });
    const counts = {
        aprobar: 0,
        corregir: 0,
        revision_manual: 0,
        no_aprobar: 0,
        duplicado: 0,
        excluded: 0,
        total: results.length,
    };
    for (const result of results) {
        if (result.excluded) {
            counts.excluded += 1;
        }
        else {
            counts[result.bucket] += 1;
        }
    }
    return { results, counts, unresolvedFields: [...resolver.unresolved] };
}
/** Aplica parches en memoria para re-evaluar sin volver a consultar Kobo (modo simulación). */
export function applyPatchesInMemory(records, results) {
    const patches = new Map(results.filter((r) => Object.keys(r.patch).length > 0).map((r) => [r.id, r.patch]));
    return records.map((record) => {
        const patch = patches.get(String(record._id));
        return patch ? { ...record, ...patch } : record;
    });
}
//# sourceMappingURL=qualityEngine.js.map