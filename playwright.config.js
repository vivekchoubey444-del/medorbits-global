/**
 * MedOrbits -- Playwright Configuration
 * File: /playwright.config.js
 *
 * Purpose:
 *   Configure browser-based end-to-end testing.
 *
 * Requirements:
 *   npm install --save-dev @playwright/test
 *   npx playwright install
 */

import { defineConfig, devices } from "@playwright/test";

const CI = process.env.CI === "true";

export default defineConfig({
  // Test discovery
  testDir: "./tests",
  testMatch: [
    "**/*.spec.js",
    "**/*.test.js",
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

  // Reporting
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

  // Test defaults
  timeout: 30_000,
  expect: {
    timeout: 5_000,
  },

  // Shared browser settings
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:3000",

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

  // Local development server
  webServer: process.env.PLAYWRIGHT_SKIP_WEBSERVER === "true"
    ? undefined
    : {
        command: "npm run start",
        url: process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:3000",
        reuseExistingServer: !CI,
        timeout: 120_000,
        stdout: "ignore",
        stderr: "pipe",
      },

  // Output directories
  outputDir: "test-results/",
});
