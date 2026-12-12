import { defineConfig, devices } from "@playwright/test";

const CI = process.env.CI === "true";
const BASE_URL = process.env.BASE_URL || "http://127.0.0.1:3000";

export default defineConfig({
  testDir: "./tests",

  testMatch: [
    "**/*.spec.js",
    "**/*.spec.mjs",
    "**/*.test.js",
    "**/*.test.mjs"
  ],

  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 2 : 0,
  workers: CI ? 2 : undefined,

  reporter: CI
    ? [
        ["list"],
        ["html", {
          outputFolder: "playwright-report",
          open: "never"
        }],
        ["junit", {
          outputFile: "test-results/junit.xml"
        }]
      ]
    : [["list"], ["html", { open: "never" }]],

  timeout: 30000,

  expect: {
    timeout: 10000
  },

  outputDir: "test-results",

  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    actionTimeout: 15000,
    navigationTimeout: 30000
  },

  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] }
    },
    {
      name: "firefox",
      use: { ...devices["Desktop Firefox"] }
    },
    {
      name: "webkit",
      use: { ...devices["Desktop Safari"] }
    }
  ],

  webServer: {
    command: "npm run start",
    url: BASE_URL,
    reuseExistingServer: !CI,
    timeout: 120000
  }
});
