import { XLSFormValidator } from "../../src/formBuilder/xlsformValidator.js";
describe("XLSFormValidator", () => {
    const validator = new XLSFormValidator();
    it("detecta nombres duplicados y listas faltantes", () => {
        const result = validator.validate({
            survey: [
                { type: "text", name: "nombre", label: "Nombre", required: "yes" },
                { type: "select_one missing", name: "nombre", label: "Tipo", required: "yes" },
            ],
            choices: [],
            settings: {
                form_title: "Demo",
                form_id: "demo",
                default_language: "Spanish",
                version: "20260418120000",
            },
        });
        expect(result.valid).toBe(false);
        expect(result.errors.some((error) => error.message.includes("duplicado"))).toBe(true);
        expect(result.errors.some((error) => error.message.includes("no existe"))).toBe(true);
    });
});
//# sourceMappingURL=xlsformValidator.test.js.map