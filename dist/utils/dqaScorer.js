import { createHash } from "node:crypto";
import { isMetadataField } from "./fieldNormalizer.js";
import { calculateIqrOutliers, calculateModifiedZScores, calculatePercentile, calculateShannonEntropy, detectIntervalOverlaps, detectSentinelValues, detectSpatialClusters, normalizedLevenshtein, } from "./mathDqa.js";
import { profileSchemaAndData } from "./schemaProfiler.js";
export const DEFAULT_WEIGHTS = {
    completitud: 1 / 6,
    unicidad: 1 / 6,
    distribucion: 1 / 6,
    estructural: 1 / 6,
    temporal: 1 / 6,
    entropia: 1 / 6,
};
/**
 * Extracts latitude and longitude from a submission.
 */
function extractCoordinates(submission, spatialFields) {
    for (const field of spatialFields) {
        const val = submission[field];
        if (typeof val === "string" && val.trim() !== "") {
            const parts = val.trim().split(/\s+/);
            if (parts.length >= 2) {
                const lat = parseFloat(parts[0]);
                const lon = parseFloat(parts[1]);
                if (!Number.isNaN(lat) && !Number.isNaN(lon) && (lat !== 0 || lon !== 0)) {
                    return { lat, lon };
                }
            }
        }
    }
    // Fallbacks: lat/lon, latitude/longitude, _geolocation
    if (Array.isArray(submission._geolocation) && submission._geolocation.length >= 2) {
        const lat = Number(submission._geolocation[0]);
        const lon = Number(submission._geolocation[1]);
        if (!Number.isNaN(lat) && !Number.isNaN(lon))
            return { lat, lon };
    }
    const latRaw = submission.lat ?? submission.latitude ?? submission._geolocation_latitude;
    const lonRaw = submission.lon ?? submission.longitude ?? submission._geolocation_longitude;
    if (latRaw !== undefined && lonRaw !== undefined) {
        const lat = Number(latRaw);
        const lon = Number(lonRaw);
        if (!Number.isNaN(lat) && !Number.isNaN(lon) && (lat !== 0 || lon !== 0)) {
            return { lat, lon };
        }
    }
    return null;
}
/**
 * Computes payload hash (excluding metadata and telemetry).
 */
function computeSubmissionPayloadHash(submission) {
    const keys = Object.keys(submission)
        .filter((k) => !isMetadataField(k) && !["start", "end", "today", "__version__", "meta"].includes(k))
        .sort();
    const payload = {};
    for (const k of keys) {
        const v = submission[k];
        if (v !== undefined && v !== null && v !== "") {
            payload[k] = v;
        }
    }
    return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}
/**
 * Evaluates the complete DQA tensor e_i and scalar score Q_i for all submissions.
 */
export function evaluateDqa(schema, submissions, weights = DEFAULT_WEIGHTS) {
    const n = submissions.length;
    const profile = profileSchemaAndData(schema, submissions);
    // ── Pre-computations for Dim 2: Unicidad ──────────────────────────────────
    const hashToIds = new Map();
    const idToSubmission = new Map();
    for (const s of submissions) {
        const id = String(s._id);
        idToSubmission.set(id, s);
        const h = computeSubmissionPayloadHash(s);
        const list = hashToIds.get(h) ?? [];
        list.push(id);
        hashToIds.set(h, list);
    }
    // Pre-index candidate keys
    const candidateKeys = profile.candidateKeys;
    const candidateKeyToIds = new Map();
    for (const key of candidateKeys) {
        const valMap = new Map();
        for (const s of submissions) {
            const val = String(s[key] ?? "").trim();
            if (val) {
                const ids = valMap.get(val) ?? [];
                ids.push(String(s._id));
                valMap.set(val, ids);
            }
        }
        candidateKeyToIds.set(key, valMap);
    }
    const quantStats = new Map();
    for (const qField of profile.quantitativeFields) {
        const rawVals = [];
        for (const s of submissions) {
            const v = s[qField];
            if (v !== undefined && v !== null && v !== "") {
                const num = Number(v);
                if (!Number.isNaN(num)) {
                    rawVals.push({ id: String(s._id), num, raw: v });
                }
            }
        }
        if (rawVals.length >= 4) {
            const numbers = rawVals.map((r) => r.num);
            const { outliers: zOutliers } = calculateModifiedZScores(numbers, 3.5);
            const { severeOutliers: iqrOutliers } = calculateIqrOutliers(numbers);
            const sentinelList = detectSentinelValues(rawVals.map((r) => r.raw), 0.05);
            const outlierMap = new Map();
            for (let idx = 0; idx < rawVals.length; idx++) {
                const isOutlier = (zOutliers[idx] ?? false) || (iqrOutliers[idx] ?? false);
                outlierMap.set(rawVals[idx].id, isOutlier);
            }
            quantStats.set(qField, {
                outlierMap,
                sentinelSet: new Set(sentinelList.map((s) => s.value)),
            });
        }
    }
    // ── Pre-computations for Dim 5: Temporal (Duraciones & Overlaps) ───────────
    const startField = profile.temporalFields.startField;
    const endField = profile.temporalFields.endField;
    const validDurations = [];
    const intervals = [];
    for (const s of submissions) {
        const id = String(s._id);
        const startVal = startField ? s[startField] : s.start;
        const endVal = endField ? s[endField] : s.end;
        if (startVal && endVal) {
            const startMs = Date.parse(String(startVal));
            const endMs = Date.parse(String(endVal));
            if (!Number.isNaN(startMs) && !Number.isNaN(endMs)) {
                const durationSec = (endMs - startMs) / 1000;
                if (durationSec > 0 && durationSec < 86400 * 7) {
                    validDurations.push(durationSec);
                    const resourceKey = String(s._submitted_by ?? s.username ?? s.deviceid ?? s["_subscriber_id"] ?? "device");
                    intervals.push({ id, start: startMs, end: endMs, resourceKey });
                }
            }
        }
    }
    const p05Duration = validDurations.length >= 5 ? calculatePercentile(validDurations, 0.05) : 10;
    const overlaps = detectIntervalOverlaps(intervals);
    const overlappingSubIds = new Set();
    for (const o of overlaps) {
        overlappingSubIds.add(o.idA);
        overlappingSubIds.add(o.idB);
    }
    // ── Pre-computations for Dim 6: Spatial Clusters ──────────────────────────
    const pointsWithCoords = [];
    for (const s of submissions) {
        const coords = extractCoordinates(s, profile.spatialFields);
        if (coords) {
            pointsWithCoords.push({ id: String(s._id), lat: coords.lat, lon: coords.lon });
        }
    }
    const spatialClusters = detectSpatialClusters(pointsWithCoords, 3); // <= 3 meters collision
    const clusteredPointIds = new Set();
    for (const c of spatialClusters) {
        for (const pid of c.pointIds) {
            clusteredPointIds.add(pid);
        }
    }
    // ── Tensor and Score Computation per Record ───────────────────────────────
    const evaluations = [];
    for (const s of submissions) {
        const id = String(s._id);
        const explanations = {
            completitud: [],
            unicidad: [],
            distribucion: [],
            estructural: [],
            temporal: [],
            entropia: [],
        };
        // 1. Completitud (Missingness)
        let missingCount = 0;
        let expectedCount = 0;
        for (const field of schema.fields) {
            const prof = profile.variables[field.name];
            if (!prof || prof.role === "note" || prof.role === "calculate" || prof.role === "metadata") {
                continue;
            }
            expectedCount++;
            const val = s[field.name];
            const isEmpty = val === undefined || val === null || val === "";
            if (isEmpty) {
                if (prof.isRequired) {
                    missingCount += 1.0;
                    explanations.completitud.push(`Campo obligatorio '${field.label}' vacío`);
                }
                else if (!prof.hasRelevantCondition) {
                    missingCount += 0.5;
                }
            }
        }
        const eCompletitud = expectedCount > 0 ? Math.min(1.0, missingCount / expectedCount) : 0;
        // 2. Unicidad (Hash & Key Collisions)
        let eUnicidad = 0;
        const h = computeSubmissionPayloadHash(s);
        const hashMatches = hashToIds.get(h) ?? [];
        if (hashMatches.length > 1) {
            eUnicidad = 1.0;
            explanations.unicidad.push(`Colisión exacta de hash SHA-256 con registro(s): ${hashMatches.filter((m) => m !== id).join(", ")}`);
        }
        else {
            // Check candidate keys
            for (const key of candidateKeys) {
                const val = String(s[key] ?? "").trim();
                if (val) {
                    const valMatches = candidateKeyToIds.get(key)?.get(val) ?? [];
                    if (valMatches.length > 1) {
                        eUnicidad = Math.max(eUnicidad, 1.0);
                        explanations.unicidad.push(`Duplicidad exacta en llave candidata '${key}' (${val})`);
                        break;
                    }
                }
            }
            // Fuzzy check if candidate key is string and no exact collision was found
            if (eUnicidad === 0) {
                for (const key of candidateKeys) {
                    const prof = profile.variables[key];
                    if (prof && prof.role === "string") {
                        const val = String(s[key] ?? "").trim();
                        if (val.length >= 4) {
                            for (const other of submissions) {
                                if (String(other._id) === id)
                                    continue;
                                const otherVal = String(other[key] ?? "").trim();
                                if (otherVal && Math.abs(val.length - otherVal.length) <= 2) {
                                    const dist = normalizedLevenshtein(val.toLowerCase(), otherVal.toLowerCase());
                                    if (dist > 0 && dist < 0.15) {
                                        eUnicidad = Math.max(eUnicidad, 0.5);
                                        explanations.unicidad.push(`Colisión difusa (Levenshtein ${dist.toFixed(2)}) en '${key}': '${val}' vs '${otherVal}'`);
                                        break;
                                    }
                                }
                            }
                            if (eUnicidad > 0)
                                break;
                        }
                    }
                }
            }
        }
        // 3. Distribución (Outliers & Sentinels)
        let eDistribucion = 0;
        let quantEvaluated = 0;
        let flaggedQuant = 0;
        for (const qField of profile.quantitativeFields) {
            const val = s[qField];
            if (val !== undefined && val !== null && val !== "") {
                quantEvaluated++;
                const stats = quantStats.get(qField);
                if (stats) {
                    if (stats.sentinelSet.has(val) || stats.sentinelSet.has(String(val))) {
                        flaggedQuant++;
                        explanations.distribucion.push(`Valor centinela artificial '${val}' en '${qField}'`);
                    }
                    else if (stats.outlierMap.get(id)) {
                        flaggedQuant++;
                        explanations.distribucion.push(`Outlier estadístico severo (Z-mod > 3.5 o IQR) en '${qField}' (${val})`);
                    }
                }
            }
        }
        if (quantEvaluated > 0) {
            eDistribucion = Math.min(1.0, flaggedQuant / quantEvaluated);
        }
        // 4. Estructural (Repeat Groups Cardinality)
        let eEstructural = 0;
        if (profile.repeatGroups.length > 0) {
            let repeatViolations = 0;
            for (const rg of profile.repeatGroups) {
                const groupData = s[rg.name];
                // If defined, groupData is usually an Array of rows
                if (groupData !== undefined && groupData !== null) {
                    if (!Array.isArray(groupData)) {
                        repeatViolations++;
                        explanations.estructural.push(`Estructura inválida en repeat group '${rg.name}'`);
                    }
                }
            }
            eEstructural = Math.min(1.0, repeatViolations / profile.repeatGroups.length);
        }
        // 5. Temporal (Speeding & Overlaps)
        let eTemporal = 0;
        const startVal = startField ? s[startField] : s.start;
        const endVal = endField ? s[endField] : s.end;
        if (startVal && endVal) {
            const startMs = Date.parse(String(startVal));
            const endMs = Date.parse(String(endVal));
            if (!Number.isNaN(startMs) && !Number.isNaN(endMs)) {
                const durationSec = (endMs - startMs) / 1000;
                if (durationSec <= 0) {
                    eTemporal = 1.0;
                    explanations.temporal.push(`Anomalía de tiempo inverso (start >= end): duración ${durationSec}s`);
                }
                else if (durationSec < p05Duration || (durationSec < 10 && expectedCount > 5)) {
                    eTemporal = Math.max(eTemporal, 0.7);
                    explanations.temporal.push(`Velocidad anómala (Speeding): duración ${Math.round(durationSec)}s menor al percentil P05 (${Math.round(p05Duration)}s)`);
                }
            }
        }
        if (overlappingSubIds.has(id)) {
            eTemporal = 1.0;
            explanations.temporal.push(`Solapamiento temporal concurrente detectado con otro registro del mismo usuario/agente`);
        }
        // 6. Entropía y Topología Espacial
        let eEntropia = 0;
        // Check straightlining in categorical blocks
        for (const block of profile.categoricalBlocks) {
            const answers = [];
            for (const field of block.fieldNames) {
                const ans = s[field];
                if (ans !== undefined && ans !== null && ans !== "") {
                    answers.push(String(ans));
                }
            }
            if (answers.length >= 3) {
                const entropy = calculateShannonEntropy(answers);
                if (entropy === 0) {
                    // Zero variance straightlining
                    eEntropia = Math.max(eEntropia, 0.9);
                    explanations.entropia.push(`Llenado invariante / straightlining (entropía H=0) en bloque '${block.blockKey}'`);
                }
                else if (entropy < 0.4) {
                    eEntropia = Math.max(eEntropia, 0.5);
                    explanations.entropia.push(`Baja variabilidad (entropía H=${entropy.toFixed(2)}) en bloque '${block.blockKey}'`);
                }
            }
        }
        // Check spatial micro-clustering
        if (clusteredPointIds.has(id)) {
            eEntropia = Math.max(eEntropia, 0.8);
            explanations.entropia.push(`Colisión micro-espacial (< 3 metros) con múltiples registros (cluster artificial)`);
        }
        // ── Scalar Score Q_i ──────────────────────────────────────────────────
        const tensor = {
            completitud: eCompletitud,
            unicidad: eUnicidad,
            distribucion: eDistribucion,
            estructural: eEstructural,
            temporal: eTemporal,
            entropia: eEntropia,
        };
        const weightedPenalty = weights.completitud * tensor.completitud +
            weights.unicidad * tensor.unicidad +
            weights.distribucion * tensor.distribucion +
            weights.estructural * tensor.estructural +
            weights.temporal * tensor.temporal +
            weights.entropia * tensor.entropia;
        const rawScore = 1 - weightedPenalty;
        const score = Math.max(0, Math.min(1, Math.round(rawScore * 1000) / 1000));
        // KoBo validation state mapping:
        // Q_i >= 0.85 -> approved
        // 0.55 <= Q_i < 0.85 -> pending
        // Q_i < 0.55 -> not_approved
        let status = "approved";
        if (score < 0.55) {
            status = "not_approved";
        }
        else if (score < 0.85) {
            status = "pending";
        }
        evaluations.push({
            submissionId: id,
            tensor,
            score,
            status,
            explanations,
        });
    }
    // ── Executive Summary Metrics ─────────────────────────────────────────────
    const scores = evaluations.map((e) => e.score);
    const meanScore = scores.length > 0 ? scores.reduce((sum, s) => sum + s, 0) / scores.length : 0;
    const sortedScores = [...scores].sort((a, b) => a - b);
    const medianScore = scores.length > 0 ? calculatePercentile(sortedScores, 0.5) : 0;
    const minScore = scores.length > 0 ? sortedScores[0] : 0;
    const maxScore = scores.length > 0 ? sortedScores[sortedScores.length - 1] : 0;
    let approvedCount = 0;
    let pendingCount = 0;
    let notApprovedCount = 0;
    const histogramBins = [
        { bin: "[0.00, 0.40)", count: 0 },
        { bin: "[0.40, 0.55)", count: 0 },
        { bin: "[0.55, 0.70)", count: 0 },
        { bin: "[0.70, 0.85)", count: 0 },
        { bin: "[0.85, 1.00]", count: 0 },
    ];
    const penaltySums = {
        completitud: 0,
        unicidad: 0,
        distribucion: 0,
        estructural: 0,
        temporal: 0,
        entropia: 0,
    };
    for (const e of evaluations) {
        if (e.status === "approved")
            approvedCount++;
        else if (e.status === "pending")
            pendingCount++;
        else
            notApprovedCount++;
        if (e.score < 0.4)
            histogramBins[0].count++;
        else if (e.score < 0.55)
            histogramBins[1].count++;
        else if (e.score < 0.7)
            histogramBins[2].count++;
        else if (e.score < 0.85)
            histogramBins[3].count++;
        else
            histogramBins[4].count++;
        penaltySums.completitud += e.tensor.completitud;
        penaltySums.unicidad += e.tensor.unicidad;
        penaltySums.distribucion += e.tensor.distribucion;
        penaltySums.estructural += e.tensor.estructural;
        penaltySums.temporal += e.tensor.temporal;
        penaltySums.entropia += e.tensor.entropia;
    }
    const dimensionAveragePenalties = {
        completitud: n > 0 ? Math.round((penaltySums.completitud / n) * 1000) / 1000 : 0,
        unicidad: n > 0 ? Math.round((penaltySums.unicidad / n) * 1000) / 1000 : 0,
        distribucion: n > 0 ? Math.round((penaltySums.distribucion / n) * 1000) / 1000 : 0,
        estructural: n > 0 ? Math.round((penaltySums.estructural / n) * 1000) / 1000 : 0,
        temporal: n > 0 ? Math.round((penaltySums.temporal / n) * 1000) / 1000 : 0,
        entropia: n > 0 ? Math.round((penaltySums.entropia / n) * 1000) / 1000 : 0,
    };
    return {
        evaluations,
        summary: {
            totalRecords: n,
            approvedCount,
            pendingCount,
            notApprovedCount,
            meanScore: Math.round(meanScore * 1000) / 1000,
            medianScore: Math.round(medianScore * 1000) / 1000,
            minScore,
            maxScore,
            scoreHistogram: histogramBins,
            dimensionAveragePenalties,
        },
        profile,
    };
}
//# sourceMappingURL=dqaScorer.js.map