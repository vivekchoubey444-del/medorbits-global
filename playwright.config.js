/**
 * =============================================================================
 * MEDORBITS -- PLAYWRIGHT CONFIGURATION
 * File: /playwright.config.mjs
 * Version: 1.3.0
 *
 * Runtime:
 *   Node.js >= 22.13
 *   npm >= 10.8
 *
 * Purpose:
 *   Browser-based end-to-end testing across Chromium, Firefox and WebKit.
 *
 * Requirements:
 *   @playwright/test
 *
 * Environment:
 *   CI=true
 *   PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000
 *   PLAYWRIGHT_SKIP_WEBSERVER=false
 *
 * Architecture:
 *   - ESM configuration.
 *   - Browser E2E tests only.
 *   - Node.js unit tests remain separate.
 *   - TypeScript checking remains separate.
 *   - Vitest and Node.js test runners remain independent.
 * =============================================================================
 */

import { defineConfig, devices } from '@playwright/test';

// =============================================================================
// 01. ENVIRONMENT
// =============================================================================

function normalizeBoolean(value) {
  return ['true', '1', 'yes', 'on'].includes(
    String(value ?? '').trim().toLowerCase()
  );
}

const CI =
  normalizeBoolean(process.env.CI) ||
  normalizeBoolean(process.env.GITHUB_ACTIONS);

const BASE_URL = (
  process.env.PLAYWRIGHT_BASE_URL ||
  'http://127.0.0.1:3000'
).trim();

const SKIP_WEBSERVER = normalizeBoolean(
  process.env.PLAYWRIGHT_SKIP_WEBSERVER
);

// =============================================================================
// 02. PATHS
// =============================================================================

const TEST_DIRECTORY = './tests';

const REPORT_DIRECTORY = 'playwright-report';

const RESULTS_DIRECTORY = 'test-results';

const OUTPUT_DIRECTORY = `${RESULTS_DIRECTORY}/playwright-artifacts`;

// =============================================================================
// 03. EXECUTION SETTINGS
// =============================================================================

const TEST_TIMEOUT = 30_000;

const EXPECT_TIMEOUT = 5_000;

const ACTION_TIMEOUT = 15_000;

const NAVIGATION_TIMEOUT = 30_000;

const SERVER_TIMEOUT = 120_000;

const RETRIES = CI ? 2 : 0;

const WORKERS = CI ? 2 : undefined;

// =============================================================================
// 04. TEST DISCOVERY
// =============================================================================

const TEST_MATCH = [
  '**/*.spec.js',
  '**/*.spec.mjs',
  '**/*.spec.ts',
  '**/*.test.js',
  '**/*.test.mjs',
  '**/*.test.ts'
];

const TEST_IGNORE = [
  '**/unit/**',
  '**/units/**',
  '**/__unit__/**',
  '**/node_modules/**',
  '**/dist/**',
  '**/build/**',
  '**/coverage/**',
  '**/fixtures/**',
  '**/__fixtures__/**',
  '**/helpers/**',
  '**/support/**',
  '**/test-results/**',
  '**/playwright-report/**',
  '**/playwright-artifacts/**'
];

// =============================================================================
// 05. REPORTERS
// =============================================================================

const REPORTERS = CI
  ? [
      ['list'],

      [
        'html',
        {
          outputFolder: REPORT_DIRECTORY,
          open: 'never'
        }
      ],

      [
        'junit',
        {
          outputFile: `${RESULTS_DIRECTORY}/junit.xml`,
          includeProjectInTestName: true
        }
      ]
    ]
  : [
      ['list'],

      [
        'html',
        {
          outputFolder: REPORT_DIRECTORY,
          open: 'never'
        }
      ]
    ];

// =============================================================================
// 06. SHARED BROWSER SETTINGS
// =============================================================================

const SHARED_USE = {
  baseURL: BASE_URL,

  headless: true,

  trace: 'retain-on-failure',

  screenshot: 'only-on-failure',

  video: 'retain-on-failure',

  actionTimeout: ACTION_TIMEOUT,

  navigationTimeout: NAVIGATION_TIMEOUT,

  ignoreHTTPSErrors: false,

  acceptDownloads: true,

  viewport: {
    width: 1440,
    height: 900
  },

  colorScheme: 'light',

  locale: 'en-IN',

  timezoneId: 'Asia/Kolkata'
};

// =============================================================================
// 07. WEB SERVER
// =============================================================================

const WEB_SERVER = {
  command: 'npm run start',

  url: BASE_URL,

  reuseExistingServer: !CI,

  timeout: SERVER_TIMEOUT,

  stdout: 'ignore',

  stderr: 'pipe',

  env: {
    ...process.env,
    NODE_ENV: 'test'
  }
};

// =============================================================================
// 08. CONFIGURATION
// =============================================================================

export default defineConfig({
  // ---------------------------------------------------------------------------
  // TEST DISCOVERY
  // ---------------------------------------------------------------------------

  testDir: TEST_DIRECTORY,

  testMatch: TEST_MATCH,

  testIgnore: TEST_IGNORE,

  // ---------------------------------------------------------------------------
  // EXECUTION
  // ---------------------------------------------------------------------------

  fullyParallel: true,

  forbidOnly: CI,

  retries: RETRIES,

  ...(WORKERS !== undefined
    ? {
        workers: WORKERS
      }
    : {}),

  timeout: TEST_TIMEOUT,

  globalTimeout: CI
    ? 15 * 60 * 1000
    : 0,

  // ---------------------------------------------------------------------------
  // EXPECTATIONS
  // ---------------------------------------------------------------------------

  expect: {
    timeout: EXPECT_TIMEOUT,

    toHaveScreenshot: {
      animations: 'disabled',
      caret: 'hide'
    },

    toMatchSnapshot: {
      threshold: 0.2
    }
  },

  // ---------------------------------------------------------------------------
  // REPORTING
  // ---------------------------------------------------------------------------

  reporter: REPORTERS,

  // ---------------------------------------------------------------------------
  // BROWSER SETTINGS
  // ---------------------------------------------------------------------------

  use: SHARED_USE,

  // ---------------------------------------------------------------------------
  // BROWSER PROJECTS
  // ---------------------------------------------------------------------------

  projects: [
    {
      name: 'chromium',

      use: {
        ...devices['Desktop Chrome'],
        browserName: 'chromium'
      }
    },

    {
      name: 'firefox',

      use: {
        ...devices['Desktop Firefox'],
        browserName: 'firefox'
      }
    },

    {
      name: 'webkit',

      use: {
        ...devices['Desktop Safari'],
        browserName: 'webkit'
      }
    }
  ],

  // ---------------------------------------------------------------------------
  // LOCAL DEVELOPMENT SERVER
  // ---------------------------------------------------------------------------

  ...(SKIP_WEBSERVER
    ? {}
    : {
        webServer: WEB_SERVER
      }),

  // ---------------------------------------------------------------------------
  // OUTPUT
  // ---------------------------------------------------------------------------

  outputDir: OUTPUT_DIRECTORY,

  preserveOutput: 'failures-only',

  // ---------------------------------------------------------------------------
  // SNAPSHOT POLICY
  // ---------------------------------------------------------------------------

  updateSnapshots: CI
    ? 'none'
    : 'missing'
});
