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

export function createFormBuilder(): KoboFormBuilder {
  const questionTypeMapper = new QuestionTypeMapper();
  const logicBuilder = new LogicBuilder();
  const xlsformValidator = new XLSFormValidator();

  return {
    questionTypeMapper,
    logicBuilder,
    xlsformValidator,
    xlsformSerializer: new XLSFormSerializer(),
    nlFormBuilder: new NLFormBuilder(questionTypeMapper, logicBuilder, xlsformValidator),
    excelParser: new ExcelParser(),
    wordParser: new WordParser(),
  };
}
