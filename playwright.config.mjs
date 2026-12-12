/**
 * MedOrbits -- Playwright Configuration
 * File: /playwright.config.mjs
 * Release: 1.3.0
 *
 * Purpose:
 *   Configure reliable browser-based E2E testing for Chromium,
 *   Firefox, and WebKit in local and CI environments.
 *
 * Requirements:
 *   npm install --save-dev @playwright/test
 *   npx playwright install --with-deps
 *
 * Environment:
 *   CI=true
 *   PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000
 *   PLAYWRIGHT_SKIP_WEBSERVER=false
 */

import { defineConfig, devices } from "@playwright/test";

// =============================================================================
// ENVIRONMENT
// =============================================================================

const CI = process.env.CI === "true";

const BASE_URL =
  process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:3000";

const SKIP_WEBSERVER =
  process.env.PLAYWRIGHT_SKIP_WEBSERVER === "true";

const RESULTS_DIR = "test-results";
const REPORT_DIR = "playwright-report";

// =============================================================================
// CONFIGURATION
// =============================================================================

export default defineConfig({
  // ---------------------------------------------------------------------------
  // TEST DISCOVERY
  // ---------------------------------------------------------------------------

  testDir: "./tests",

  testMatch: [
    "**/*.spec.js",
    "**/*.spec.mjs",
    "**/*.test.js",
    "**/*.test.mjs",
  ],

  // Unit tests and non-test support files are excluded from Playwright.
  testIgnore: [
    "**/unit/**",
    "**/units/**",
    "**/__unit__/**",
    "**/node_modules/**",
    "**/dist/**",
    "**/build/**",
    "**/coverage/**",
    "**/fixtures/**",
    "**/helpers/**",
    "**/support/**",
  ],

  // ---------------------------------------------------------------------------
  // EXECUTION
  // ---------------------------------------------------------------------------

  fullyParallel: true,

  forbidOnly: CI,

  retries: CI ? 2 : 0,

  workers: CI ? 2 : undefined,

  timeout: 30_000,

  globalTimeout: CI ? 15 * 60 * 1000 : 0,

  // ---------------------------------------------------------------------------
  // EXPECTATIONS
  // ---------------------------------------------------------------------------

  expect: {
    timeout: 5_000,

    toHaveScreenshot: {
      animations: "disabled",
      caret: "hide",
    },

    toMatchSnapshot: {
      threshold: 0.2,
    },
  },

  // ---------------------------------------------------------------------------
  // REPORTING
  // ---------------------------------------------------------------------------

  reporter: CI
    ? [
        ["list"],

        [
          "html",
          {
            outputFolder: REPORT_DIR,
            open: "never",
          },
        ],

        [
          "junit",
          {
            outputFile: `${RESULTS_DIR}/junit.xml`,
            includeProjectInTestName: true,
          },
        ],
      ]
    : [
        ["list"],

        [
          "html",
          {
            outputFolder: REPORT_DIR,
            open: "never",
          },
        ],
      ],

  // ---------------------------------------------------------------------------
  // SHARED BROWSER SETTINGS
  // ---------------------------------------------------------------------------

  use: {
    baseURL: BASE_URL,

    headless: true,

    trace: CI
      ? "retain-on-failure"
      : "on-first-retry",

    screenshot: "only-on-failure",

    video: "retain-on-failure",

    actionTimeout: 15_000,

    navigationTimeout: 30_000,

    ignoreHTTPSErrors: false,

    acceptDownloads: true,

    viewport: {
      width: 1440,
      height: 900,
    },
  },

  // ---------------------------------------------------------------------------
  // BROWSER PROJECTS
  // ---------------------------------------------------------------------------

  projects: [
    {
      name: "chromium",

      use: {
        ...devices["Desktop Chrome"],
        browserName: "chromium",
      },
    },

    {
      name: "firefox",

      use: {
        ...devices["Desktop Firefox"],
        browserName: "firefox",
      },
    },

    {
      name: "webkit",

      use: {
        ...devices["Desktop Safari"],
        browserName: "webkit",
      },
    },
  ],

  // ---------------------------------------------------------------------------
  // APPLICATION SERVER
  // ---------------------------------------------------------------------------

  webServer: SKIP_WEBSERVER
    ? undefined
    : {
        command: "npm run start",

        url: BASE_URL,

        reuseExistingServer: !CI,

        timeout: 120_000,

        stdout: "ignore",

        stderr: "pipe",

        env: {
          ...process.env,
          NODE_ENV: "test",
        },
      },

  // ---------------------------------------------------------------------------
  // ARTIFACTS
  // ---------------------------------------------------------------------------

  outputDir: `${RESULTS_DIR}/`,

  preserveOutput: CI
    ? "failures-only"
    : "always",

  // ---------------------------------------------------------------------------
  // SNAPSHOTS
  // ---------------------------------------------------------------------------

  updateSnapshots: "missing",
});
