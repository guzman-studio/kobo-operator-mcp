import { isMetadataField } from "./fieldNormalizer.js";
/**
 * Classifies an XLSForm/KoBo field into a pure functional role based on type and name.
 */
export function classifyFieldRole(type, name) {
    if (isMetadataField(name) || name === "__version__" || name === "meta") {
        return "metadata";
    }
    const rawType = (type || "").trim().toLowerCase();
    if (rawType.startsWith("select_one") || rawType.startsWith("select_multiple") || rawType === "select1") {
        return "categorical";
    }
    if (rawType === "integer" || rawType === "decimal" || rawType === "numeric") {
        return "quantitative";
    }
    if (rawType === "text" || rawType === "string") {
        return "string";
    }
    if (rawType === "geopoint" || rawType === "geotrace" || rawType === "geoshape") {
        return "spatial";
    }
    if (["start", "end", "today", "date", "datetime", "time"].includes(rawType)) {
        return "temporal";
    }
    if (rawType === "begin_repeat" || rawType === "repeat") {
        return "repeat";
    }
    if (["image", "photo", "audio", "video", "file"].includes(rawType)) {
        return "media";
    }
    if (rawType === "note") {
        return "note";
    }
    if (rawType === "calculate") {
        return "calculate";
    }
    return "unknown";
}
/**
 * Profiles the schema and observational matrix D = <S, X, R, P>.
 * Computes cardinality ratios, identifies candidate keys, continuous distributions,
 * uniform categorical blocks for entropy, and temporal/spatial topology.
 */
export function profileSchemaAndData(schema, submissions) {
    const totalSubmissions = submissions.length;
    const variables = {};
    const candidateKeys = [];
    const quantitativeFields = [];
    const stringFields = [];
    const categoricalFields = [];
    const spatialFields = [];
    let startField;
    let endField;
    const dateFields = [];
    // 1. Per-variable profiling
    for (const field of schema.fields) {
        const role = classifyFieldRole(field.type, field.name);
        if (role === "note" || role === "calculate") {
            continue;
        }
        // Extract values across submissions
        const values = submissions.map((s) => s[field.name]);
        const validValues = values.filter((v) => v !== null && v !== undefined && v !== "");
        const nullCount = totalSubmissions - validValues.length;
        const distinctValues = new Set(validValues.map((v) => (typeof v === "object" ? JSON.stringify(v) : String(v))));
        const distinctCount = distinctValues.size;
        const cardinalityRatio = totalSubmissions > 0 ? distinctCount / totalSubmissions : 0;
        const isCandidateKey = (role === "string" || role === "quantitative") &&
            cardinalityRatio >= 0.95 &&
            totalSubmissions >= 2;
        const isSuitableForOutliers = role === "quantitative" && distinctCount >= 4;
        const profile = {
            name: field.name,
            label: field.label,
            role,
            koboType: field.type,
            totalSubmissions,
            nullCount,
            distinctCount,
            cardinalityRatio,
            isCandidateKey,
            isSuitableForOutliers,
            choiceList: field.choiceList,
            optionsCount: field.options?.length,
            isRequired: Boolean(field.isRequired || field.required === "yes" || field.required === "true"),
            hasRelevantCondition: Boolean(field.relevant && field.relevant.trim() !== ""),
        };
        variables[field.name] = profile;
        if (isCandidateKey) {
            candidateKeys.push(field.name);
        }
        if (role === "quantitative") {
            quantitativeFields.push(field.name);
        }
        else if (role === "string") {
            stringFields.push(field.name);
        }
        else if (role === "categorical") {
            categoricalFields.push(field.name);
        }
        else if (role === "spatial") {
            spatialFields.push(field.name);
        }
        else if (role === "temporal") {
            const typeLower = field.type.toLowerCase();
            if (typeLower === "start" || field.name.toLowerCase() === "start") {
                startField = field.name;
            }
            else if (typeLower === "end" || field.name.toLowerCase() === "end") {
                endField = field.name;
            }
            else {
                dateFields.push(field.name);
            }
        }
    }
    // Fallback telemetry checks if start/end were not explicit questions in schema
    if (!startField && submissions.some((s) => s.start !== undefined)) {
        startField = "start";
    }
    if (!endField && submissions.some((s) => s.end !== undefined)) {
        endField = "end";
    }
    // Spatial fallback: check for _geolocation or geopoint if no explicit spatial field found
    if (spatialFields.length === 0) {
        if (submissions.some((s) => s._geolocation || (s.lat && s.lon) || (s.latitude && s.longitude))) {
            spatialFields.push("_geolocation");
        }
    }
    // 2. Identify contiguous uniform categorical blocks (same choiceList or option domain, >= 3 items)
    const categoricalBlocks = [];
    let currentBlockFields = [];
    let currentChoiceList;
    for (const field of schema.fields) {
        const prof = variables[field.name];
        if (prof && prof.role === "categorical") {
            const cList = prof.choiceList ?? (prof.optionsCount ? `opts_${prof.optionsCount}` : undefined);
            if (currentBlockFields.length === 0) {
                currentBlockFields.push(field.name);
                currentChoiceList = cList;
            }
            else if (cList && cList === currentChoiceList) {
                currentBlockFields.push(field.name);
            }
            else {
                if (currentBlockFields.length >= 3) {
                    categoricalBlocks.push({
                        blockKey: `block_${categoricalBlocks.length + 1}_${currentChoiceList ?? "cat"}`,
                        fieldNames: [...currentBlockFields],
                        choiceList: currentChoiceList,
                        domainSize: variables[currentBlockFields[0]]?.optionsCount ?? 0,
                    });
                }
                currentBlockFields = [field.name];
                currentChoiceList = cList;
            }
        }
        else {
            if (currentBlockFields.length >= 3) {
                categoricalBlocks.push({
                    blockKey: `block_${categoricalBlocks.length + 1}_${currentChoiceList ?? "cat"}`,
                    fieldNames: [...currentBlockFields],
                    choiceList: currentChoiceList,
                    domainSize: variables[currentBlockFields[0]]?.optionsCount ?? 0,
                });
            }
            currentBlockFields = [];
            currentChoiceList = undefined;
        }
    }
    if (currentBlockFields.length >= 3) {
        categoricalBlocks.push({
            blockKey: `block_${categoricalBlocks.length + 1}_${currentChoiceList ?? "cat"}`,
            fieldNames: [...currentBlockFields],
            choiceList: currentChoiceList,
            domainSize: variables[currentBlockFields[0]]?.optionsCount ?? 0,
        });
    }
    // 3. Collect repeat groups
    const repeatGroups = (schema.repeats ?? []).map((r) => ({
        name: r.name,
        label: r.label,
        path: r.path,
    }));
    return {
        variables,
        candidateKeys,
        quantitativeFields,
        stringFields,
        categoricalFields,
        categoricalBlocks,
        spatialFields,
        temporalFields: {
            startField,
            endField,
            dateFields,
        },
        repeatGroups,
        totalSubmissions,
    };
}
//# sourceMappingURL=schemaProfiler.js.map