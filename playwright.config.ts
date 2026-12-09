import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  timeout: 45_000,
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  use: {
    headless: true,
    ...devices["Desktop Chrome"],
  },
  webServer: {
    command: "node scripts/test-server.mjs",
    port: 4173,
    reuseExistingServer: true,
  },
});
