import { defineConfig } from "@playwright/test";
export default defineConfig({
  testMatch: "**/*.pw.ts",
  testDir: "e2e",
  use: { channel: "chrome", baseURL: "http://127.0.0.1:5299" },
  webServer: {
    command: "npm start",
    env: { PORT: "5299", DUEL_DB: ":memory:", NODE_ENV: "test" },
    url: "http://127.0.0.1:5299",
  },
});
