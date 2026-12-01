import { describe, expect, it } from "vitest";

import { loadConfig } from "../../src/config.js";

describe("loadConfig", () => {
  it("accepts KOBO_API_TOKEN and defaults the Kobo API URL", () => {
    const config = loadConfig({
      KOBO_API_TOKEN: "alias-token",
    });

    expect(config.KOBO_TOKEN).toBe("alias-token");
    expect(config.KOBO_API_URL).toBe("https://kf.kobotoolbox.org");
  });

  it("prefers KOBO_TOKEN when both token variables are present", () => {
    const config = loadConfig({
      KOBO_API_TOKEN: "alias-token",
      KOBO_TOKEN: "primary-token",
      KOBO_API_URL: "https://eu.kobotoolbox.org",
    });

    expect(config.KOBO_TOKEN).toBe("primary-token");
    expect(config.KOBO_API_URL).toBe("https://eu.kobotoolbox.org");
  });
});
