/**
 * =============================================================================
 * MEDORBITS -- VITEST CONFIGURATION
 * File: /vitest.config.js
 * Version: 4.1.0
 *
 * Runtime:
 *   Node.js >= 22.13
 *   npm >= 10.8
 *
 * Capabilities:
 *   - Unit and integration testing
 *   - JavaScript, TypeScript and ESM test discovery
 *   - Node.js environment by default
 *   - V8 coverage with HTML, LCOV and JSON reports
 *   - JUnit reporting in CI
 *   - Configurable workers, concurrency and retry policies
 *   - Explicit test discovery and exclusion rules
 *   - Mock cleanup and environment restoration
 *   - Configurable execution timeouts
 *   - Deterministic test sequencing
 *   - CI protection against focused tests
 *
 * Notes:
 *   - Browser E2E tests are handled separately by Playwright.
 *   - TypeScript type checking is handled separately by tsc.
 *   - Coverage requires @vitest/coverage-v8.
 *   - No browser DOM environment is assumed.
 * =============================================================================
 */

import { defineConfig } from 'vitest/config';

// =============================================================================
// 01. ENVIRONMENT
// =============================================================================

const normalizeBoolean = (value) =>
  ['true', '1', 'yes', 'on'].includes(
    String(value ?? '').trim().toLowerCase()
  );

const isCI =
  normalizeBoolean(process.env.CI) ||
  normalizeBoolean(process.env.GITHUB_ACTIONS);

const isCoverageEnabled = normalizeBoolean(
  process.env.VITEST_COVERAGE
);

const isDebug = normalizeBoolean(
  process.env.VITEST_DEBUG
);

// =============================================================================
// 02. CONFIGURATION VALIDATION
// =============================================================================

function positiveInteger(value, fallback, name) {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  const parsed = Number(value);

  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new Error(
      `[Vitest] ${name} must be a positive integer. Received: ${value}`
    );
  }

  return parsed;
}

function nonNegativeInteger(value, fallback, name) {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  const parsed = Number(value);

  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    throw new Error(
      `[Vitest] ${name} must be a non-negative integer. Received: ${value}`
    );
  }

  return parsed;
}

// =============================================================================
// 03. REPORT LOCATIONS
// =============================================================================

const junitReport = 'test-results/vitest-junit.xml';
const coverageDirectory = 'coverage/vitest';

// =============================================================================
// 04. EXECUTION SETTINGS
// =============================================================================

const testTimeout = positiveInteger(
  process.env.VITEST_TEST_TIMEOUT,
  15000,
  'VITEST_TEST_TIMEOUT'
);

const hookTimeout = positiveInteger(
  process.env.VITEST_HOOK_TIMEOUT,
  15000,
  'VITEST_HOOK_TIMEOUT'
);

const teardownTimeout = positiveInteger(
  process.env.VITEST_TEARDOWN_TIMEOUT,
  10000,
  'VITEST_TEARDOWN_TIMEOUT'
);

// Retries are disabled by default.
// Explicitly enable retries with VITEST_RETRY.
const retryCount = nonNegativeInteger(
  process.env.VITEST_RETRY,
  0,
  'VITEST_RETRY'
);

const maxConcurrency = positiveInteger(
  process.env.VITEST_MAX_CONCURRENCY,
  5,
  'VITEST_MAX_CONCURRENCY'
);

const maxWorkers =
  process.env.VITEST_MAX_WORKERS !== undefined &&
  process.env.VITEST_MAX_WORKERS !== ''
    ? positiveInteger(
        process.env.VITEST_MAX_WORKERS,
        undefined,
        'VITEST_MAX_WORKERS'
      )
    : undefined;

// =============================================================================
// 05. TEST DISCOVERY
// =============================================================================

const testFilePatterns = [
  '**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'
];

const excludedTestPaths = [
  '**/node_modules/**',
  '**/dist/**',
  '**/build/**',
  '**/coverage/**',
  '**/.git/**',
  '**/.next/**',
  '**/.nuxt/**',
  '**/.output/**',
  '**/.cache/**',
  '**/test-results/**',
  '**/playwright-report/**',
  '**/playwright/**',
  '**/cypress/**',
  '**/deployment/status/**',
  '**/generated/**',
  '**/__fixtures__/**',
  '**/vendor/**',
  '**/public/**'
];

// =============================================================================
// 06. COVERAGE CONFIGURATION
// =============================================================================

const coverageInclude = [
  'src/**/*.{js,mjs,cjs,ts,mts,cts}',
  'api/**/*.{js,mjs,cjs,ts,mts,cts}',
  'server/**/*.{js,mjs,cjs,ts,mts,cts}',
  'routes/**/*.{js,mjs,cjs,ts,mts,cts}',
  'controllers/**/*.{js,mjs,cjs,ts,mts,cts}',
  'services/**/*.{js,mjs,cjs,ts,mts,cts}',
  'models/**/*.{js,mjs,cjs,ts,mts,cts}',
  'middleware/**/*.{js,mjs,cjs,ts,mts,cts}',
  'validators/**/*.{js,mjs,cjs,ts,mts,cts}',
  'utils/**/*.{js,mjs,cjs,ts,mts,cts}',
  'server.js'
];

const coverageExclude = [
  '**/*.test.*',
  '**/*.spec.*',
  '**/tests/**',
  '**/test/**',
  '**/node_modules/**',
  '**/dist/**',
  '**/build/**',
  '**/coverage/**',
  '**/*.config.*',
  '**/generated/**',
  '**/migrations/**',
  '**/__fixtures__/**',
  '**/vendor/**'
];

// =============================================================================
// 07. REPORTER CONFIGURATION
// =============================================================================

const reporters = isCI
  ? ['default', 'junit']
  : ['default'];

const outputFile = isCI
  ? {
      junit: junitReport
    }
  : undefined;

// =============================================================================
// 08. VITEST CONFIGURATION
// =============================================================================

export default defineConfig({
  // ---------------------------------------------------------------------------
  // MODULE RESOLUTION
  // ---------------------------------------------------------------------------

  resolve: {
    extensions: [
      '.mjs',
      '.js',
      '.cjs',
      '.mts',
      '.ts',
      '.cts',
      '.jsx',
      '.tsx',
      '.json'
    ]
  },

  // ---------------------------------------------------------------------------
  // TEST CONFIGURATION
  // ---------------------------------------------------------------------------

  test: {
    // -------------------------------------------------------------------------
    // DISCOVERY
    // -------------------------------------------------------------------------

    include: testFilePatterns,

    exclude: excludedTestPaths,

    // -------------------------------------------------------------------------
    // ENVIRONMENT
    // -------------------------------------------------------------------------

    environment: 'node',

    globals: false,

    // -------------------------------------------------------------------------
    // EXECUTION ISOLATION
    // -------------------------------------------------------------------------

    isolate: true,

    // CI runs test files sequentially for predictable resource usage.
    // Local runs can execute test files in parallel.

    fileParallelism: !isCI,

    maxConcurrency,

    ...(maxWorkers !== undefined
      ? {
          maxWorkers
        }
      : {}),

    // -------------------------------------------------------------------------
    // TEST SEQUENCING
    // -------------------------------------------------------------------------

    sequence: {
      shuffle: false,
      hooks: 'stack',
      setupFiles: 'list'
    },

    // -------------------------------------------------------------------------
    // TIMEOUTS
    // -------------------------------------------------------------------------

    testTimeout,

    hookTimeout,

    teardownTimeout,

    // -------------------------------------------------------------------------
    // RETRIES
    // -------------------------------------------------------------------------

    retry: retryCount,

    // -------------------------------------------------------------------------
    // MOCK MANAGEMENT
    // -------------------------------------------------------------------------

    clearMocks: true,

    restoreMocks: true,

    mockReset: false,

    unstubGlobals: true,

    unstubEnvs: true,

    // -------------------------------------------------------------------------
    // REPORTERS
    // -------------------------------------------------------------------------

    reporters,

    ...(outputFile
      ? {
          outputFile
        }
      : {}),

    // -------------------------------------------------------------------------
    // COVERAGE
    // -------------------------------------------------------------------------

    coverage: {
      enabled: isCoverageEnabled,

      provider: 'v8',

      reportsDirectory: coverageDirectory,

      reporter: [
        'text',
        'text-summary',
        'json',
        'json-summary',
        'html',
        'lcov'
      ],

      include: coverageInclude,

      exclude: coverageExclude,

      clean: true,

      skipFull: true
    },

    // -------------------------------------------------------------------------
    // CI SAFETY
    // -------------------------------------------------------------------------

    // Fail if no tests are discovered.
    passWithNoTests: false,

    // Prevent accidental .only() from passing in CI.
    allowOnly: !isCI,

    // -------------------------------------------------------------------------
    // LOGGING
    // -------------------------------------------------------------------------

    logHeapUsage: isCI || isDebug,

    // -------------------------------------------------------------------------
    // SNAPSHOTS
    // -------------------------------------------------------------------------

    snapshotFormat: {
      escapeString: false,
      printBasicPrototype: false
    }
  }
});
