import * as XLSX from "xlsx";
const surveyColumns = [
    "type",
    "name",
    "label",
    "hint",
    "required",
    "relevant",
    "constraint",
    "constraint_message",
    "calculation",
    "appearance",
    "default",
    "readonly",
];
const choiceColumns = ["list_name", "name", "label"];
const settingsColumns = ["form_title", "form_id", "default_language", "version", "style"];
function asSheet(rows, columns) {
    const normalizedRows = rows.map((row) => columns.reduce((accumulator, column) => {
        const record = row;
        accumulator[column] = record[column] == null ? "" : String(record[column]);
        return accumulator;
    }, {}));
    return XLSX.utils.json_to_sheet(normalizedRows, {
        header: columns,
        skipHeader: false,
    });
}
export class XLSFormSerializer {
    toXlsx(form) {
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, asSheet(form.survey, surveyColumns), "survey");
        XLSX.utils.book_append_sheet(workbook, asSheet(form.choices, choiceColumns), "choices");
        XLSX.utils.book_append_sheet(workbook, asSheet([form.settings], settingsColumns), "settings");
        return XLSX.write(workbook, {
            type: "buffer",
            bookType: "xlsx",
        });
    }
}
//# sourceMappingURL=xlsformSerializer.js.map