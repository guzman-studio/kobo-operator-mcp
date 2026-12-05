import { QuestionTypeMapper } from "../../src/formBuilder/questionTypeMapper.js";
describe("QuestionTypeMapper", () => {
    const mapper = new QuestionTypeMapper();
    it("detecta preguntas sí/no", () => {
        const result = mapper.inferType("¿Tiene hijos?");
        expect(result.type).toBe("select_one yes_no");
        expect(result.choices?.length).toBe(2);
    });
    it("detecta opciones inline", () => {
        const result = mapper.inferType("Región (Norte, Sur, Este)");
        expect(result.type).toContain("select_one");
        expect(result.choices?.map((choice) => choice.label)).toEqual(["Norte", "Sur", "Este"]);
    });
});
//# sourceMappingURL=questionTypeMapper.test.js.map