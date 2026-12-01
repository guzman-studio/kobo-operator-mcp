import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { getMaxOutputChars, limitToolOutput } from "../../src/utils/outputLimit.js";

afterEach(() => {
  delete process.env.KOBO_MAX_OUTPUT_CHARS;
});

describe("limitToolOutput", () => {
  it("deja intacta una respuesta pequeña", () => {
    const text = limitToolOutput("t", { success: true, message: "ok", data: { a: 1 } }, tmpdir());
    expect(JSON.parse(text).data).toEqual({ a: 1 });
  });

  it("recorta las listas grandes y guarda la respuesta completa en un archivo", () => {
    process.env.KOBO_MAX_OUTPUT_CHARS = "5000";
    const dir = mkdtempSync(join(tmpdir(), "kobo-out-"));
    const rows = Array.from({ length: 2000 }, (_, i) => ({ id: i, texto: "x".repeat(20) }));
    const text = limitToolOutput("kobo_x", { success: true, message: "m", data: { rows } }, dir);
    expect(text.length).toBeLessThanOrEqual(5100);
    const parsed = JSON.parse(text) as { data: { rows: unknown[] }; message: string };
    expect(parsed.data.rows).toHaveLength(21);
    const file = /Resultado completo en (.+?) Usa/u.exec(parsed.message)![1]!;
    expect(existsSync(file)).toBe(true);
    expect(JSON.parse(readFileSync(file, "utf8")).data.rows).toHaveLength(2000);
  });

  it("un objeto enorme y anidado sigue devolviendo JSON válido y dentro del tope", () => {
    process.env.KOBO_MAX_OUTPUT_CHARS = "3000";
    const dir = mkdtempSync(join(tmpdir(), "kobo-out-"));
    const nested = { a: { b: { c: { d: "x".repeat(50_000), e: Array.from({ length: 5000 }, (_, i) => ({ i })) } } } };
    const text = limitToolOutput("kobo_y", { success: true, message: "m", data: nested }, dir);
    expect(text.length).toBeLessThanOrEqual(3500);
    const parsed = JSON.parse(text) as { success: boolean; message: string };
    expect(parsed.success).toBe(true);
  });

  it("0 desactiva el tope y un valor inválido usa el predeterminado", () => {
    process.env.KOBO_MAX_OUTPUT_CHARS = "0";
    expect(getMaxOutputChars()).toBe(0);
    process.env.KOBO_MAX_OUTPUT_CHARS = "abc";
    expect(getMaxOutputChars()).toBe(60000);
  });
});
