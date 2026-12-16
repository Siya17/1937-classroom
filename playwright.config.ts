import "dotenv/config";
import { defineConfig } from "@playwright/test";
if (
  process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID !== "demo-classroom" ||
  !process.env.FIRESTORE_EMULATOR_HOST ||
  !process.env.FIREBASE_AUTH_EMULATOR_HOST
)
  throw new Error(
    "Run the browser suite against the demo-classroom Firebase emulators.",
  );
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
