import type { ParsedFormStructure } from "../types.js";
export declare class WordParser {
    parse(buffer: Buffer): Promise<ParsedFormStructure>;
}
