import { describe, expect, it } from "vitest";

import type { KoboSubmission } from "../../src/types.js";
import { analyzeWithAuto } from "../../src/utils/autoQuality.js";

const names = ["Juan Pérez", "Ana Díaz", "Luis Mora", "Carla Núñez", "Pedro Sosa", "Rosa Lara", "Mario Vega", "Elena Ríos"];

function base(i: number): KoboSubmission {
  return {
    _id: i,
    _submission_time: `2026-02-${String((i % 27) + 1).padStart(2, "0")}T10:00:00`,
    dni: String(1_000_000_000_000 + i * 7919),
    nombre: `${names[i % names.length]} ${i}`,
    edad: 20 + (i % 30),
    visita: "2026-01-15",
  } as unknown as KoboSubmission;
}

describe("análisis automático sin reglas", () => {
  const records: KoboSubmission[] = Array.from({ length: 40 }, (_v, index) => base(index + 1));
  records[4] = { ...records[4]!, edad: 250 }; // id 5: atípico
  records[9] = { ...records[9]!, visita: "2099-01-01" }; // id 10: fecha futura
  records[14] = { ...records[14]!, nombre: `  ${records[14]!.nombre}  ` }; // id 15: espacios (corregible)
  records[19] = { ...records[19]!, dni: "10000-00000-0" + "0000"[0] }; // id 20: longitud atípica
  records[24] = { ...records[24]!, dni: records[0]!.dni, nombre: records[0]!.nombre, edad: records[0]!.edad }; // id 25: duplicado de 1
  records[29] = { ...records[29]!, dni: records[1]!.dni }; // id 30: mismo DNI, otra persona
  const analysis = analyzeWithAuto(records, {});
  const bucket = (id: number) => analysis.results.find((r) => r.id === String(id))!.bucket;

  it("marca atípicos y fechas futuras para revisión", () => {
    expect(bucket(5)).toBe("revision_manual");
    expect(bucket(10)).toBe("revision_manual");
    expect(bucket(20)).toBe("revision_manual");
  });

  it("corrige espacios de forma segura", () => {
    expect(bucket(15)).toBe("corregir");
    expect(analysis.results.find((r) => r.id === "15")!.patch.nombre).toBe("Rosa Lara 15".replace("Rosa Lara", names[15 % names.length]!));
  });

  it("duplicado real → duplicado; mismo DNI otra persona → ambos en espera", () => {
    expect(bucket(25)).toBe("duplicado");
    expect(bucket(1)).toBe("aprobar");
    expect(bucket(30)).toBe("revision_manual");
    expect(bucket(2)).toBe("revision_manual");
  });

  it("deja aprobar los registros sin errores", () => {
    expect(bucket(3)).toBe("aprobar");
    expect(analysis.counts.total).toBe(40);
  });
});
