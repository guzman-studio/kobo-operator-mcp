import { describe, it, expect } from "vitest";
import {
  calculateMedian,
  calculatePercentile,
  calculateMad,
  calculateModifiedZScores,
  calculateIqrOutliers,
  detectSentinelValues,
  calculateShannonEntropy,
  levenshteinDistance,
  normalizedLevenshtein,
  detectIntervalOverlaps,
  haversineDistanceMeters,
  detectSpatialClusters,
  benfordAnalysis,
} from "../../src/utils/mathDqa.js";

describe("mathDqa - Algoritmos Estadísticos y Topológicos Puros", () => {
  it("calcula medianas y percentiles con precisión", () => {
    expect(calculateMedian([])).toBe(0);
    expect(calculateMedian([5])).toBe(5);
    expect(calculateMedian([1, 3, 2])).toBe(2);
    expect(calculateMedian([1, 2, 3, 4])).toBe(2.5);

    expect(calculatePercentile([10, 20, 30, 40, 50], 0.5)).toBe(30);
    expect(calculatePercentile([10, 20, 30, 40, 50], 0.25)).toBe(20);
    expect(calculatePercentile([10, 20, 30, 40, 50], 0.75)).toBe(40);
  });

  it("calcula MAD y Z-scores modificados (Iglewicz & Hoaglin)", () => {
    // Conjunto con outlier extremo en 100
    const data = [10, 11, 12, 10, 11, 12, 100];
    const med = calculateMedian(data);
    expect(med).toBe(11);

    const mad = calculateMad(data);
    expect(mad).toBe(1);

    const { zScores, outliers } = calculateModifiedZScores(data);
    expect(outliers[6]).toBe(true); // 100 es outlier severo
    expect(zScores[6]).toBeGreaterThan(3.5);
    expect(outliers[0]).toBe(false);
  });

  it("calcula outliers IQR correctamente", () => {
    const data = [1, 2, 2, 3, 3, 3, 4, 4, 5, 20];
    const { q1, q3, iqr, mildOutliers, severeOutliers } = calculateIqrOutliers(data);
    expect(q1).toBeLessThan(q3);
    expect(iqr).toBe(q3 - q1);
    expect(mildOutliers[9]).toBe(true); // 20 es outlier
  });

  it("detecta valores centinela acumulados (0, 999, NA, etc.)", () => {
    const data = [25, 30, 28, 999, 999, 999, 999, 0, 0, 0, 32, 27];
    const sentinels = detectSentinelValues(data, 0.1);
    const found999 = sentinels.find((s) => s.value === 999);
    const found0 = sentinels.find((s) => s.value === 0);

    expect(found999).toBeDefined();
    expect(found999!.count).toBe(4);
    expect(found0).toBeDefined();
    expect(found0!.count).toBe(3);
  });

  it("calcula entropía de Shannon (straightlining)", () => {
    // Si todas las respuestas son iguales, entropía es 0 (straightlining perfecto)
    const invariant = ["A", "A", "A", "A", "A"];
    expect(calculateShannonEntropy(invariant)).toBe(0);

    // Si las respuestas son variadas uniformemente (4 opciones con igual frecuencia)
    const diverse = ["A", "B", "C", "D"];
    // H = -4 * (0.25 * log2(0.25)) = -4 * (0.25 * -2) = 2.0
    expect(calculateShannonEntropy(diverse)).toBeCloseTo(2.0, 5);
  });

  it("calcula distancia de Levenshtein y su normalización", () => {
    expect(levenshteinDistance("Kobo", "Kobo")).toBe(0);
    expect(levenshteinDistance("kitten", "sitting")).toBe(3);
    expect(normalizedLevenshtein("kitten", "sitting")).toBeCloseTo(3 / 7, 5);
  });

  it("detecta solapamientos temporales de intervalos concurrentes", () => {
    const intervals = [
      { id: "sub1", start: 1000, end: 2000, resourceKey: "agent_1" },
      { id: "sub2", start: 1500, end: 2500, resourceKey: "agent_1" }, // Overlap con sub1
      { id: "sub3", start: 3000, end: 4000, resourceKey: "agent_1" }, // No overlap
      { id: "sub4", start: 1500, end: 2500, resourceKey: "agent_2" }, // Distinto agente -> no overlap
    ];

    const overlaps = detectIntervalOverlaps(intervals);
    expect(overlaps).toHaveLength(1);
    expect(overlaps[0]!.idA).toBe("sub1");
    expect(overlaps[0]!.idB).toBe("sub2");
    expect(overlaps[0]!.overlapSeconds).toBe(500);
  });

  it("calcula distancia Haversine y detecta micro-clusters espaciales", () => {
    // Coordenadas idénticas o a menos de 5 metros
    const lat = -12.046374;
    const lon = -77.042793;
    // Un punto a ~1 metro
    const latClose = lat + 0.000008;
    const lonClose = lon;
    // Un punto lejos (~5 km)
    const latFar = lat + 0.05;

    const d = haversineDistanceMeters(lat, lon, latClose, lonClose);
    expect(d).toBeLessThan(5);

    const points = [
      { id: "p1", lat, lon },
      { id: "p2", lat: latClose, lon: lonClose },
      { id: "p3", lat: latFar, lon },
    ];

    const clusters = detectSpatialClusters(points, 5);
    expect(clusters).toHaveLength(1);
    expect(clusters[0]!.pointIds).toContain("p1");
    expect(clusters[0]!.pointIds).toContain("p2");
    expect(clusters[0]!.pointIds).not.toContain("p3");
  });

  it("evalúa conformidad con la Ley de Benford", () => {
    // Generar datos sintéticos siguiendo distribución logarítmica de Benford
    const syntheticBenford: number[] = [];
    for (let i = 1; i <= 9; i++) {
      const prop = Math.log10(1 + 1 / i);
      const count = Math.round(prop * 1000);
      for (let c = 0; c < count; c++) {
        syntheticBenford.push(i * 100 + Math.random() * 50);
      }
    }

    const res = benfordAnalysis(syntheticBenford);
    expect(res.isAnomalous).toBe(false);
  });
});
