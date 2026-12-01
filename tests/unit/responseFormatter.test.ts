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

  it("formatea el mapeo de columnas", () => {
    const message = formatter.formatColumnMappings([
      {
        sourceColumn: "Nombre",
        targetField: "nombre",
        targetLabel: "Nombre",
        status: "mapped",
        confidence: "high",
        reason: "Coincide exactamente con la etiqueta visible del campo.",
      },
    ]);

    expect(message).toContain("Mapeo propuesto de columnas");
    expect(message).toContain("Nombre");
    expect(message).toContain("nombre");
  });

  it("resume diferencias de formulario de forma legible", () => {
    const message = formatter.formatFormDiff({
      addedFields: ["telefono"],
      removedFields: ["tiene_hijos"],
      changedFields: [
        {
          field: "region",
          changes: ["tipo: text -> select_one region"],
        },
      ],
      titleChanged: true,
    });

    expect(message).toContain("Campos agregados: 1");
    expect(message).toContain("telefono");
    expect(message).toContain("tiene_hijos");
    expect(message).toContain("region");
    expect(message).toContain("Título cambiado: sí");
  });

  it("formatea análisis agregados y cola de revisión", () => {
    const analysisMessage = formatter.formatAnalysisResult("distribution", {
      totalMatched: 3,
      rows: [
        {
          value: "Norte",
          count: 2,
        },
      ],
    });
    const queueMessage = formatter.formatReviewQueue([
      {
        submissionId: "10",
        issueCount: 2,
        highestSeverity: "error",
        issues: [
          {
            code: "required:nombre",
            severity: "error",
            message: "Falta nombre",
          },
        ],
        preview: {
          nombre: "Eladio",
          region: "Norte",
        },
      },
    ]);

    expect(analysisMessage).toContain("Distribución calculada");
    expect(analysisMessage).toContain("Norte");
    expect(queueMessage).toContain("Cola de revisión");
    expect(queueMessage).toContain("10");
  });
});
