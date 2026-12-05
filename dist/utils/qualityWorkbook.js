import * as XLSX from "xlsx";
import { text, } from "./qualityEngine.js";
const BUCKET_LABEL = {
    aprobar: "Aprobar (100% correcto)",
    corregir: "Corregir y aprobar",
    revision_manual: "Revisión manual (En espera)",
    no_aprobar: "No aprobar",
    duplicado: "Duplicado (No aprobado)",
};
const STATUS_LABEL = {
    approved: "Aprobado",
    pending: "En espera",
    not_approved: "No aprobado",
    unset: "Sin validar",
};
const TARGET_LABEL = {
    approved: "Aprobado",
    pending: "En espera",
    not_approved: "No aprobado",
};
function sheetFrom(rows, emptyHeaders) {
    if (rows.length === 0) {
        return XLSX.utils.aoa_to_sheet([emptyHeaders]);
    }
    const sheet = XLSX.utils.json_to_sheet(rows);
    const headers = Object.keys(rows[0]);
    sheet["!cols"] = headers.map((header) => ({
        wch: Math.min(60, Math.max(header.length + 2, ...rows.slice(0, 200).map((row) => String(row[header] ?? "").length + 2))),
    }));
    sheet["!autofilter"] = { ref: sheet["!ref"] ?? "A1" };
    return sheet;
}
export function buildQualityWorkbook(analysis, records, options) {
    const byId = new Map(records.map((record) => [String(record._id), record]));
    const display = (result) => {
        const record = byId.get(result.id);
        const row = { _id: result.id, _uuid: result.uuid ?? "" };
        for (const field of options.displayFields ?? []) {
            const key = record && field in record
                ? field
                : Object.keys(record ?? {}).find((candidate) => candidate.split("/").pop() === field);
            row[field] = key && record ? text(record[key]) : "";
        }
        row["Estado actual"] = STATUS_LABEL[result.currentStatus];
        return row;
    };
    const sheets = [];
    const pick = (bucket) => analysis.results.filter((result) => !result.excluded && result.bucket === bucket);
    sheets.push([
        "1_Aprobar_limpios",
        pick("aprobar").map((result) => ({ ...display(result), "Acción": "Aprobar sin cambios" })),
        ["_id", "_uuid", "Estado actual", "Acción"],
    ]);
    const fixRows = [];
    for (const result of pick("corregir")) {
        for (const [field, value] of Object.entries(result.patch)) {
            const issue = result.issues.find((item) => item.field === field && item.suggested !== undefined);
            fixRows.push({
                ...display(result),
                Campo: field,
                Antes: text(result.before[field]),
                Después: text(value),
                Regla: issue?.rule ?? "",
                Confianza: issue?.confidence ?? "alta",
                Motivo: issue?.message ?? "",
                "Acción": "Editar y aprobar tras re-verificar",
            });
        }
    }
    sheets.push(["2_Corregir_y_aprobar", fixRows, ["_id", "Campo", "Antes", "Después"]]);
    const manualRows = (bucket, action) => pick(bucket).map((result) => ({
        ...display(result),
        Problemas: result.reasons.join(" | "),
        Sugerencias: result.issues
            .filter((issue) => issue.suggested !== undefined)
            .map((issue) => `${issue.field}: '${issue.current ?? ""}' → '${issue.suggested}' (${issue.confidence ?? "?"})`)
            .join(" | "),
        "Acción": action,
    }));
    sheets.push([
        "3_Revision_manual",
        manualRows("revision_manual", "Dejar En espera"),
        ["_id", "Problemas", "Sugerencias"],
    ]);
    sheets.push([
        "4_No_aprobar",
        manualRows("no_aprobar", "Marcar No aprobado"),
        ["_id", "Problemas", "Sugerencias"],
    ]);
    sheets.push([
        "5_Duplicados",
        pick("duplicado").map((result) => ({
            ...display(result),
            "Duplicado de": result.duplicateOf ?? "",
            Motivo: result.reasons.join(" | "),
            "Acción": "No aprobado (nunca se elimina)",
        })),
        ["_id", "Duplicado de", "Motivo"],
    ]);
    sheets.push([
        "Fuera_de_analisis",
        analysis.results
            .filter((result) => result.excluded)
            .map((result) => ({ ...display(result), Motivo: result.reasons.join(" | ") })),
        ["_id", "Estado actual", "Motivo"],
    ]);
    const detail = [];
    for (const result of analysis.results.filter((item) => !item.excluded)) {
        for (const issue of result.issues) {
            detail.push({
                ...display(result),
                Categoría: BUCKET_LABEL[result.bucket],
                Regla: issue.rule,
                Campo: issue.field ?? "",
                Severidad: issue.severity,
                Mensaje: issue.message,
                Actual: issue.current ?? "",
                Sugerido: issue.suggested ?? "",
                Confianza: issue.confidence ?? "",
                Corregible: issue.fixable ? "sí" : "no",
            });
        }
    }
    sheets.push(["Detalle_problemas", detail, ["_id", "Regla", "Campo", "Mensaje"]]);
    for (const status of ["approved", "pending", "not_approved", "unset"]) {
        sheets.push([
            `Estado_${STATUS_LABEL[status].replace(/\s+/gu, "_")}`,
            analysis.results
                .filter((result) => result.currentStatus === status)
                .map((result) => ({
                ...display(result),
                "Categoría del análisis": result.excluded ? "Fuera del análisis" : BUCKET_LABEL[result.bucket],
                "Estado propuesto": result.excluded ? "(sin cambio)" : TARGET_LABEL[result.targetStatus],
            })),
            ["_id", "Estado actual"],
        ]);
    }
    if (options.executionLog) {
        sheets.push(["Resultado_ejecucion", options.executionLog, ["_id", "Operación", "Resultado"]]);
    }
    for (const [name, rows] of options.extraSheets ?? []) {
        sheets.push([name, rows, ["Concepto", "Valor"]]);
    }
    const summary = [
        { Concepto: "Proyecto", Valor: options.projectLabel },
        { Concepto: "Registros totales", Valor: analysis.counts.total },
        { Concepto: "Fuera del análisis (por estado)", Valor: analysis.counts.excluded },
        ...Object.keys(BUCKET_LABEL).map((bucket) => ({
            Concepto: BUCKET_LABEL[bucket],
            Valor: analysis.counts[bucket],
        })),
        ...(analysis.unresolvedFields.length > 0
            ? [
                {
                    Concepto: "⚠ Campos pedidos que no existen en los datos",
                    Valor: analysis.unresolvedFields.join(", "),
                },
            ]
            : []),
    ];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, sheetFrom(summary, ["Concepto", "Valor"]), "Resumen");
    for (const [name, rows, headers] of sheets) {
        XLSX.utils.book_append_sheet(workbook, sheetFrom(rows, headers), name.slice(0, 31));
    }
    return XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
}
export function readTabularFile(buffer, sheetName) {
    const workbook = XLSX.read(buffer, { type: "buffer", cellDates: false });
    const sheet = sheetName ?? workbook.SheetNames[0];
    if (!sheet || !workbook.Sheets[sheet]) {
        throw new Error(`No se encontró la hoja '${sheetName ?? ""}'. Hojas disponibles: ${workbook.SheetNames.join(", ")}.`);
    }
    const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheet], {
        defval: "",
        raw: false,
    });
    return { rows, columns: Object.keys(rows[0] ?? {}), sheet };
}
/** Libro simple: una hoja por clave, con anchos y filtros; hojas vacías conservan su encabezado. */
export function sheetsToBuffer(sheets) {
    const workbook = XLSX.utils.book_new();
    for (const [name, rows, headers] of sheets) {
        XLSX.utils.book_append_sheet(workbook, sheetFrom(rows, headers ?? ["(sin datos)"]), name.slice(0, 31));
    }
    return XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
}
//# sourceMappingURL=qualityWorkbook.js.map