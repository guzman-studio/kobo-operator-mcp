import type { KoboToolArtifact, ToolFileInput } from "../types.js";
export declare function readToolFileInput(input: ToolFileInput): Promise<{
    buffer: Buffer;
    fileName: string;
    mimeType: string;
}>;
export declare function inferMimeType(fileName: string): string;
export declare function toInlineArtifact(fileName: string, mimeType: string, buffer: Buffer): KoboToolArtifact;
