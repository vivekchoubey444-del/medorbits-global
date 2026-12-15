/**
 * =============================================================================
 * MEDORBITS -- PLAYWRIGHT END-TO-END TEST CONFIGURATION
 * File: playwright.config.js
 * Version: 1.0.0
 *
 * Runtime:
 *   Node.js >= 22
 *   Playwright Test
 *
 * Coverage:
 *   - Chromium, Firefox, WebKit
 *   - Desktop and mobile viewports
 *   - Application smoke tests
 *   - API integration tests
 *   - Authentication and authorization workflows
 *   - Admission and course workflows
 *   - Responsive interface validation
 *   - CI execution and failure diagnostics
 *
 * Commands:
 *   npx playwright test
 *   npx playwright test --ui
 *   npx playwright test --headed
 *   npx playwright show-report
 * =============================================================================
 */

import { defineConfig, devices } from '@playwright/test';

const CI = Boolean(process.env.CI);

const BASE_URL = (
  process.env.PLAYWRIGHT_BASE_URL ||
  'http://127.0.0.1:3000'
).replace(/\/+$/, '');

const API_BASE_URL = (
  process.env.PLAYWRIGHT_API_URL ||
  `${BASE_URL}/api`
).replace(/\/+$/, '');

const PORT = Number(
  process.env.PORT || 3000
);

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

const WORKERS = Number(
  process.env.PLAYWRIGHT_WORKERS ||
  (CI ? 2 : undefined)
);

if (
  !Number.isInteger(PORT) ||
  PORT < 1 ||
  PORT > 65535
) {
  throw new Error('Invalid PORT configuration.');
}

if (
  !Number.isFinite(TEST_TIMEOUT) ||
  TEST_TIMEOUT <= 0
) {
  throw new Error('Invalid PLAYWRIGHT_TEST_TIMEOUT.');
}

if (
  !Number.isFinite(EXPECT_TIMEOUT) ||
  EXPECT_TIMEOUT <= 0
) {
  throw new Error('Invalid PLAYWRIGHT_EXPECT_TIMEOUT.');
}

if (
  WORKERS !== undefined &&
  (!Number.isInteger(WORKERS) || WORKERS < 1)
) {
  throw new Error('Invalid PLAYWRIGHT_WORKERS.');
}

const projects = [
  {
    name: 'chromium-desktop',
    use: {
      ...devices['Desktop Chrome'],
      channel: 'chromium'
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

export default defineConfig({
  testDir: './tests/e2e',

  testMatch: [
    '**/*.spec.js',
    '**/*.spec.mjs',
    '**/*.test.js'
  ],

  testIgnore: [
    '**/node_modules/**',
    '**/fixtures/**',
    '**/helpers/**',
    '**/support/**'
  ],

  /* -------------------------------------------------------------------------
   * Global execution settings
   * ---------------------------------------------------------------------- */

  fullyParallel: true,

  forbidOnly: CI,

  retries: CI ? 2 : 0,

  workers: WORKERS,

  timeout: TEST_TIMEOUT,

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

  /* -------------------------------------------------------------------------
   * Test reporters
   * ---------------------------------------------------------------------- */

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
          [
            'github',
            {}
          ]
        ]
      : [])
  ],

  /* -------------------------------------------------------------------------
   * Shared test configuration
   * ---------------------------------------------------------------------- */

  use: {
    baseURL: BASE_URL,

    actionTimeout: 15_000,

    navigationTimeout: 30_000,

    locale: 'en-IN',

    timezoneId: 'Asia/Kolkata',

    colorScheme: 'light',

    ignoreHTTPSErrors: false,

    serviceWorkers: 'allow',

    trace: 'retain-on-failure',

    screenshot: 'only-on-failure',

    video: 'retain-on-failure',

    headless: true,

    launchOptions: {
      slowMo: CI ? 0 : 0
    },

    extraHTTPHeaders: {
      'X-Test-Environment': 'playwright'
    }
  },

  /* -------------------------------------------------------------------------
   * Browser projects
   * ---------------------------------------------------------------------- */

  projects,

  /* -------------------------------------------------------------------------
   * Global setup and teardown
   * ---------------------------------------------------------------------- */

  globalSetup: process.env.PLAYWRIGHT_GLOBAL_SETUP
    ? process.env.PLAYWRIGHT_GLOBAL_SETUP
    : undefined,

  globalTeardown: process.env.PLAYWRIGHT_GLOBAL_TEARDOWN
    ? process.env.PLAYWRIGHT_GLOBAL_TEARDOWN
    : undefined,

  /* -------------------------------------------------------------------------
   * Output management
   * ---------------------------------------------------------------------- */

  outputDir: 'test-results/artifacts',

  preserveOutput: 'failures-only',

  /* -------------------------------------------------------------------------
   * Local development server
   * ---------------------------------------------------------------------- */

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

  /* -------------------------------------------------------------------------
   * Metadata
   * ---------------------------------------------------------------------- */

  metadata: {
    project: 'MedOrbits',
    testFramework: 'Playwright',
    configurationVersion: '1.0.0',
    environment: CI ? 'ci' : 'local',
    baseURL: BASE_URL
  },

  /* -------------------------------------------------------------------------
   * Snapshot configuration
   * ---------------------------------------------------------------------- */

  snapshotPathTemplate:
    '{testDir}/__screenshots__/{projectName}/{testFilePath}/{arg}{ext}'
});
