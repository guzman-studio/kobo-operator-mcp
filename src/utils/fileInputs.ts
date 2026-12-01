import { readFile } from "node:fs/promises";
import { extname } from "node:path";

import type { KoboToolArtifact, ToolFileInput } from "../types.js";

const mimeByExtension: Record<string, string> = {
  ".csv": "text/csv",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".geojson": "application/geo+json",
  ".json": "application/json",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

export async function readToolFileInput(
  input: ToolFileInput,
): Promise<{ buffer: Buffer; fileName: string; mimeType: string }> {
  if ("filePath" in input && input.filePath) {
    const buffer = await readFile(input.filePath);
    const parts = input.filePath.split(/[\\/]/u);
    const fileName = parts[parts.length - 1] ?? "archivo";
    return {
      buffer,
      fileName,
      mimeType: inferMimeType(fileName),
    };
  }

  if (!("inlineBase64" in input)) {
    throw new Error("No se pudo resolver el contenido del archivo.");
  }

  const inlineInput = input as Extract<ToolFileInput, { inlineBase64: string }>;

  return {
    buffer: Buffer.from(inlineInput.inlineBase64, "base64"),
    fileName: inlineInput.fileName,
    mimeType: inlineInput.mimeType,
  };
}

export function inferMimeType(fileName: string): string {
  return mimeByExtension[extname(fileName).toLowerCase()] ?? "application/octet-stream";
}

export function toInlineArtifact(
  fileName: string,
  mimeType: string,
  buffer: Buffer,
): KoboToolArtifact {
  return {
    kind: "file_inline",
    name: fileName,
    mimeType,
    base64: buffer.toString("base64"),
  };
}
