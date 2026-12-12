/**
 * MedOrbits -- Playwright Configuration
 * File: /playwright.config.mjs
 * Version: 1.3.0
 */

import { defineConfig, devices } from "@playwright/test";

const BASE_URL = process.env.BASE_URL || "http://127.0.0.1:3000";

const CI = Boolean(process.env.CI);

export default defineConfig({
  testDir: "./tests",

  testMatch: [
    "**/*.spec.js",
    "**/*.spec.mjs",
    "**/*.test.js",
    "**/*.test.mjs",
  ],

  testIgnore: [
    "**/unit/**",
    "**/fixtures/**",
    "**/helpers/**",
    "**/support/**",
    "**/node_modules/**",
  ],

  fullyParallel: true,

  forbidOnly: CI,

  retries: CI ? 2 : 0,

  workers: CI ? 2 : undefined,

  reporter: CI
    ? [
        ["list"],
        ["html", { outputFolder: "playwright-report", open: "never" }],
        ["junit", { outputFile: "test-results/junit.xml" }],
      ]
    : [
        ["list"],
        ["html", { open: "never" }],
      ],

  timeout: 30_000,

  expect: {
    timeout: 10_000,
  },

  outputDir: "test-results",

  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
    ignoreHTTPSErrors: true,
  },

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

  webServer: {
    command: "npm run start",
    url: BASE_URL,
    reuseExistingServer: !CI,
    timeout: 120_000,
    stdout: "pipe",
    stderr: "pipe",
  },
});
