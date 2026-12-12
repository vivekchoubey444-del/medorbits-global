/**
 * MedOrbits -- Playwright Configuration
 * File: /playwright.config.mjs
 *
 * Purpose:
 *   Configure end-to-end browser testing.
 *
 * Requirements:
 *   npm install --save-dev @playwright/test
 *   npx playwright install
 */

import { defineConfig, devices } from "@playwright/test";

const CI = process.env.CI === "true";

const baseURL =
  process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:3000";

export default defineConfig({
  // Test discovery
  testDir: "./tests",
  testMatch: [
    "**/*.spec.mjs",
    "**/*.test.mjs",
  ],
  testIgnore: [
    "**/node_modules/**",
    "**/dist/**",
    "**/build/**",
    "**/coverage/**",
  ],

  // Execution
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 2 : 0,
  workers: CI ? 2 : undefined,

  // Timeouts
  timeout: 30_000,

  expect: {
    timeout: 5_000,
  },

  // Reports
  reporter: CI
    ? [
        ["list"],
        ["html", {
          outputFolder: "playwright-report",
          open: "never",
        }],
        ["junit", {
          outputFile: "test-results/junit.xml",
        }],
      ]
    : [
        ["list"],
        ["html", {
          outputFolder: "playwright-report",
          open: "never",
        }],
      ],

  // Shared browser configuration
  use: {
    baseURL,

    trace: CI ? "retain-on-failure" : "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure",

    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },

  // Browser projects
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
      },
    },
    {
      name: "firefox",
      use: {
        ...devices["Desktop Firefox"],
      },
    },
    {
      name: "webkit",
      use: {
        ...devices["Desktop Safari"],
      },
    },
  ],

  // Application server
  webServer:
    process.env.PLAYWRIGHT_SKIP_WEBSERVER === "true"
      ? undefined
      : {
          command: "npm run start",
          url: baseURL,
          reuseExistingServer: !CI,
          timeout: 120_000,
          stdout: "ignore",
          stderr: "pipe",
        },

  // Test artifacts
  outputDir: "test-results/",
});
