/**
 * MedOrbits -- Playwright Configuration
 * File: /playwright.config.js
 * Release: 1.2.0
 *
 * Purpose:
 *   Configure browser-based end-to-end testing across Chromium,
 *   Firefox, and WebKit.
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

const CI = process.env.CI === "true";

const BASE_URL =
  process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:3000";

const SKIP_WEBSERVER =
  process.env.PLAYWRIGHT_SKIP_WEBSERVER === "true";

const REPORT_DIR = "playwright-report";
const RESULTS_DIR = "test-results";

export default defineConfig({
  // ---------------------------------------------------------------------------
  // TEST DISCOVERY
  // ---------------------------------------------------------------------------

  testDir: "./tests",

  // Playwright handles browser E2E specifications.
  // Ordinary unit tests belong to the Node.js test runner or Jest/Vitest.
  testMatch: [
    "**/*.spec.js",
    "**/*.spec.mjs",
    "**/*.spec.ts",
    "**/*.test.js",
    "**/*.test.mjs",
    "**/*.test.ts",
  ],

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

      testMatch: [
        "**/*.spec.js",
        "**/*.spec.mjs",
        "**/*.spec.ts",
        "**/*.test.js",
        "**/*.test.mjs",
        "**/*.test.ts",
      ],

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
  // LOCAL DEVELOPMENT SERVER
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
  // OUTPUT
  // ---------------------------------------------------------------------------

  outputDir: `${RESULTS_DIR}/`,

  preserveOutput: CI ? "failures-only" : "always",

  // ---------------------------------------------------------------------------
  // CI SETTINGS
  // ---------------------------------------------------------------------------

  forbidOnly: CI,

  updateSnapshots: "missing",
});
