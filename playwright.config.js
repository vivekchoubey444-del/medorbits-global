import { defineConfig, devices } from "@playwright/test";

/**
 * MedOrbits -- Playwright Configuration
 * Version: 1.0.0
 */

const isCI = Boolean(process.env.CI);

const baseURL =
  process.env.PLAYWRIGHT_BASE_URL ||
  "http://127.0.0.1:3000";

export default defineConfig({
  testDir: "./tests/e2e",

  testMatch: [
    "**/*.spec.ts",
    "**/*.spec.js",
    "**/*.test.ts",
    "**/*.test.js",
  ],

  fullyParallel: true,

  forbidOnly: isCI,

  retries: isCI ? 2 : 0,

  workers: isCI ? 2 : undefined,

  timeout: 30_000,

  expect: {
    timeout: 10_000,
  },

  reporter: [
    ["list"],
    [
      "html",
      {
        outputFolder: "playwright-report",
        open: "never",
      },
    ],
    ["junit", { outputFile: "test-results/junit.xml" }],
  ],

  outputDir: "test-results/artifacts",

  use: {
    baseURL,

    actionTimeout: 15_000,

    navigationTimeout: 30_000,

    trace: "retain-on-failure",

    screenshot: "only-on-failure",

    video: "retain-on-failure",

    ignoreHTTPSErrors: false,

    acceptDownloads: true,

    headless: true,

    ...devices["Desktop Chrome"],
  },

  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        browserName: "chromium",
      },
    },
  ],

  // Configure webServer only after confirming the
  // correct MedOrbits application start command.

  globalTimeout: isCI ? 15 * 60 * 1000 : undefined,

  maxFailures: isCI ? 10 : undefined,
});
