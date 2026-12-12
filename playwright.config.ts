import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  timeout: 60000,
  use: {
    baseURL: "http://localhost:" + (process.env.CLASSROOM_TEST_PORT ?? "3000"),
    channel: process.env.PLAYWRIGHT_CHANNEL,
  },
  webServer: {
    command:
      "npm run dev -- --port " + (process.env.CLASSROOM_TEST_PORT ?? "3000"),
    url: "http://localhost:" + (process.env.CLASSROOM_TEST_PORT ?? "3000"),
    reuseExistingServer: !process.env.CI,
    timeout: 120000,
  },
});
