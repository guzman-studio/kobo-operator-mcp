import { resolve } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
function parseToolPayload(result) {
    const textBlock = result.content?.find((item) => item.type === "text");
    return JSON.parse(textBlock?.text ?? "{}");
}
describe("stdio MCP server", () => {
    const fixturePath = resolve(process.cwd(), "tests/fixtures/mock-stdio-server.ts");
    const tsxPath = resolve(process.cwd(), "node_modules/tsx/dist/cli.mjs");
    async function connectClient() {
        const transport = new StdioClientTransport({
            command: process.execPath,
            args: [tsxPath, fixturePath],
            cwd: process.cwd(),
            stderr: "pipe",
            env: {
                ...process.env,
            },
        });
        const client = new Client({
            name: "kobo-operator-test-client",
            version: "0.1.0",
        });
        await client.connect(transport);
        return { client, transport };
    }
    it("lista el registry completo de tools", async () => {
        const { client, transport } = await connectClient();
        try {
            const result = await client.listTools();
            expect(result.tools.length).toBeGreaterThanOrEqual(30);
            expect(result.tools.some((tool) => tool.name === "kobo_get_project_schema")).toBe(true);
        }
        finally {
            await transport.close();
        }
    });
    it("ejecuta una lectura simple y una búsqueda ambigua", async () => {
        const { client, transport } = await connectClient();
        try {
            const submissionResult = await client.callTool({
                name: "kobo_get_submission",
                arguments: {
                    projectUid: "proj-1",
                    submissionId: "1",
                },
            });
            const submissionPayload = parseToolPayload(submissionResult);
            expect(submissionPayload.success).toBe(true);
            expect(submissionPayload.message).toContain("Maria Garcia");
            const searchResult = await client.callTool({
                name: "kobo_search_submissions",
                arguments: {
                    projectUid: "proj-1",
                    query: "Maria",
                },
            });
            const searchPayload = parseToolPayload(searchResult);
            expect(searchPayload.success).toBe(true);
            expect(searchPayload.candidates.length).toBeGreaterThan(1);
        }
        finally {
            await transport.close();
        }
    });
    it("completa el flujo de confirmación y detecta expiración", async () => {
        const { client, transport } = await connectClient();
        try {
            const confirmation = await client.callTool({
                name: "kobo_delete_submission",
                arguments: {
                    projectUid: "proj-1",
                    submissionId: "1",
                },
            });
            const confirmationPayload = parseToolPayload(confirmation);
            expect(confirmationPayload.requiresConfirmation.token).toBeTruthy();
            const confirmed = await client.callTool({
                name: "kobo_delete_submission",
                arguments: {
                    projectUid: "proj-1",
                    submissionId: "1",
                    confirmationToken: confirmationPayload.requiresConfirmation.token,
                },
            });
            const confirmedPayload = parseToolPayload(confirmed);
            expect(confirmedPayload.success).toBe(true);
            const expiring = await client.callTool({
                name: "kobo_delete_submission",
                arguments: {
                    projectUid: "proj-1",
                    submissionId: "2",
                },
            });
            const expiringPayload = parseToolPayload(expiring);
            await new Promise((resolveDelay) => setTimeout(resolveDelay, 80));
            const expired = await client.callTool({
                name: "kobo_delete_submission",
                arguments: {
                    projectUid: "proj-1",
                    submissionId: "2",
                    confirmationToken: expiringPayload.requiresConfirmation.token,
                },
            });
            const expiredPayload = parseToolPayload(expired);
            expect(expiredPayload.success).toBe(false);
            expect(expiredPayload.message).toMatch(/expiró/u);
        }
        finally {
            await transport.close();
        }
    });
    it("devuelve medios como URL o inline", async () => {
        const { client, transport } = await connectClient();
        try {
            const mediaList = await client.callTool({
                name: "kobo_list_submission_media",
                arguments: {
                    projectUid: "proj-1",
                    submissionId: "2",
                },
            });
            const mediaPayload = parseToolPayload(mediaList);
            expect(mediaPayload.data).toHaveLength(1);
            const mediaUrl = await client.callTool({
                name: "kobo_get_media_file",
                arguments: {
                    referenceUrl: mediaPayload.data[0].url,
                    responseMode: "url",
                },
            });
            const mediaUrlPayload = parseToolPayload(mediaUrl);
            expect(mediaUrlPayload.artifacts[0].url).toContain("media");
            const mediaInline = await client.callTool({
                name: "kobo_get_media_file",
                arguments: {
                    referenceUrl: mediaPayload.data[0].url,
                    responseMode: "inlineBase64",
                },
            });
            const mediaInlinePayload = parseToolPayload(mediaInline);
            expect(mediaInlinePayload.artifacts[0].base64).toBeTruthy();
        }
        finally {
            await transport.close();
        }
    });
});
//# sourceMappingURL=stdio-server.test.js.map