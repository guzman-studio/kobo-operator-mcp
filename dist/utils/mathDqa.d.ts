/**
 * Pure Mathematical and Statistical Algorithms for Data Quality Assurance (DQA)
 * Agnostic, high-performance, strictly typed implementations without heavy external dependencies.
 */
/**
 * Calculates the sample median of an array of numbers.
 */
export declare function calculateMedian(values: number[]): number;
/**
 * Calculates percentile p in [0, 1] using standard linear interpolation.
 */
export declare function calculatePercentile(values: number[], p: number): number;
/**
 * Calculates Median Absolute Deviation (MAD):
 * MAD = median(|X_i - median(X)|)
 */
export declare function calculateMad(values: number[], precomputedMedian?: number): number;
/**
 * Calculates Modified Z-Scores using Iglewicz and Hoaglin (1993):
 * M_i = 0.6745 * |x_i - median| / MAD
 * Threshold > 3.5 denotes severe outliers.
 */
export declare function calculateModifiedZScores(values: number[], threshold?: number): {
    zScores: number[];
    outliers: boolean[];
};
/**
 * Calculates Interquartile Range (IQR) and identifies mild and severe outliers.
 * Mild: x < Q1 - 1.5*IQR or x > Q3 + 1.5*IQR
 * Severe: x < Q1 - 3.0*IQR or x > Q3 + 3.0*IQR
 */
export declare function calculateIqrOutliers(values: number[]): {
    q1: number;
    q3: number;
    iqr: number;
    mildOutliers: boolean[];
    severeOutliers: boolean[];
};
/**
 * Detects sentinel values and artificial attractors (e.g. 0, -1, 99, 999, 9999, 9999999999999, 0000000000000, 10^p-1).
 */
export declare function detectSentinelValues(values: (string | number)[], minFrequency?: number): Array<{
    value: string | number;
    count: number;
    frequency: number;
}>;
/**
 * Calculates Shannon Entropy in base 2:
 * H(X) = - sum(p(x) * log2(p(x)))
 */
export declare function calculateShannonEntropy(distribution: Record<string, number> | string[]): number;
/**
 * Computes standard Levenshtein edit distance between strings a and b.
 */
export declare function levenshteinDistance(a: string, b: string): number;
/**
 * Computes normalized Levenshtein distance in [0, 1]:
 * D_norm = Levenshtein(a, b) / max(|a|, |b|)
 */
export declare function normalizedLevenshtein(a: string, b: string): number;
export interface IntervalItem {
    id: string;
    start: number;
    end: number;
    resourceKey?: string;
}
export interface IntervalOverlap {
    idA: string;
    idB: string;
    overlapSeconds: number;
}
/**
 * Detects temporal concurrency / overlaps where start_B < end_A for the same resource (device/enumerator/user).
 */
export declare function detectIntervalOverlaps(intervals: IntervalItem[]): IntervalOverlap[];
/**
 * Computes great-circle distance between two points in meters using Haversine formula.
 */
export declare function haversineDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number;
export interface SpatialPoint {
    id: string;
    lat: number;
    lon: number;
}
export interface SpatialCluster {
    clusterIndex: number;
    pointIds: string[];
}
/**
 * Detects artificial micro-spatial clustering where multiple records are within radiusMeters of each other.
 * Groups connected components of points with distance <= radiusMeters.
 */
export declare function detectSpatialClusters(points: SpatialPoint[], radiusMeters?: number): SpatialCluster[];
/**
 * Evaluates conformance to Benford's Law for unbounded positive continuous variables:
 * P(d) = log10(1 + 1/d) for d in {1..9}.
 */
export declare function benfordAnalysis(values: number[]): {
    chiSquare: number;
    leadingDigitCounts: Record<number, number>;
    isAnomalous: boolean;
};
