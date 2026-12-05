import { ResponseFormatter } from "../../src/core/responseFormatter.js";
describe("ResponseFormatter", () => {
    const formatter = new ResponseFormatter();
    it("formatea proyectos como tabla", () => {
        const message = formatter.formatProjects([
            {
                uid: "proj-1",
                name: "Proyecto Demo",
                asset_type: "survey",
                status: "deployed",
                has_deployment: true,
                deployment__submission_count: 10,
                date_created: "2026-01-01",
                date_modified: "2026-01-02",
                settings: {},
            },
        ]);
        expect(message).toContain("| Nombre | Estado |");
        expect(message).toContain("Proyecto Demo");
    });
    it("devuelve userMessage para errores API", () => {
        const message = formatter.formatError({
            status: 401,
            code: "UNAUTHORIZED",
            message: "Unauthorized",
            userMessage: "Token inválido",
        });
        expect(message).toBe("Token inválido");
    });
});
//# sourceMappingURL=responseFormatter.test.js.map