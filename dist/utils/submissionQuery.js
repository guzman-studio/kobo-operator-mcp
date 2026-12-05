const VALIDATION_QUERY_UID = {
    approved: "validation_status_approved",
    not_approved: "validation_status_not_approved",
    rejected: "validation_status_not_approved",
    pending: "validation_status_on_hold",
};
function toLowerText(value) {
    return String(value ?? "").toLowerCase();
}
function isEmpty(value) {
    return value == null || value === "";
}
function matchesTextQuery(submission, query) {
    if (!query) {
        return true;
    }
    return JSON.stringify(submission).toLowerCase().includes(query.toLowerCase());
}
function matchesFieldFilters(submission, filters) {
    if (!filters) {
        return true;
    }
    return Object.entries(filters).every(([field, value]) => {
        const currentValue = submission[field];
        if (Array.isArray(value)) {
            return value.includes(currentValue);
        }
        return currentValue === value;
    });
}
function matchesDateRange(submission, dateRange) {
    if (!dateRange?.gte && !dateRange?.lte) {
        return true;
    }
    const submissionTime = String(submission._submission_time ?? "");
    if (!submissionTime) {
        return false;
    }
    if (dateRange.gte && submissionTime < dateRange.gte) {
        return false;
    }
    if (dateRange.lte && submissionTime > dateRange.lte) {
        return false;
    }
    return true;
}
function inferValidationStatus(submission) {
    return toLowerText(submission._validation_status?.uid ??
        submission._validation_status?.label ??
        submission._validation_status);
}
function matchesValidationStatus(submission, validationStatus) {
    if (!validationStatus || validationStatus === "all") {
        return true;
    }
    return inferValidationStatus(submission) === validationStatus.toLowerCase();
}
export function buildSubmissionQueryObject(params, options = {}) {
    const query = {};
    if (params.query) {
        query.$text = params.query;
    }
    if (params.filters) {
        for (const [field, value] of Object.entries(params.filters)) {
            query[field] = value;
        }
    }
    if (params.dateRange?.gte || params.dateRange?.lte) {
        query._submission_time = {
            ...(params.dateRange.gte ? { $gte: params.dateRange.gte } : {}),
            ...(params.dateRange.lte ? { $lte: params.dateRange.lte } : {}),
        };
    }
    if (options.includeValidationStatus &&
        params.validationStatus &&
        params.validationStatus !== "all") {
        query["_validation_status.uid"] =
            VALIDATION_QUERY_UID[params.validationStatus] ?? params.validationStatus;
    }
    return Object.keys(query).length > 0 ? query : undefined;
}
export function applySubmissionQuery(submissions, params) {
    const filtered = submissions
        .filter((submission) => matchesTextQuery(submission, params.query))
        .filter((submission) => matchesFieldFilters(submission, params.filters))
        .filter((submission) => matchesDateRange(submission, params.dateRange))
        .filter((submission) => matchesValidationStatus(submission, params.validationStatus));
    const offset = params.offset ?? 0;
    const end = params.limit ? offset + params.limit : undefined;
    return filtered.slice(offset, end);
}
export function isSubmissionValueEmpty(value) {
    if (Array.isArray(value)) {
        return value.length === 0;
    }
    if (typeof value === "object" && value !== null) {
        return Object.keys(value).length === 0;
    }
    return isEmpty(value);
}
//# sourceMappingURL=submissionQuery.js.map