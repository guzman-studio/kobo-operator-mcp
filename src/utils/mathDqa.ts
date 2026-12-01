/**
 * Pure Mathematical and Statistical Algorithms for Data Quality Assurance (DQA)
 * Agnostic, high-performance, strictly typed implementations without heavy external dependencies.
 */

// ─── Continuous Statistics ──────────────────────────────────────────────────

/**
 * Calculates the sample median of an array of numbers.
 */
export function calculateMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 !== 0) {
    return sorted[mid]!;
  }
  return (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/**
 * Calculates percentile p in [0, 1] using standard linear interpolation.
 */
export function calculatePercentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  if (p <= 0) return Math.min(...values);
  if (p >= 1) return Math.max(...values);

  const sorted = [...values].sort((a, b) => a - b);
  const index = p * (sorted.length - 1);
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  const weight = index - lower;

  if (lower === upper) {
    return sorted[lower]!;
  }
  return (1 - weight) * sorted[lower]! + weight * sorted[upper]!;
}

/**
 * Calculates Median Absolute Deviation (MAD):
 * MAD = median(|X_i - median(X)|)
 */
export function calculateMad(values: number[], precomputedMedian?: number): number {
  if (values.length === 0) return 0;
  const med = precomputedMedian !== undefined ? precomputedMedian : calculateMedian(values);
  const deviations = values.map((v) => Math.abs(v - med));
  return calculateMedian(deviations);
}

/**
 * Calculates Modified Z-Scores using Iglewicz and Hoaglin (1993):
 * M_i = 0.6745 * |x_i - median| / MAD
 * Threshold > 3.5 denotes severe outliers.
 */
export function calculateModifiedZScores(
  values: number[],
  threshold = 3.5,
): { zScores: number[]; outliers: boolean[] } {
  if (values.length === 0) {
    return { zScores: [], outliers: [] };
  }

  const med = calculateMedian(values);
  const mad = calculateMad(values, med);

  let zScores: number[];

  if (mad > 0) {
    zScores = values.map((x) => (0.6745 * Math.abs(x - med)) / mad);
  } else {
    // If MAD is 0, fall back to mean absolute deviation
    const meanDev = values.reduce((sum, v) => sum + Math.abs(v - med), 0) / values.length;
    if (meanDev === 0) {
      // All values are identical
      zScores = values.map(() => 0);
    } else {
      zScores = values.map((x) => (0.6745 * Math.abs(x - med)) / (1.2533 * meanDev));
    }
  }

  const outliers = zScores.map((z) => z > threshold);
  return { zScores, outliers };
}

/**
 * Calculates Interquartile Range (IQR) and identifies mild and severe outliers.
 * Mild: x < Q1 - 1.5*IQR or x > Q3 + 1.5*IQR
 * Severe: x < Q1 - 3.0*IQR or x > Q3 + 3.0*IQR
 */
export function calculateIqrOutliers(values: number[]): {
  q1: number;
  q3: number;
  iqr: number;
  mildOutliers: boolean[];
  severeOutliers: boolean[];
} {
  if (values.length === 0) {
    return { q1: 0, q3: 0, iqr: 0, mildOutliers: [], severeOutliers: [] };
  }

  const q1 = calculatePercentile(values, 0.25);
  const q3 = calculatePercentile(values, 0.75);
  const iqr = q3 - q1;

  const mildLower = q1 - 1.5 * iqr;
  const mildUpper = q3 + 1.5 * iqr;
  const severeLower = q1 - 3.0 * iqr;
  const severeUpper = q3 + 3.0 * iqr;

  const mildOutliers = values.map((v) => (iqr === 0 ? false : v < mildLower || v > mildUpper));
  const severeOutliers = values.map((v) => (iqr === 0 ? false : v < severeLower || v > severeUpper));

  return { q1, q3, iqr, mildOutliers, severeOutliers };
}

/**
 * Detects sentinel values and artificial attractors (e.g. 0, -1, 99, 999, 9999, 9999999999999, 0000000000000, 10^p-1).
 */
export function detectSentinelValues(
  values: (string | number)[],
  minFrequency = 0.05,
): Array<{ value: string | number; count: number; frequency: number }> {
  if (values.length === 0) return [];

  const counts = new Map<string, { original: string | number; count: number }>();
  let totalValid = 0;

  for (const raw of values) {
    if (raw === null || raw === undefined || raw === "") continue;
    totalValid++;
    const key = String(raw).trim();
    const existing = counts.get(key);
    if (existing) {
      existing.count++;
    } else {
      counts.set(key, { original: raw, count: 1 });
    }
  }

  if (totalValid === 0) return [];

  const isSentinelPattern = (valStr: string): boolean => {
    // Repeated 9s: 99, 999, 9999, 9999999999999
    if (/^9{2,}$/.test(valStr)) return true;
    // Repeated 0s: 0, 00, 0000000000000
    if (/^0+$/.test(valStr)) return true;
    // Repeated 8s: 88, 888, 8888
    if (/^8{2,}$/.test(valStr)) return true;
    // Negative sentinels: -1, -9, -99, -999
    if (/^-(1|9{1,})$/.test(valStr)) return true;
    // Common text placeholders
    const lower = valStr.toLowerCase();
    if (["na", "n/a", "null", "none", "sin dato", "sd", "999", "-1", "0"].includes(lower)) return true;
    // 10^p - 1 check for numeric
    const num = Number(valStr);
    if (!Number.isNaN(num) && num > 0) {
      const p = Math.log10(num + 1);
      if (Math.abs(p - Math.round(p)) < 1e-9 && Math.round(p) >= 2) return true;
    }
    return false;
  };

  const results: Array<{ value: string | number; count: number; frequency: number }> = [];

  for (const [key, { original, count }] of counts.entries()) {
    const frequency = count / totalValid;
    // Check if matches sentinel heuristic and appears at least twice and exceeds minFrequency
    if (count >= 2 && frequency >= minFrequency && isSentinelPattern(key)) {
      results.push({ value: original, count, frequency });
    }
  }

  return results.sort((a, b) => b.frequency - a.frequency);
}

// ─── Information Theory and Strings ─────────────────────────────────────────

/**
 * Calculates Shannon Entropy in base 2:
 * H(X) = - sum(p(x) * log2(p(x)))
 */
export function calculateShannonEntropy(distribution: Record<string, number> | string[]): number {
  let counts: Record<string, number>;
  let total = 0;

  if (Array.isArray(distribution)) {
    counts = {};
    for (const item of distribution) {
      if (item === null || item === undefined || item === "") continue;
      counts[item] = (counts[item] ?? 0) + 1;
      total++;
    }
  } else {
    counts = distribution;
    for (const count of Object.values(counts)) {
      total += count;
    }
  }

  if (total <= 0) return 0;

  let entropy = 0;
  for (const count of Object.values(counts)) {
    if (count > 0) {
      const p = count / total;
      entropy -= p * Math.log2(p);
    }
  }

  return Math.max(0, entropy);
}

/**
 * Computes standard Levenshtein edit distance between strings a and b.
 */
export function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;

  if (m === 0) return n;
  if (n === 0) return m;

  // Use two rows for memory efficiency
  let prevRow = new Array<number>(n + 1);
  let currRow = new Array<number>(n + 1);

  for (let j = 0; j <= n; j++) {
    prevRow[j] = j;
  }

  for (let i = 1; i <= m; i++) {
    currRow[0] = i;
    const charA = a.charCodeAt(i - 1);

    for (let j = 1; j <= n; j++) {
      const charB = b.charCodeAt(j - 1);
      const cost = charA === charB ? 0 : 1;

      currRow[j] = Math.min(
        currRow[j - 1]! + 1,       // Insertion
        prevRow[j]! + 1,           // Deletion
        prevRow[j - 1]! + cost,    // Substitution
      );
    }

    [prevRow, currRow] = [currRow, prevRow];
  }

  return prevRow[n]!;
}

/**
 * Computes normalized Levenshtein distance in [0, 1]:
 * D_norm = Levenshtein(a, b) / max(|a|, |b|)
 */
export function normalizedLevenshtein(a: string, b: string): number {
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 0;
  return levenshteinDistance(a, b) / maxLen;
}

// ─── Temporal and Interval Topology ─────────────────────────────────────────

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
export function detectIntervalOverlaps(intervals: IntervalItem[]): IntervalOverlap[] {
  const overlaps: IntervalOverlap[] = [];
  if (intervals.length < 2) return overlaps;

  // Group by resourceKey
  const groups = new Map<string, IntervalItem[]>();
  for (const item of intervals) {
    if (isNaN(item.start) || isNaN(item.end) || item.start >= item.end) {
      continue;
    }
    const key = item.resourceKey ?? "__global__";
    const list = groups.get(key) ?? [];
    list.push(item);
    groups.set(key, list);
  }

  for (const list of groups.values()) {
    if (list.length < 2) continue;

    // Sort ascending by start time
    list.sort((a, b) => a.start - b.start);

    for (let i = 0; i < list.length - 1; i++) {
      const current = list[i]!;
      for (let j = i + 1; j < list.length; j++) {
        const next = list[j]!;
        // Since list is sorted by start, if next.start >= current.end, no further item can overlap with current
        if (next.start >= current.end) {
          break;
        }

        // Overlap exists
        const overlapStart = Math.max(current.start, next.start);
        const overlapEnd = Math.min(current.end, next.end);
        let diff = overlapEnd - overlapStart;

        // If timestamps are in epoch milliseconds (> 1e11), convert diff to seconds
        if (current.start > 1e11) {
          diff = diff / 1000;
        }

        if (diff > 0) {
          overlaps.push({
            idA: current.id,
            idB: next.id,
            overlapSeconds: Math.round(diff * 10) / 10,
          });
        }
      }
    }
  }

  return overlaps;
}

// ─── Spatial and Geodesic Topology ──────────────────────────────────────────

/**
 * Computes great-circle distance between two points in meters using Haversine formula.
 */
export function haversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  if (lat1 === lat2 && lon1 === lon2) return 0;

  const R = 6371000; // Earth radius in meters
  const toRad = Math.PI / 180;
  const dLat = (lat2 - lat1) * toRad;
  const dLon = (lon2 - lon1) * toRad;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLon / 2) * Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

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
export function detectSpatialClusters(
  points: SpatialPoint[],
  radiusMeters = 5,
): SpatialCluster[] {
  const validPoints = points.filter(
    (p) => !Number.isNaN(p.lat) && !Number.isNaN(p.lon) && (p.lat !== 0 || p.lon !== 0),
  );

  const n = validPoints.length;
  if (n < 2) return [];

  // Build adjacency list
  const adj: number[][] = Array.from({ length: n }, () => []);

  for (let i = 0; i < n - 1; i++) {
    const p1 = validPoints[i]!;
    for (let j = i + 1; j < n; j++) {
      const p2 = validPoints[j]!;
      const d = haversineDistanceMeters(p1.lat, p1.lon, p2.lat, p2.lon);
      if (d <= radiusMeters) {
        adj[i]!.push(j);
        adj[j]!.push(i);
      }
    }
  }

  // Find connected components
  const visited = new Uint8Array(n);
  const clusters: SpatialCluster[] = [];
  let clusterIndex = 0;

  for (let i = 0; i < n; i++) {
    if (visited[i] || adj[i]!.length === 0) continue;

    const component: number[] = [];
    const queue = [i];
    visited[i] = 1;

    while (queue.length > 0) {
      const curr = queue.pop()!;
      component.push(curr);

      for (const neighbor of adj[curr]!) {
        if (!visited[neighbor]) {
          visited[neighbor] = 1;
          queue.push(neighbor);
        }
      }
    }

    if (component.length >= 2) {
      clusters.push({
        clusterIndex: ++clusterIndex,
        pointIds: component.map((idx) => validPoints[idx]!.id),
      });
    }
  }

  return clusters;
}

// ─── First-Digit Distribution (Benford's Law) ───────────────────────────────

/**
 * Evaluates conformance to Benford's Law for unbounded positive continuous variables:
 * P(d) = log10(1 + 1/d) for d in {1..9}.
 */
export function benfordAnalysis(values: number[]): {
  chiSquare: number;
  leadingDigitCounts: Record<number, number>;
  isAnomalous: boolean;
} {
  const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0 };
  let n = 0;

  for (const v of values) {
    if (v <= 0 || !Number.isFinite(v)) continue;
    // Extract first significant digit
    const str = String(v).replace(/^0+\.?0*/, "");
    const firstChar = str[0];
    if (firstChar && firstChar >= "1" && firstChar <= "9") {
      const digit = Number(firstChar);
      counts[digit] = (counts[digit] ?? 0) + 1;
      n++;
    }
  }

  if (n < 30) {
    // Too few samples for reliable Chi-Square test
    return { chiSquare: 0, leadingDigitCounts: counts, isAnomalous: false };
  }

  let chiSquare = 0;
  for (let d = 1; d <= 9; d++) {
    const expectedProp = Math.log10(1 + 1 / d);
    const expectedCount = n * expectedProp;
    const observedCount = counts[d] ?? 0;
    chiSquare += Math.pow(observedCount - expectedCount, 2) / expectedCount;
  }

  // Critical value for chi-square with 8 degrees of freedom at alpha = 0.01 is 20.09
  const isAnomalous = chiSquare > 20.09;

  return { chiSquare: Math.round(chiSquare * 100) / 100, leadingDigitCounts: counts, isAnomalous };
}
