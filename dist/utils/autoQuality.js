import { normalizeText } from "./fieldNormalizer.js";
import { calculateIqrOutliers, calculateMedian, calculateModifiedZScores, detectIntervalOverlaps, } from "./mathDqa.js";
import { analyzeQuality, setFix, similarity, text, } from "./qualityEngine.js";
/**
 * Análisis automático: no requiere reglas del usuario. Todo se infiere del esquema del
 * formulario y de la distribución real de los datos.
 */
const MIN_FOR_STATS = 20;
const SKIP_TYPES = new Set([
    "start", "end", "today", "deviceid", "username", "phonenumber", "audit", "note", "calculate",
    "begin_group", "end_group", "begin_repeat", "end_repeat", "image", "audio", "video", "file",
    "barcode", "acknowledge", "hidden",
]);
function isMeta(key) {
    return key.startsWith("_") || key.startsWith("meta/") || key.startsWith("formhub/") || key.includes("__version__");
}
function parseNumber(raw) {
    const cleaned = raw.replace(",", ".");
    return /^-?\d+(\.\d+)?$/u.test(cleaned) ? Number(cleaned) : undefined;
}
function parseDate(raw) {
    if (!/^\d{4}-\d{2}-\d{2}/u.test(raw)) {
        return undefined;
    }
    const time = Date.parse(raw);
    return Number.isNaN(time) ? undefined : time;
}
export function mode(items) {
    const counts = new Map();
    for (const item of items) {
        counts.set(item, (counts.get(item) ?? 0) + 1);
    }
    let best;
    for (const entry of counts) {
        if (!best || entry[1] > best[1]) {
            best = entry;
        }
    }
    return best ? { value: best[0], share: best[1] / items.length } : undefined;
}
function add(w, rule, key, message, extra = {}) {
    w.issues.push({
        rule,
        field: key,
        severity: "error",
        message,
        fixable: false,
        onFail: "hold",
        ...extra,
    });
}
function buildFieldInfos(working, resolver, schema) {
    const schemaByKey = new Map();
    for (const field of schema?.fields ?? []) {
        if (field.repeatPath?.length) {
            continue;
        }
        const key = resolver.resolve(field.xpath ?? field.name) ?? resolver.resolve(field.name);
        if (key) {
            schemaByKey.set(key, field);
        }
    }
    resolver.unresolved.clear(); // la resolución del esquema es oportunista, no un error del usuario
    const infos = new Map();
    for (const w of working) {
        for (const [key, value] of Object.entries(w.view)) {
            if (isMeta(key) || (Array.isArray(value) && typeof value[0] === "object")) {
                continue;
            }
            if (value !== null && typeof value === "object" && !Array.isArray(value)) {
                continue;
            }
            const raw = text(value);
            let info = infos.get(key);
            if (!info) {
                const field = schemaByKey.get(key);
                info = { key, type: (field?.type ?? "").split(" ")[0] ?? "", schema: field, values: [] };
                infos.set(key, info);
            }
            if (raw !== "") {
                info.values.push({ w, raw });
            }
        }
    }
    return [...infos.values()].filter((info) => !SKIP_TYPES.has(info.type));
}
function completeness(w) {
    return Object.entries(w.view).filter(([key, value]) => !isMeta(key) && text(value) !== "").length;
}
function timeOf(w) {
    return text(w.record._submission_time);
}
function shapeOf(raw) {
    return raw.replace(/\p{L}/gu, "A").replace(/\d/gu, "9");
}
/**
 * Un campo es identificador por la FORMA de sus datos, no por su nombre: casi todos los valores
 * distintos, sin espacios, longitud y mezcla de dígitos/letras homogéneas. Sirve igual para un
 * DNI, un código de registro, un folio alfanumérico o un número de beneficiario.
 */
export function detectIdentifier(values) {
    if (values.length < 10) {
        return undefined;
    }
    if (values.filter((value) => /\s/u.test(value)).length / values.length > 0.1) {
        return undefined;
    }
    if (values.filter((value) => /^-?\d+[.,]\d+$/u.test(value)).length / values.length > 0.5) {
        return undefined;
    }
    const compact = values.map((value) => value.replace(/[^\p{L}\d]/gu, "").toUpperCase());
    const distinctRatio = new Set(compact).size / values.length;
    const length = mode(compact.map((value) => value.length));
    const shape = mode(compact.map(shapeOf));
    const withDigits = compact.filter((value) => /\d/u.test(value)).length / compact.length;
    if (distinctRatio < 0.85 ||
        !length ||
        length.value < 5 ||
        length.share < 0.8 ||
        !shape ||
        shape.share < 0.8 ||
        withDigits < 0.8) {
        return undefined;
    }
    const rawShape = mode(values.map(shapeOf));
    const template = rawShape && rawShape.share >= 0.6 && /[^A9]/u.test(rawShape.value) ? rawShape.value : undefined;
    return { length: length.value, template, distinctRatio };
}
function applyTemplate(template, compact) {
    let index = 0;
    let out = "";
    for (const char of template) {
        if (char === "A" || char === "9") {
            if (index >= compact.length) {
                return undefined;
            }
            out += compact[index++];
        }
        else {
            out += char;
        }
    }
    return index === compact.length ? out : undefined;
}
export function runAutoChecks(working, resolver, schema, auditOptions = {}) {
    const verdicts = new Map();
    if (working.length === 0) {
        return verdicts;
    }
    const infos = buildFieldInfos(working, resolver, schema).filter((info) => !auditOptions.ignore?.has(info.key));
    const now = Date.now();
    // 1 · Espacios sobrantes: corrección segura, aplica a todo campo de texto.
    for (const info of infos) {
        if (["integer", "decimal", "date", "datetime", "geopoint", "time"].includes(info.type)) {
            continue;
        }
        for (const entry of info.values) {
            if (/[\r\n]/u.test(entry.raw)) {
                continue; // texto multilínea: no se altera
            }
            const cleaned = entry.raw.replace(/[ \t\u00a0]+/gu, " ").trim();
            const original = String(entry.w.view[info.key] ?? "");
            if (cleaned !== original && typeof entry.w.view[info.key] === "string") {
                setFix(entry.w, info.key, cleaned, { rule: "auto.espacios", severity: "warning", message: `Espacios sobrantes en '${info.key}'.`, confidence: "alta", onFail: "hold" }, original);
                entry.raw = cleaned;
            }
        }
    }
    for (const info of infos) {
        const nonEmpty = info.values;
        const required = info.schema &&
            (info.schema.isRequired === true || ["yes", "true", "true()"].includes(String(info.schema.required ?? "").toLowerCase())) &&
            !info.schema.relevant;
        // 2 · Obligatorio vacío
        if (required) {
            const filled = new Set(nonEmpty.map((entry) => entry.w.id));
            for (const w of working) {
                if (!filled.has(w.id)) {
                    add(w, "auto.obligatorio_vacio", info.key, `Campo obligatorio '${info.key}' vacío.`);
                }
            }
        }
        if (nonEmpty.length === 0) {
            continue;
        }
        // 3 · Listas de opciones
        const options = info.schema?.options;
        if (options?.length && (info.type === "select_one" || info.type === "select_multiple")) {
            const names = new Set(options.map((option) => option.name));
            const byNorm = new Map();
            for (const option of options) {
                for (const form of [option.name, option.label]) {
                    const norm = normalizeText(String(form));
                    byNorm.set(norm, [...new Set([...(byNorm.get(norm) ?? []), option.name])]);
                }
            }
            for (const entry of nonEmpty) {
                const tokens = info.type === "select_multiple" ? entry.raw.split(/\s+/u) : [entry.raw];
                const bad = tokens.filter((token) => !names.has(token));
                if (bad.length === 0) {
                    continue;
                }
                if (info.type === "select_one") {
                    const hits = byNorm.get(normalizeText(entry.raw)) ?? [];
                    if (hits.length === 1) {
                        setFix(entry.w, info.key, hits[0], { rule: "auto.opcion_equivalente", severity: "warning", message: `'${entry.raw}' equivale a la opción '${hits[0]}'.`, confidence: "alta", onFail: "hold" }, entry.raw);
                        continue;
                    }
                    const close = options
                        .map((option) => ({ name: option.name, score: Math.max(similarity(option.name, entry.raw), similarity(option.label, entry.raw)) }))
                        .sort((a, b) => b.score - a.score)[0];
                    add(entry.w, "auto.opcion_invalida", info.key, `'${entry.raw}' no es una opción válida de '${info.key}'.`, {
                        current: entry.raw,
                        suggested: close && close.score >= 0.75 ? close.name : undefined,
                        confidence: close && close.score >= 0.75 ? "media" : undefined,
                        fixable: Boolean(close && close.score >= 0.75),
                    });
                }
                else {
                    add(entry.w, "auto.opcion_invalida", info.key, `Opciones inválidas en '${info.key}': ${bad.join(", ")}.`, { current: entry.raw });
                }
            }
            continue;
        }
        const numeric = nonEmpty.map((entry) => parseNumber(entry.raw));
        const numericShare = numeric.filter((value) => value !== undefined).length / nonEmpty.length;
        // Un campo con forma de identificador se evalúa por unicidad/formato, no como medida numérica.
        const identifierShape = ["", "text"].includes(info.type)
            ? detectIdentifier(nonEmpty.map((entry) => entry.raw))
            : undefined;
        const idShaped = identifierShape !== undefined;
        const isNumeric = !idShaped &&
            (["integer", "decimal", "range"].includes(info.type) || (info.type === "" && numericShare >= 0.9 && nonEmpty.length >= 5));
        // 4 · Numéricos
        if (isNumeric) {
            const valid = [];
            nonEmpty.forEach((entry, index) => {
                const value = numeric[index];
                if (value === undefined) {
                    add(entry.w, "auto.no_numerico", info.key, `'${entry.raw}' no es numérico en '${info.key}'.`, { current: entry.raw });
                }
                else if (info.type === "integer" && !Number.isInteger(value)) {
                    add(entry.w, "auto.no_entero", info.key, `'${entry.raw}' debería ser entero en '${info.key}'.`, { current: entry.raw });
                }
                else {
                    valid.push({ w: entry.w, v: value, raw: entry.raw });
                }
            });
            const isIdLike = info.type === "" && new Set(valid.map((item) => item.raw.length)).size === 1 && valid[0]?.raw.length >= 6;
            if (valid.length >= MIN_FOR_STATS && !isIdLike && new Set(valid.map((item) => item.v)).size >= 8) {
                const values = valid.map((item) => item.v);
                const { outliers } = calculateModifiedZScores(values, 3.5);
                const iqr = calculateIqrOutliers(values);
                const median = calculateMedian(values);
                valid.forEach((item, index) => {
                    if (outliers[index] && iqr.iqr > 0 && iqr.severeOutliers[index]) {
                        add(item.w, "auto.atipico", info.key, `Valor atípico en '${info.key}': ${item.raw} (mediana ${median}, rango intercuartil ${iqr.q1}–${iqr.q3}).`, {
                            severity: "warning",
                            current: item.raw,
                        });
                    }
                });
                const nonNegative = values.filter((value) => value >= 0).length / values.length;
                if (nonNegative >= 0.95) {
                    for (const item of valid.filter((entry) => entry.v < 0)) {
                        add(item.w, "auto.negativo", info.key, `Valor negativo (${item.raw}) en '${info.key}', donde casi todos son ≥ 0.`, { current: item.raw });
                    }
                }
                const sentinelShare = (target) => valid.filter((item) => item.raw === target).length / valid.length;
                for (const item of valid) {
                    if (/^9{2,}$/u.test(item.raw) && sentinelShare(item.raw) < 0.2 && median < Number(item.raw) / 5) {
                        add(item.w, "auto.centinela", info.key, `Posible valor centinela (${item.raw}) en '${info.key}'.`, { severity: "warning", current: item.raw });
                    }
                }
            }
            continue;
        }
        // 5 · Fechas
        const dates = nonEmpty.map((entry) => parseDate(entry.raw));
        const dateShare = dates.filter((value) => value !== undefined).length / nonEmpty.length;
        if (["date", "datetime"].includes(info.type) || (info.type === "" && dateShare >= 0.9)) {
            nonEmpty.forEach((entry, index) => {
                const time = dates[index];
                const submitted = Date.parse(timeOf(entry.w));
                const limit = Math.max(Number.isNaN(submitted) ? 0 : submitted, now) + 86_400_000;
                if (time === undefined) {
                    add(entry.w, "auto.fecha_invalida", info.key, `'${entry.raw}' no es una fecha válida en '${info.key}'.`, { current: entry.raw });
                }
                else if (time > limit) {
                    add(entry.w, "auto.fecha_futura", info.key, `Fecha futura en '${info.key}': ${entry.raw}.`, { current: entry.raw });
                }
                else if (time < Date.parse("1900-01-01")) {
                    add(entry.w, "auto.fecha_imposible", info.key, `Fecha anterior a 1900 en '${info.key}': ${entry.raw}.`, { current: entry.raw });
                }
            });
            continue;
        }
        // 6 · GPS
        if (info.type === "geopoint") {
            for (const entry of nonEmpty) {
                const [lat, lon] = entry.raw.split(/\s+/u).map(Number);
                if (lat === undefined || lon === undefined || Number.isNaN(lat) || Number.isNaN(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180 || (lat === 0 && lon === 0)) {
                    add(entry.w, "auto.gps_invalido", info.key, `Coordenadas inválidas en '${info.key}': ${entry.raw}.`, { current: entry.raw });
                }
            }
            continue;
        }
        // 7 · Identificadores inferidos (alta unicidad + formato homogéneo) y sus duplicados
        if (!["select_one", "select_multiple", "text"].includes(info.type) && info.type !== "") {
            continue;
        }
        if (nonEmpty.length < 10) {
            continue;
        }
        if (!identifierShape) {
            continue;
        }
        auditOptions.report?.identifiers.push({
            field: info.key,
            length: identifierShape.length,
            template: identifierShape.template,
            distinctRatio: Number(identifierShape.distinctRatio.toFixed(3)),
        });
        if (auditOptions.explicitKeys?.has(info.key)) {
            continue; // el usuario ya definió cómo cruzar este campo
        }
        const normalized = nonEmpty.map((entry) => entry.raw.replace(/[^\p{L}\d]/gu, "").toUpperCase());
        const lengthMode = { value: identifierShape.length };
        const groups = new Map();
        nonEmpty.forEach((entry, index) => {
            const norm = normalized[index];
            if (norm.length !== lengthMode.value) {
                add(entry.w, "auto.id_longitud", info.key, `Identificador '${entry.raw}' con longitud atípica en '${info.key}' (lo habitual: ${lengthMode.value} caracteres).`, { current: entry.raw });
                return;
            }
            const wanted = identifierShape.template ? applyTemplate(identifierShape.template, norm) : norm;
            if (wanted && wanted !== entry.raw) {
                setFix(entry.w, info.key, wanted, { rule: "auto.id_formato", severity: "warning", message: `Identificador con formato distinto al habitual en '${info.key}'; se unifica a ${identifierShape.template ?? "sin separadores"}.`, confidence: "alta", onFail: "hold" }, entry.raw);
            }
            if (new Set(norm).size === 1) {
                add(entry.w, "auto.id_comodin", info.key, `Identificador comodín (${norm}) en '${info.key}'.`, { current: entry.raw });
            }
            groups.set(norm, [...(groups.get(norm) ?? []), entry]);
        });
        const others = infos.filter((other) => other.key !== info.key &&
            ["text", ""].includes(other.type) &&
            parseNumber(other.values[0]?.raw ?? "") === undefined &&
            detectIdentifier(other.values.map((entry) => entry.raw)) === undefined);
        for (const [norm, members] of groups) {
            if (members.length < 2) {
                continue;
            }
            const sorted = [...members].sort((a, b) => completeness(b.w) - completeness(a.w) || timeOf(a.w).localeCompare(timeOf(b.w)));
            const keeper = sorted[0];
            for (const other of sorted.slice(1)) {
                let compared = 0;
                let total = 0;
                const diffs = [];
                for (const field of others) {
                    const left = text(keeper.w.view[field.key]);
                    const right = text(other.w.view[field.key]);
                    if (!left || !right) {
                        continue;
                    }
                    const score = similarity(left, right);
                    compared += 1;
                    total += score;
                    if (score < 0.85) {
                        diffs.push(`${field.key}: '${left}' vs '${right}'`);
                    }
                }
                const average = compared ? total / compared : 0;
                if (new Set(norm).size === 1) {
                    continue; // comodín: ya marcado, no se agrupa como duplicado
                }
                if (compared >= 2 && diffs.length === 0 && average >= 0.9) {
                    verdicts.set(other.w.id, { duplicateOf: keeper.w.id, confirmed: true });
                    add(other.w, "auto.duplicado", info.key, `Duplicado de ${keeper.w.id}: mismo '${info.key}' (${norm}) y ${compared} campos coinciden (similitud media ${(average * 100).toFixed(0)}%).`, { onFail: "not_approved" });
                }
                else {
                    const detail = diffs.length ? diffs.slice(0, 3).join("; ") : "sin suficientes campos para confirmar identidad";
                    for (const [a, b] of [[other.w, keeper.w], [keeper.w, other.w]]) {
                        add(a, "auto.id_repetido", info.key, `'${info.key}' (${norm}) repetido con ${b.id} pero ${detail}.`);
                    }
                }
            }
        }
    }
    // 8 · Registros idénticos (misma información completa)
    const byContent = new Map();
    for (const w of working) {
        const parts = Object.entries(w.view)
            .filter(([key, value]) => !isMeta(key) && !["start", "end", "today"].includes(key) && text(value) !== "")
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([key, value]) => `${key}=${normalizeText(text(value))}`);
        if (parts.length >= 5) {
            const hash = parts.join("|");
            byContent.set(hash, [...(byContent.get(hash) ?? []), w]);
        }
    }
    for (const members of byContent.values()) {
        if (members.length < 2) {
            continue;
        }
        const sorted = [...members].sort((a, b) => timeOf(a).localeCompare(timeOf(b)));
        for (const other of sorted.slice(1)) {
            if (!verdicts.has(other.id)) {
                verdicts.set(other.id, { duplicateOf: sorted[0].id, confirmed: true });
                add(other, "auto.registro_identico", undefined, `Contenido idéntico al registro ${sorted[0].id}.`, { onFail: "not_approved" });
            }
        }
    }
    // 9 · Temporal: velocidad de captura y solapamiento por dispositivo/usuario
    const startKey = schema?.fields.find((f) => f.type === "start")?.name ?? "start";
    const endKey = schema?.fields.find((f) => f.type === "end")?.name ?? "end";
    const deviceKey = schema?.fields.find((f) => f.type === "deviceid")?.name ?? "deviceid";
    const userKey = schema?.fields.find((f) => f.type === "username")?.name ?? "username";
    const timed = working
        .map((w) => ({ w, start: Date.parse(text(w.record[startKey])), end: Date.parse(text(w.record[endKey])) }))
        .filter((item) => !Number.isNaN(item.start) && !Number.isNaN(item.end));
    if (timed.length >= MIN_FOR_STATS) {
        const durations = timed.map((item) => (item.end - item.start) / 1000);
        const median = calculateMedian(durations);
        const { outliers, zScores } = calculateModifiedZScores(durations, 3.5);
        timed.forEach((item, index) => {
            if (outliers[index] && (zScores[index] ?? 0) < 0 && durations[index] < median * 0.3) {
                add(item.w, "auto.captura_rapida", startKey, `Captura demasiado rápida: ${durations[index].toFixed(0)} s (mediana ${median.toFixed(0)} s).`, { severity: "warning" });
            }
        });
        const byId = new Map(timed.map((item) => [item.w.id, item.w]));
        const overlaps = detectIntervalOverlaps(timed
            .filter((item) => text(item.w.record[deviceKey]) || text(item.w.record[userKey]))
            .map((item) => ({
            id: item.w.id,
            start: item.start / 1000,
            end: item.end / 1000,
            resourceKey: text(item.w.record[deviceKey]) || text(item.w.record[userKey]),
        }))).filter((overlap) => overlap.overlapSeconds > 60);
        for (const overlap of overlaps) {
            for (const [self, peer] of [[overlap.idA, overlap.idB], [overlap.idB, overlap.idA]]) {
                const w = byId.get(self);
                if (w) {
                    add(w, "auto.solapamiento", startKey, `Se solapa ${overlap.overlapSeconds.toFixed(0)} s con ${peer} en el mismo dispositivo/usuario.`, { severity: "warning" });
                }
            }
        }
    }
    return verdicts;
}
/**
 * Análisis completo guiado por los datos. Las reglas, la identidad y las tablas maestras del plan son
 * opcionales y, cuando existen, mandan sobre lo inferido.
 */
export function analyzeWithAuto(records, plan, schema) {
    if (plan.auto === false) {
        return analyzeQuality(records, plan);
    }
    const report = { identifiers: [], notes: [] };
    const analysis = analyzeQuality(records, plan, (working, resolver) => {
        const ignore = new Set((plan.ignoreFields ?? []).map((field) => resolver.resolve(field)).filter((key) => Boolean(key)));
        const explicitKeys = new Set((plan.identity?.keyFields ?? []).map((field) => resolver.resolve(field)).filter((key) => Boolean(key)));
        const verdicts = runAutoChecks(working, resolver, schema, { ignore, explicitKeys, report });
        if (report.identifiers.length === 0 && explicitKeys.size === 0) {
            report.notes.push("No se encontró ningún campo con forma de identificador único; se omitió la detección de duplicados por clave (sí se revisan registros idénticos, atípicos, fechas, opciones y formatos).");
        }
        return verdicts;
    });
    analysis.auto = report;
    return analysis;
}
//# sourceMappingURL=autoQuality.js.map