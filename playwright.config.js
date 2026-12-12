import { defineConfig, devices } from "@playwright/test";

/**
 * ============================================================
 * MEDORBITS -- PLAYWRIGHT CONFIGURATION
 * File: playwright.config.ts
 * Version: 1.1.0
 *
 * Purpose:
 *   Configure reliable end-to-end browser testing.
 *
 * Coverage:
 *   - Chromium browser testing
 *   - Local development
 *   - GitHub Actions CI
 *   - HTML and JUnit reporting
 *   - Failure screenshots, videos, and traces
 *
 * Security:
 *   - HTTPS certificate validation enabled
 *   - No hardcoded credentials
 *   - Environment-based application URL
 * ============================================================
 */

const isCI = process.env.CI === "true";

const baseURL =
  process.env.PLAYWRIGHT_BASE_URL?.trim() ||
  "http://127.0.0.1:3000";

const testTimeout = 30_000;
const assertionTimeout = 10_000;

export default defineConfig({
  // ----------------------------------------------------------
  // Test discovery
  // ----------------------------------------------------------

  testDir: "./tests/e2e",

  testMatch: [
    "**/*.spec.ts",
    "**/*.spec.js",
    "**/*.test.ts",
    "**/*.test.js"
  ],

  // ----------------------------------------------------------
  // Execution
  // ----------------------------------------------------------

  fullyParallel: true,

  forbidOnly: isCI,

  retries: isCI ? 2 : 0,

  ...(isCI ? { workers: 2 } : {}),

  timeout: testTimeout,

  globalTimeout: isCI ? 15 * 60 * 1000 : 0,

  ...(isCI ? { maxFailures: 10 } : {}),

  // ----------------------------------------------------------
  // Assertions
  // ----------------------------------------------------------

  expect: {
    timeout: assertionTimeout
  },

  // ----------------------------------------------------------
  // Reporting
  // ----------------------------------------------------------

  reporter: [
    ["list"],

    [
      "html",
      {
        outputFolder: "playwright-report",
        open: "never"
      }
    ],

    [
      "junit",
      {
        outputFile: "test-results/junit.xml"
      }
    ]
  ],

  // ----------------------------------------------------------
  // Test artifacts
  // ----------------------------------------------------------

  outputDir: "test-results/artifacts",

  // ----------------------------------------------------------
  // Browser configuration
  // ----------------------------------------------------------

  use: {
    baseURL,

    actionTimeout: 15_000,

    navigationTimeout: 30_000,

    trace: "retain-on-failure",

    screenshot: "only-on-failure",

    video: "retain-on-failure",

    ignoreHTTPSErrors: false,

    acceptDownloads: true,

    headless: true
  },

  // ----------------------------------------------------------
  // Browser projects
  // ----------------------------------------------------------

  projects: [
    {
      name: "chromium",

      use: {
        ...devices["Desktop Chrome"],
        browserName: "chromium"
      }
    }
  ],

  // ----------------------------------------------------------
  // Web server
  // ----------------------------------------------------------
  //
  // Intentionally not configured here.
  //
  // Enable webServer after confirming that the application
  // can start in CI with all required database and environment
  // variables available.
  //
  // ----------------------------------------------------------
});
