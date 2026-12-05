import { ExcelParser } from "./excelParser.js";
import { LogicBuilder } from "./logicBuilder.js";
import { NLFormBuilder } from "./nlFormBuilder.js";
import { QuestionTypeMapper } from "./questionTypeMapper.js";
import { WordParser } from "./wordParser.js";
import { XLSFormSerializer } from "./xlsformSerializer.js";
import { XLSFormValidator } from "./xlsformValidator.js";
export interface KoboFormBuilder {
    questionTypeMapper: QuestionTypeMapper;
    logicBuilder: LogicBuilder;
    xlsformValidator: XLSFormValidator;
    xlsformSerializer: XLSFormSerializer;
    nlFormBuilder: NLFormBuilder;
    excelParser: ExcelParser;
    wordParser: WordParser;
}
export declare function createFormBuilder(): KoboFormBuilder;
