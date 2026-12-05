function sortValue(value) {
    if (Array.isArray(value)) {
        return value.map(sortValue);
    }
    if (value && typeof value === "object") {
        return Object.keys(value)
            .sort()
            .reduce((accumulator, key) => {
            accumulator[key] = sortValue(value[key]);
            return accumulator;
        }, {});
    }
    return value;
}
export function stableJsonStringify(value) {
    return JSON.stringify(sortValue(value));
}
//# sourceMappingURL=stableJson.js.map