/**
 * =============================================================================
 * MEDORBITS -- PLAYWRIGHT END-TO-END TEST CONFIGURATION
 * File: playwright.config.mjs
 * Version: 2.0.0
 *
 * Runtime:
 *   Node.js >= 22
 *   npm >= 10.8
 *
 * Framework:
 *   Playwright Test
 *
 * Coverage:
 *   - Chromium, Firefox and WebKit
 *   - Desktop and mobile browser testing
 *   - Application smoke tests
 *   - Authentication and authorization
 *   - Admissions and course workflows
 *   - API integration
 *   - Responsive interface testing
 *   - Failure diagnostics and CI reporting
 *
 * Commands:
 *   npx playwright test
 *   npx playwright test --ui
 *   npx playwright test --headed
 *   npx playwright show-report
 * =============================================================================
 */

import { defineConfig, devices } from '@playwright/test';
import process from 'node:process';

/* =============================================================================
 * 01. ENVIRONMENT CONFIGURATION
 * =============================================================================
 */

const CI = Boolean(process.env.CI);

const BASE_URL = (
  process.env.PLAYWRIGHT_BASE_URL ||
  'http://127.0.0.1:3000'
).replace(/\/+$/, '');

const API_BASE_URL = (
  process.env.PLAYWRIGHT_API_URL ||
  `${BASE_URL}/api`
).replace(/\/+$/, '');

const PORT = Number(process.env.PORT || 3000);

const WEB_SERVER_COMMAND =
  process.env.PLAYWRIGHT_WEB_SERVER_COMMAND ||
  'npm run start';

const START_LOCAL_SERVER =
  process.env.PLAYWRIGHT_START_SERVER !== 'false';

const TEST_TIMEOUT = Number(
  process.env.PLAYWRIGHT_TEST_TIMEOUT || 45_000
);

const EXPECT_TIMEOUT = Number(
  process.env.PLAYWRIGHT_EXPECT_TIMEOUT || 10_000
);

const ACTION_TIMEOUT = Number(
  process.env.PLAYWRIGHT_ACTION_TIMEOUT || 15_000
);

const NAVIGATION_TIMEOUT = Number(
  process.env.PLAYWRIGHT_NAVIGATION_TIMEOUT || 30_000
);

const WORKERS = Number(
  process.env.PLAYWRIGHT_WORKERS || (CI ? 2 : 0)
);

const RETRIES = Number(
  process.env.PLAYWRIGHT_RETRIES || (CI ? 2 : 0)
);

const FULLY_PARALLEL =
  process.env.PLAYWRIGHT_FULLY_PARALLEL !== 'false';

/* =============================================================================
 * 02. CONFIGURATION VALIDATION
 * =============================================================================
 */

function validatePositiveInteger(name, value, allowZero = false) {
  if (
    !Number.isInteger(value) ||
    (allowZero ? value < 0 : value <= 0)
  ) {
    throw new Error(
      `Invalid ${name}: expected an integer ${
        allowZero ? 'greater than or equal to zero' : 'greater than zero'
      }.`
    );
  }
}

validatePositiveInteger('PORT', PORT);
validatePositiveInteger('PLAYWRIGHT_TEST_TIMEOUT', TEST_TIMEOUT);
validatePositiveInteger('PLAYWRIGHT_EXPECT_TIMEOUT', EXPECT_TIMEOUT);
validatePositiveInteger('PLAYWRIGHT_ACTION_TIMEOUT', ACTION_TIMEOUT);
validatePositiveInteger('PLAYWRIGHT_NAVIGATION_TIMEOUT', NAVIGATION_TIMEOUT);
validatePositiveInteger('PLAYWRIGHT_WORKERS', WORKERS, true);
validatePositiveInteger('PLAYWRIGHT_RETRIES', RETRIES, true);

if (!/^https?:\/\//i.test(BASE_URL)) {
  throw new Error('PLAYWRIGHT_BASE_URL must be an HTTP or HTTPS URL.');
}

if (!/^https?:\/\//i.test(API_BASE_URL)) {
  throw new Error('PLAYWRIGHT_API_URL must be an HTTP or HTTPS URL.');
}

/* =============================================================================
 * 03. TEST PROJECT MATRIX
 * =============================================================================
 */

const projects = [
  {
    name: 'chromium-desktop',
    use: {
      ...devices['Desktop Chrome']
    }
  },
  {
    name: 'firefox-desktop',
    use: {
      ...devices['Desktop Firefox']
    }
  },
  {
    name: 'webkit-desktop',
    use: {
      ...devices['Desktop Safari']
    }
  },
  {
    name: 'mobile-chrome',
    use: {
      ...devices['Pixel 7']
    }
  },
  {
    name: 'mobile-safari',
    use: {
      ...devices['iPhone 14']
    }
  }
];

/* =============================================================================
 * 04. PLAYWRIGHT CONFIGURATION
 * =============================================================================
 */

export default defineConfig({
  /* ---------------------------------------------------------------------------
   * Test discovery
   * ------------------------------------------------------------------------ */

  testDir: './tests/e2e',

  testMatch: [
    '**/*.spec.js',
    '**/*.spec.mjs',
    '**/*.test.js',
    '**/*.test.mjs'
  ],

  testIgnore: [
    '**/node_modules/**',
    '**/fixtures/**',
    '**/helpers/**',
    '**/support/**'
  ],

  /* ---------------------------------------------------------------------------
   * Parallel execution
   * ------------------------------------------------------------------------ */

  fullyParallel: FULLY_PARALLEL,

  forbidOnly: CI,

  retries: RETRIES,

  workers: WORKERS === 0 ? undefined : WORKERS,

  timeout: TEST_TIMEOUT,

  /* ---------------------------------------------------------------------------
   * Assertions
   * ------------------------------------------------------------------------ */

  expect: {
    timeout: EXPECT_TIMEOUT,

    toHaveScreenshot: {
      animations: 'disabled',
      caret: 'hide',
      scale: 'css'
    },

    toMatchSnapshot: {
      threshold: 0.2
    }
  },

  /* ---------------------------------------------------------------------------
   * Reporting
   * ------------------------------------------------------------------------ */

  reporter: [
    ['list'],

    [
      'html',
      {
        outputFolder: 'playwright-report',
        open: 'never'
      }
    ],

    [
      'junit',
      {
        outputFile: 'test-results/junit.xml'
      }
    ],

    ...(CI
      ? [
          ['github', {}]
        ]
      : [])
  ],

  /* ---------------------------------------------------------------------------
   * Shared browser configuration
   * ------------------------------------------------------------------------ */

  use: {
    baseURL: BASE_URL,

    actionTimeout: ACTION_TIMEOUT,

    navigationTimeout: NAVIGATION_TIMEOUT,

    locale: 'en-IN',

    timezoneId: 'Asia/Kolkata',

    colorScheme: 'light',

    ignoreHTTPSErrors: false,

    serviceWorkers: 'allow',

    headless: true,

    trace: 'retain-on-failure',

    screenshot: 'only-on-failure',

    video: 'retain-on-failure',

    extraHTTPHeaders: {
      'X-Test-Environment': 'playwright'
    }
  },

  /* ---------------------------------------------------------------------------
   * Browser projects
   * ------------------------------------------------------------------------ */

  projects,

  /* ---------------------------------------------------------------------------
   * Global lifecycle hooks
   * ------------------------------------------------------------------------ */

  globalSetup: process.env.PLAYWRIGHT_GLOBAL_SETUP || undefined,

  globalTeardown: process.env.PLAYWRIGHT_GLOBAL_TEARDOWN || undefined,

  /* ---------------------------------------------------------------------------
   * Test output
   * ------------------------------------------------------------------------ */

  outputDir: 'test-results/artifacts',

  preserveOutput: 'failures-only',

  /* ---------------------------------------------------------------------------
   * Local web server
   * ------------------------------------------------------------------------ */

  webServer: START_LOCAL_SERVER
    ? {
        command: WEB_SERVER_COMMAND,

        url: BASE_URL,

        timeout: 120_000,

        reuseExistingServer: !CI,

        stdout: CI ? 'pipe' : 'ignore',

        stderr: 'pipe',

        env: {
          ...process.env,

          NODE_ENV: 'test',

          PORT: String(PORT),

          PLAYWRIGHT: 'true',

          PLAYWRIGHT_API_URL: API_BASE_URL
        }
      }
    : undefined,

  /* ---------------------------------------------------------------------------
   * Project metadata
   * ------------------------------------------------------------------------ */

  metadata: {
    project: 'MedOrbits',

    framework: 'Playwright',

    configurationVersion: '2.0.0',

    runtime: 'Node.js >= 22',

    environment: CI ? 'ci' : 'local',

    baseURL: BASE_URL,

    apiBaseURL: API_BASE_URL
  },

  /* ---------------------------------------------------------------------------
   * Snapshot naming
   * ------------------------------------------------------------------------ */

  snapshotPathTemplate:
    '{testDir}/__screenshots__/{projectName}/{testFilePath}/{arg}{ext}'
});

/**
 * =============================================================================
 * END OF MEDORBITS PLAYWRIGHT CONFIGURATION
 * =============================================================================
 */
