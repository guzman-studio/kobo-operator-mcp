import * as XLSX from "xlsx";
function getString(value) {
    return value == null ? "" : String(value).trim();
}
export class ExcelParser {
    parse(buffer) {
        const workbook = XLSX.read(buffer, { type: "buffer" });
        const sheetNames = workbook.SheetNames;
        if (sheetNames.includes("survey") && sheetNames.includes("choices") && sheetNames.includes("settings")) {
            const surveySheet = workbook.Sheets.survey;
            const settingsSheet = workbook.Sheets.settings;
            if (!surveySheet || !settingsSheet) {
                throw new Error("El archivo XLSForm no contiene todas las hojas esperadas.");
            }
            const surveyRows = XLSX.utils.sheet_to_json(surveySheet);
            const settingsRows = XLSX.utils.sheet_to_json(settingsSheet);
            const title = getString(settingsRows[0]?.form_title) || "Formulario importado";
            return {
                title,
                questions: surveyRows
                    .filter((row) => typeof row.label === "string" && typeof row.type === "string")
                    .map((row) => ({
                    label: getString(row.label),
                    possibleType: getString(row.type),
                })),
                rawSheets: Object.fromEntries(sheetNames.map((name) => [
                    name,
                    XLSX.utils.sheet_to_json(workbook.Sheets[name], { header: 1 }),
                ])),
            };
        }
        const firstSheetName = sheetNames[0];
        const firstSheet = firstSheetName ? workbook.Sheets[firstSheetName] : undefined;
        if (!firstSheet || !firstSheetName) {
            throw new Error("El archivo Excel no contiene hojas legibles.");
        }
        const rows = XLSX.utils.sheet_to_json(firstSheet, { header: 1 });
        return {
            title: firstSheetName,
            questions: rows
                .map((row) => row.filter((cell) => getString(cell)))
                .filter((row) => row.length > 0)
                .map((row) => {
                const options = row.length > 1 ? row.slice(1).map((cell) => getString(cell)).filter(Boolean) : [];
                return {
                    label: getString(row[0]),
                    ...(options.length > 0 ? { options } : {}),
                };
            }),
            rawSheets: Object.fromEntries(sheetNames.map((name) => [
                name,
                XLSX.utils.sheet_to_json(workbook.Sheets[name], { header: 1 }),
            ])),
        };
    }
}
//# sourceMappingURL=excelParser.js.map