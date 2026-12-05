import { mkdtemp, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { readToolFileInput } from "../../src/utils/fileInputs.js";
describe("readToolFileInput", () => {
    it("lee archivos desde ruta local", async () => {
        const dir = await mkdtemp(join(tmpdir(), "kobo-operator-"));
        const filePath = join(dir, "demo.txt");
        await writeFile(filePath, "hola");
        const result = await readToolFileInput({ filePath });
        expect(result.fileName).toBe("demo.txt");
        expect(result.buffer.toString("utf8")).toBe("hola");
    });
    it("lee archivos inline base64", async () => {
        const result = await readToolFileInput({
            inlineBase64: Buffer.from("hola").toString("base64"),
            fileName: "demo.txt",
            mimeType: "text/plain",
        });
        expect(result.fileName).toBe("demo.txt");
        expect(result.buffer.toString("utf8")).toBe("hola");
    });
});
//# sourceMappingURL=fileInputs.test.js.map