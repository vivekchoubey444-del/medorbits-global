import { defineConfig, devices } from "@playwright/test";

/**
 * =============================================================================
 * MEDORBITS -- ADVANCED PLAYWRIGHT CONFIGURATION
 * File: /playwright.config.ts
 * Version: 3.0.0
 *
 * Purpose:
 *   Enterprise-grade end-to-end testing for the MedOrbits platform.
 *
 * Browser coverage:
 *   - Chromium
 *   - Firefox
 *   - WebKit
 *
 * Environments:
 *   - Local development
 *   - GitHub Actions CI
 *   - Staging test environments
 *   - Dedicated test servers
 *
 * Reporting:
 *   - List
 *   - HTML
 *   - JUnit XML
 *   - Screenshots
 *   - Videos
 *   - Execution traces
 *
 * Security:
 *   - No hardcoded credentials
 *   - No production database credentials
 *   - HTTPS verification enabled
 *   - No embedded URL credentials
 *   - No automatic source modifications
 * =============================================================================
 */

const isCI = process.env.CI?.trim().toLowerCase() === "true";

/* =============================================================================
   ENVIRONMENT HELPERS
============================================================================= */

function positiveInteger(
  name: string,
  fallback: number,
): number {
  const value = process.env[name]?.trim();

  if (!value) return fallback;

  if (!/^[1-9]\d*$/.test(value)) {
    throw new Error(
      `${name} must be a positive integer. Received: ${value}`,
    );
  }

  const parsed = Number(value);

  if (!Number.isSafeInteger(parsed)) {
    throw new Error(`${name} exceeds the safe integer range.`);
  }

  return parsed;
}

function booleanValue(
  name: string,
  fallback: boolean,
): boolean {
  const value = process.env[name]?.trim().toLowerCase();

  if (!value) return fallback;

  if (["true", "1", "yes"].includes(value)) return true;
  if (["false", "0", "no"].includes(value)) return false;

  throw new Error(`${name} must be true or false.`);
}

/* =============================================================================
   APPLICATION URL
============================================================================= */

const rawBaseURL =
  process.env.PLAYWRIGHT_BASE_URL?.trim() ||
  "http://127.0.0.1:3000";

function validateURL(value: string): string {
  let url: URL;

  try {
    url = new URL(value);
  } catch {
    throw new Error(`Invalid PLAYWRIGHT_BASE_URL: ${value}`);
  }

  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("Only HTTP and HTTPS application URLs are supported.");
  }

  if (url.username || url.password) {
    throw new Error("Application URLs must not contain credentials.");
  }

  if (url.hash) {
    throw new Error("Application URLs must not contain URL fragments.");
  }

  return url.toString().replace(/\/$/, "");
}

const baseURL = validateURL(rawBaseURL);

/* =============================================================================
   EXECUTION SETTINGS
============================================================================= */

const testTimeout = positiveInteger(
  "PLAYWRIGHT_TEST_TIMEOUT",
  30_000,
);

const assertionTimeout = positiveInteger(
  "PLAYWRIGHT_ASSERTION_TIMEOUT",
  10_000,
);

const actionTimeout = positiveInteger(
  "PLAYWRIGHT_ACTION_TIMEOUT",
  15_000,
);

const navigationTimeout = positiveInteger(
  "PLAYWRIGHT_NAVIGATION_TIMEOUT",
  30_000,
);

const globalTimeout = positiveInteger(
  "PLAYWRIGHT_GLOBAL_TIMEOUT",
  isCI ? 15 * 60 * 1000 : 0,
);

const workers = positiveInteger(
  "PLAYWRIGHT_WORKERS",
  isCI ? 2 : 0,
);

const retries = positiveInteger(
  "PLAYWRIGHT_RETRIES",
  isCI ? 2 : 0,
);

const maxFailures = positiveInteger(
  "PLAYWRIGHT_MAX_FAILURES",
  isCI ? 10 : 0,
);

const fullyParallel = booleanValue(
  "PLAYWRIGHT_FULLY_PARALLEL",
  true,
);

/* =============================================================================
   TEST DISCOVERY
============================================================================= */

const testDir = "./tests/e2e";

/* =============================================================================
   REPORT CONFIGURATION
============================================================================= */

const htmlOutputFolder =
  process.env.PLAYWRIGHT_HTML_OUTPUT_DIR?.trim() ||
  "playwright-report";

const junitOutputFile =
  process.env.PLAYWRIGHT_JUNIT_OUTPUT_FILE?.trim() ||
  "test-results/junit.xml";

function validateRelativePath(
  name: string,
  value: string,
): string {
  if (
    !value ||
    value.startsWith("/") ||
    value.includes("\\") ||
    value.split("/").some(part => part === "..")
  ) {
    throw new Error(`${name} must be a safe relative path.`);
  }

  return value;
}

validateRelativePath(
  "PLAYWRIGHT_HTML_OUTPUT_DIR",
  htmlOutputFolder,
);

validateRelativePath(
  "PLAYWRIGHT_JUNIT_OUTPUT_FILE",
  junitOutputFile,
);

/* =============================================================================
   OPTIONAL WEB SERVER
============================================================================= */

const webServerCommand =
  process.env.PLAYWRIGHT_WEB_SERVER_COMMAND?.trim();

const webServerURL =
  process.env.PLAYWRIGHT_WEB_SERVER_URL?.trim() || baseURL;

const webServerTimeout = positiveInteger(
  "PLAYWRIGHT_WEB_SERVER_TIMEOUT",
  120_000,
);

const webServer = webServerCommand
  ? {
      command: webServerCommand,
      url: validateURL(webServerURL),
      timeout: webServerTimeout,
      reuseExistingServer: !isCI,
      stdout: "ignore" as const,
      stderr: "pipe" as const,
    }
  : undefined;

/* =============================================================================
   BROWSER PROJECTS
============================================================================= */

const projects = [
  {
    name: "chromium",
    use: {
      ...devices["Desktop Chrome"],
      browserName: "chromium" as const,
    },
  },
  {
    name: "firefox",
    use: {
      ...devices["Desktop Firefox"],
      browserName: "firefox" as const,
    },
  },
  {
    name: "webkit",
    use: {
      ...devices["Desktop Safari"],
      browserName: "webkit" as const,
    },
  },
];

/* =============================================================================
   FINAL CONFIGURATION
============================================================================= */

export default defineConfig({
  /* Test discovery */

  testDir,

  testMatch: [
    "**/*.spec.ts",
    "**/*.spec.js",
    "**/*.test.ts",
    "**/*.test.js",
  ],

  /* Execution */

  fullyParallel,

  forbidOnly: isCI,

  retries,

  workers,

  timeout: testTimeout,

  globalTimeout,

  maxFailures,

  /* Assertions */

  expect: {
    timeout: assertionTimeout,
  },

  /* Reporting */

  reporter: [
    ["list"],

    [
      "html",
      {
        outputFolder: htmlOutputFolder,
        open: "never",
      },
    ],

    [
      "junit",
      {
        outputFile: junitOutputFile,
        includeProjectInTestName: true,
      },
    ],
  ],

  /* Artifacts */

  outputDir: "test-results/artifacts",

  preserveOutput: "failures-only",

  /* Shared browser configuration */

  use: {
    baseURL,

    actionTimeout,

    navigationTimeout,

    trace: "retain-on-failure",

    screenshot: "only-on-failure",

    video: "retain-on-failure",

    ignoreHTTPSErrors: false,

    acceptDownloads: true,
  },

  /* Browser matrix */

  projects,

  /* Optional application server */

  ...(webServer ? { webServer } : {}),
});
