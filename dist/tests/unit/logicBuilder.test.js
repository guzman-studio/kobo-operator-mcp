import { LogicBuilder } from "../../src/formBuilder/logicBuilder.js";
describe("LogicBuilder", () => {
    const logic = new LogicBuilder();
    it("infiere lógica condicional simple", () => {
        expect(logic.inferRelevant("Mostrar si tiene hijos es sí", ["tiene_hijos"])).toBe("${tiene_hijos} = 'yes'");
    });
    it("infiere restricciones comunes", () => {
        const constraint = logic.inferConstraint("edad entre 18 y 65");
        expect(constraint.constraint).toBe(". >= 18 and . <= 65");
    });
});
//# sourceMappingURL=logicBuilder.test.js.map