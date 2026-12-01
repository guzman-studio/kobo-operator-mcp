import { afterEach, describe, expect, it } from "vitest";

import { isMaskingEnabled, maskText, maskValue } from "../../src/utils/maskPii.js";

afterEach(() => {
  delete process.env.KOBO_MASK_PII;
});

describe("maskPii", () => {
  it("oculta documentos, teléfonos y correos conservando los 2 últimos dígitos", () => {
    expect(maskText("DUI 01234567-8 tel 7777 8888 correo ana.lopez@mail.org")).toBe("DUI *******78 tel ******88 correo a***@mail.org");
  });

  it("no toca fechas, marcas de tiempo en rutas ni números cortos", () => {
    expect(maskText("2026-11-06")).toBe("2026-11-06");
    expect(maskText("C:/respaldos/eliminados-1762400000000/xml")).toBe("C:/respaldos/eliminados-1762400000000/xml");
    expect(maskText("edad 34, 4 personas")).toBe("edad 34, 4 personas");
  });

  it("no enmascara identificadores técnicos pero sí valores de datos", () => {
    const masked = maskValue({ _id: "5275999", submissionId: "5275999", dni: "0123456789012", lista: [{ tel: "77778888" }], n: 12345678 }) as Record<string, unknown>;
    expect(masked._id).toBe("5275999");
    expect(masked.submissionId).toBe("5275999");
    expect(masked.dni).toBe("***********12");
    expect(masked.lista).toEqual([{ tel: "******88" }]);
    expect(masked.n).toBe(12345678);
  });

  it("solo se activa con KOBO_MASK_PII", () => {
    expect(isMaskingEnabled()).toBe(false);
    process.env.KOBO_MASK_PII = "true";
    expect(isMaskingEnabled()).toBe(true);
  });
});
