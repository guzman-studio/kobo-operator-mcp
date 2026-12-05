import { DisambiguationEngine } from "../../src/core/disambiguationEngine.js";
describe("DisambiguationEngine", () => {
    const engine = new DisambiguationEngine();
    it("resuelve una coincidencia única fuerte", () => {
        const result = engine.resolve({
            query: "Maria Garcia",
            candidates: [
                { _id: 1, nombre: "Maria Garcia", region: "Norte" },
                { _id: 2, nombre: "Ana Lopez", region: "Sur" },
            ],
            fuseKeys: ["nombre", "region"],
        });
        expect(result.resolved).toBe(true);
        expect(result.uniqueMatch?._id).toBe(1);
    });
    it("devuelve candidatos cuando la búsqueda es ambigua", () => {
        const result = engine.resolve({
            query: "Maria",
            candidates: [
                { _id: 1, nombre: "Maria Garcia", region: "Norte" },
                { _id: 2, nombre: "Maria Perez", region: "Sur" },
            ],
            fuseKeys: ["nombre", "region"],
        });
        expect(result.resolved).toBe(false);
        expect(result.candidates?.length).toBeGreaterThan(1);
    });
});
//# sourceMappingURL=disambiguationEngine.test.js.map