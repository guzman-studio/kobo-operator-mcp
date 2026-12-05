import type { ParsedFormStructure, XLSFormJSON } from "../types.js";
import { LogicBuilder } from "./logicBuilder.js";
import { QuestionTypeMapper } from "./questionTypeMapper.js";
import { XLSFormValidator } from "./xlsformValidator.js";
export interface BuildResult {
    form: XLSFormJSON;
    summary: {
        title: string;
        questionCount: number;
        choiceLists: number;
    };
    pendingOptions: string[];
    validation: ReturnType<XLSFormValidator["validate"]>;
}
export declare class NLFormBuilder {
    private readonly typeMapper;
    private readonly logicBuilder;
    private readonly validator;
    constructor(typeMapper: QuestionTypeMapper, logicBuilder: LogicBuilder, validator: XLSFormValidator);
    buildFromDescription(description: string, language?: string): BuildResult;
    buildFromStructure(structure: ParsedFormStructure, language?: string): BuildResult;
    private buildForm;
    private buildVersion;
}
