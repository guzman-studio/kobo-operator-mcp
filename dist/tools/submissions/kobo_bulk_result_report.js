import { z } from "zod";
import { toInlineArtifact } from "../../utils/fileInputs.js";
import { safeToolCall, toolDescription, toolFileInputSchema } from "../helpers.js";
import { ensureMatchByPresent, loadBulkAnalysis } from "./bulkHelpers.js";
function toCsv(rows) {
    if (rows.length === 0) {
        return Buffer.from("", "utf8");
    }
    const headers = [...new Set(rows.flatMap((row) => Object.keys(row)))];
    const escape = (value) => `"${String(value ?? "").replace(/"/gu, '""')}"`;
    const lines = [
        headers.join(","),
        ...rows.map((row) => headers.map((header) => escape(row[header])).join(",")),
    ];
    return Buffer.from(lines.join("\n"), "utf8");
}
export function createKoboBulkResultReportTool(services) {
    const inputSchema = z.object({
        projectUid: z.string().optional(),
        file: toolFileInputSchema,
        matchBy: z.array(z.string().min(1)).optional(),
        format: z.enum(["csv", "json"]).default("csv"),
    });
    return {
        name: "kobo_bulk_result_report",
        description: toolDescription("Genera un reporte fila por fila del archivo masivo con errores, advertencias, estado de mapeo y campos de coincidencia para revisión.", "Generate a row-by-row report for a bulk file with errors, warnings, mapping status, and match fields for review."),
        inputSchema,
        handler: async (input, context) => safeToolCall(services, async () => {
            const { analysis } = await loadBulkAnalysis(services, context.sessionId, input);
            if (input.matchBy?.length) {
                ensureMatchByPresent(analysis, input.matchBy);
            }
            const errorByRow = new Map();
            const warningByRow = new Map();
            for (const issue of analysis.errors) {
                errorByRow.set(issue.row, [...(errorByRow.get(issue.row) ?? []), `${issue.field}: ${issue.message}`]);
            }
            for (const issue of analysis.warnings) {
                warningByRow.set(issue.row, [...(warningByRow.get(issue.row) ?? []), `${issue.field}: ${issue.message}`]);
            }
            const rows = analysis.records.map((record, index) => {
                const rowNumber = index + 2;
                const errors = errorByRow.get(rowNumber) ?? [];
                const warnings = warningByRow.get(rowNumber) ?? [];
                const status = errors.length > 0 ? "error" : warnings.length > 0 ? "warning" : "ready";
                return {
                    row: rowNumber,
                    status,
                    match_key: input.matchBy?.map((field) => `${field}=${String(record[field] ?? "")}`).join(" | ") ?? "",
                    errors: errors.join(" | "),
                    warnings: warnings.join(" | "),
                    ...record,
                };
            });
            const fileName = `bulk-report-${analysis.fileName.replace(/\.[^.]+$/u, "")}.${input.format}`;
            const buffer = input.format === "json"
                ? Buffer.from(JSON.stringify(rows, null, 2), "utf8")
                : toCsv(rows);
            return {
                success: true,
                data: {
                    totalRows: rows.length,
                    readyRows: rows.filter((row) => row.status === "ready").length,
                    warningRows: rows.filter((row) => row.status === "warning").length,
                    errorRows: rows.filter((row) => row.status === "error").length,
                },
                artifacts: [
                    toInlineArtifact(fileName, input.format === "json" ? "application/json" : "text/csv", buffer),
                ],
                message: `Reporte generado para ${rows.length} fila(s): ${rows.filter((row) => row.status === "ready").length} listas, ${rows.filter((row) => row.status === "warning").length} con advertencias y ${rows.filter((row) => row.status === "error").length} con errores.`,
            };
        }),
    };
}
//# sourceMappingURL=kobo_bulk_result_report.js.map