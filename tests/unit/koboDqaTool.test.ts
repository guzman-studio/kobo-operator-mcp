import { describe, it, expect, vi } from "vitest";
import { createKoboDqaTool } from "../../src/tools/submissions/kobo_dqa.js";
import type { ServerServices } from "../../src/services.js";

describe("kobo_dqa tool - Modos universales DQA", () => {
  const mockSchema = {
    projectUid: "proj_abc",
    projectName: "Encuesta Salud",
    settings: {},
    groups: [],
    repeats: [],
    choices: {},
    metadata: { totalQuestions: 3, languages: ["es"] },
    fields: [
      { name: "id_beneficiario", label: "DNI", type: "text", isRequired: true },
      { name: "edad", label: "Edad", type: "integer", isRequired: true },
      { name: "satisfaccion", label: "Satisfacción", type: "select_one escala", choiceList: "escala" },
    ],
  };

  const mockSubmissions = [
    {
      _id: 1,
      id_beneficiario: "00000000", // sentinel
      edad: 25,
      satisfaccion: "bueno",
    },
    {
      _id: 2,
      id_beneficiario: "45879632",
      edad: 30,
      satisfaccion: "bueno",
    },
    {
      _id: 3,
      id_beneficiario: "45879632", // duplicate key!
      edad: 30,
      satisfaccion: "bueno",
    },
  ];

  const mockServices = {
    core: {
      confirmationGuard: {
        requireConfirmation: vi.fn().mockImplementation((sessionId, req) => ({
          success: false,
          requiresConfirmation: {
            token: "test-token",
            action: req.toolName,
            destructive: req.destructive,
          },
          message: req.message,
        })),
        assertConfirmed: vi.fn(),
      },
      contextManager: {
        setActiveProject: vi.fn(),
        getContext: vi.fn().mockReturnValue({ activeProjectUid: "proj_abc" }),
      },
      responseFormatter: {
        formatError: vi.fn().mockImplementation((err) => String(err?.message ?? err)),
      },
    },
    apis: {
      projects: {
        getProject: vi.fn().mockResolvedValue({ name: "Encuesta Salud", uid: "proj_abc" }),
      },
      forms: {
        getProjectSchema: vi.fn().mockResolvedValue(mockSchema),
      },
      submissions: {
        listSubmissions: vi.fn().mockResolvedValue({
          count: 3,
          results: mockSubmissions,
        }),
        setValidationStatus: vi.fn().mockResolvedValue({}),
        bulkSetValidationStatus: vi.fn(async (_p: string, ids: string[]) => ({ succeeded: ids, failed: [] })),
      },
    },
  } as unknown as ServerServices;

  it("ejecuta modo scan/profile y genera reporte ejecutivo", async () => {
    const tool = createKoboDqaTool(mockServices);
    const result = await tool.handler(
      {
        projectUid: "proj_abc",
        mode: "scan",
        pageSize: 100,
        skipConfirmation: false,
        autoFix: false,
      },
      { sessionId: "test-session" },
    );

    expect(result.success).toBe(true);
    expect(result.message).toContain("REPORTE CIENTÍFICO DE CALIDAD DE DATOS (DQA)");
    expect(result.message).toContain("MÉTRICAS GLOBALES DEL ÍNDICE DE CALIDAD (Q_i)");
    expect((result.data as any)?.summary?.totalRecords).toBe(3);
  });

  it("ejecuta modo explain_record para desglosar el tensor de penalización", async () => {
    const tool = createKoboDqaTool(mockServices);
    const result = await tool.handler(
      {
        projectUid: "proj_abc",
        mode: "explain_record",
        submissionId: "1",
        pageSize: 100,
        skipConfirmation: false,
        autoFix: false,
      },
      { sessionId: "test-session" },
    );

    expect(result.success).toBe(true);
    expect(result.message).toContain("DESGLOSE CIENTÍFICO DE REGISTRO: ID 1");
    expect(result.message).toContain("Tensor de Penalización");
    expect((result.data as any)?.submissionId).toBe("1");
    expect((result.data as any)?.tensor).toBeDefined();
  });

  it("ejecuta modo remediate con confirmación segura requerida", async () => {
    const tool = createKoboDqaTool(mockServices);
    const result = await tool.handler(
      {
        projectUid: "proj_abc",
        mode: "remediate",
        pageSize: 100,
        skipConfirmation: false,
        autoFix: false,
      },
      { sessionId: "test-session" },
    );

    expect(result.requiresConfirmation).toBeDefined();
    expect(result.requiresConfirmation?.token).toBe("test-token");
  });

  it("ejecuta modo remediate con skipConfirmation o autoFix aplicando validación", async () => {
    const tool = createKoboDqaTool(mockServices);
    const result = await tool.handler(
      {
        projectUid: "proj_abc",
        mode: "remediate",
        pageSize: 100,
        skipConfirmation: true,
        autoFix: true,
      },
      { sessionId: "test-session" },
    );

    expect(result.success).toBe(true);
    expect(result.message).toContain("Reclasificación DQA completada: 3 registros actualizados.");
    expect(mockServices.apis.submissions.bulkSetValidationStatus).toHaveBeenCalled();
  });
});
