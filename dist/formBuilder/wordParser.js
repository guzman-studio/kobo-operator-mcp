import mammoth from "mammoth";
export class WordParser {
    async parse(buffer) {
        const result = await mammoth.extractRawText({ buffer });
        const lines = result.value
            .split(/\r?\n/u)
            .map((line) => line.trim())
            .filter(Boolean);
        const title = lines[0] ?? "Formulario importado";
        const questions = lines.slice(1).map((line) => ({
            label: line.replace(/^[-*]\s*/u, ""),
            options: [...line.matchAll(/☐\s*([^☐]+)/gu)]
                .map((match) => match[1])
                .filter((value) => Boolean(value))
                .map((value) => value.trim()),
        }));
        return {
            title,
            questions,
        };
    }
}
//# sourceMappingURL=wordParser.js.map