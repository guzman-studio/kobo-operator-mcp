import type { ChoiceRow } from "../types.js";
export interface QuestionTypeInference {
    type: string;
    name: string;
    label: string;
    choices?: ChoiceRow[];
    warnings?: string[];
}
export declare class QuestionTypeMapper {
    inferType(label: string): QuestionTypeInference;
}
