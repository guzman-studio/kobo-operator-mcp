import MockAdapter from "axios-mock-adapter";
import { KoboApiClient } from "../../src/api/client.js";
function createConfig() {
    return {
        KOBO_API_URL: "https://example.test",
        KOBO_TOKEN: "token",
        KOBO_DEFAULT_PROJECT_UID: "",
        KOBO_REQUEST_TIMEOUT_MS: 5_000,
        KOBO_MAX_RETRIES: 0,
        KOBO_CACHE_TTL_SECONDS: 60,
        KOBO_CONFIRMATION_TTL_MS: 300_000,
        KOBO_SESSION_TTL_MS: 1_800_000,
    };
}
describe("KoboApiClient", () => {
    it("cachea respuestas GET", async () => {
        const client = new KoboApiClient(createConfig());
        const mock = new MockAdapter(client.axios);
        mock.onGet("/api/v2/assets/?asset_type=survey").reply(200, { results: [], next: null });
        await client.get("/api/v2/assets/?asset_type=survey");
        await client.get("/api/v2/assets/?asset_type=survey");
        expect(mock.history.get).toHaveLength(1);
    });
    it("traduce errores 401 a mensajes de usuario", async () => {
        const client = new KoboApiClient(createConfig());
        const mock = new MockAdapter(client.axios);
        mock.onGet("/api/v2/assets/?asset_type=survey").reply(401, {});
        await expect(client.get("/api/v2/assets/?asset_type=survey")).rejects.toMatchObject({
            code: "UNAUTHORIZED",
            userMessage: expect.stringContaining("token"),
        });
    });
});
//# sourceMappingURL=client.test.js.map