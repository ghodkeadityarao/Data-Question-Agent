import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  // Uses the Google Chrome already installed. In CI, run `npx playwright install chrome` first.
  use: { channel: "chrome", baseURL: "http://127.0.0.1:8799" },
  webServer: {
    command: `${process.env.PYTHON ?? "python3"} e2e/stub_server.py`,
    url: "http://127.0.0.1:8799/health",
  },
});
