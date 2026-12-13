/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * VITEST CONFIGURATION
 * =============================================================================
 *
 * File:        /vitest.config.js
 * Version:     6.0.0
 * Status:      Production
 * Module:      ECMAScript Modules
 *
 * RUNTIME REQUIREMENTS
 * -----------------------------------------------------------------------------
 * Node.js:     >= 22.13.0
 * npm:         >= 10.8.0
 *
 * TESTING ARCHITECTURE
 * -----------------------------------------------------------------------------
 * Framework:   Vitest
 * Environment: Node.js
 * Pool:        Forks
 * Coverage:    V8
 * CI Reports:  JUnit XML
 * Local Tests: Default Vitest reporter
 *
 * RESPONSIBILITIES
 * -----------------------------------------------------------------------------
 * 01. Centralized environment configuration
 * 02. Strict environment-variable validation
 * 03. Deterministic test discovery
 * 04. Unit and integration test execution
 * 05. ESM, CommonJS and TypeScript test discovery
 * 06. Worker and concurrency management
 * 07. Configurable execution timeouts
 * 08. Controlled retry policies
 * 09. Mock and environment cleanup
 * 10. V8 coverage collection and reporting
 * 11. CI-compatible JUnit reporting
 * 12. Protection against focused tests in CI
 * 13. Heap diagnostics and snapshot configuration
 *
 * ARCHITECTURAL BOUNDARIES
 * -----------------------------------------------------------------------------
 * - Browser E2E testing belongs to Playwright.
 * - TypeScript type checking belongs to tsc.
 * - DOM testing requires an explicitly configured DOM environment.
 * - Database lifecycle management belongs to test setup utilities.
 * - This file does not load secrets or connect to external services.
 *
 * REQUIRED COVERAGE PACKAGE
 * -----------------------------------------------------------------------------
 * @vitest/coverage-v8
 *
 * IMPORTANT
 * -----------------------------------------------------------------------------
 * Keep Vitest and @vitest/coverage-v8 on matching versions.
 *
 * =============================================================================
 */

import { defineConfig } from 'vitest/config';

// =============================================================================
// 01. CONSTANTS
// =============================================================================

const CONFIG_VERSION = '6.0.0';

const DEFAULTS = Object.freeze({
  testTimeout: 15_000,
  hookTimeout: 15_000,
  teardownTimeout: 10_000,
  retry: 0,
  maxConcurrency: 5,
  pool: 'forks',
  fileParallelism: undefined
});

const PATHS = Object.freeze({
  junitReport: 'test-results/vitest-junit.xml',
  coverageDirectory: 'coverage/vitest'
});

// =============================================================================
// 02. ENVIRONMENT UTILITIES
// =============================================================================

/**
 * Normalize and validate boolean environment variables.
 *
 * Accepted true values:
 * true, 1, yes, on
 *
 * Accepted false values:
 * false, 0, no, off
 *
 * An undefined or empty value uses the supplied fallback.
 */
function readBoolean(name, fallback = false) {
  const raw = process.env[name];

  if (raw === undefined || raw.trim() === '') {
    return fallback;
  }

  const normalized = raw.trim().toLowerCase();

  if (['true', '1', 'yes', 'on'].includes(normalized)) {
    return true;
  }

  if (['false', '0', 'no', 'off'].includes(normalized)) {
    return false;
  }

  throw new Error(
    `[Vitest ${CONFIG_VERSION}] Invalid boolean value for ${name}: ${raw}`
  );
}

/**
 * Read a positive integer environment variable.
 */
function readPositiveInteger(name, fallback) {
  const raw = process.env[name];

  if (raw === undefined || raw.trim() === '') {
    return fallback;
  }

  const value = Number(raw);

  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new Error(
      `[Vitest ${CONFIG_VERSION}] ${name} must be a positive safe integer. ` +
      `Received: ${raw}`
    );
  }

  return value;
}

/**
 * Read a non-negative integer environment variable.
 */
function readNonNegativeInteger(name, fallback) {
  const raw = process.env[name];

  if (raw === undefined || raw.trim() === '') {
    return fallback;
  }

  const value = Number(raw);

  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(
      `[Vitest ${CONFIG_VERSION}] ${name} must be a non-negative safe integer. ` +
      `Received: ${raw}`
    );
  }

  return value;
}

/**
 * Read a supported enumeration value.
 */
function readEnum(name, allowedValues, fallback) {
  const raw = process.env[name];

  if (raw === undefined || raw.trim() === '') {
    return fallback;
  }

  const value = raw.trim();

  if (!allowedValues.includes(value)) {
    throw new Error(
      `[Vitest ${CONFIG_VERSION}] Invalid ${name}: ${value}. ` +
      `Allowed values: ${allowedValues.join(', ')}`
    );
  }

  return value;
}

// =============================================================================
// 03. RUNTIME DETECTION
// =============================================================================

const isCI =
  readBoolean('CI', false) ||
  readBoolean('GITHUB_ACTIONS', false);

const isCoverageEnabled = readBoolean(
  'VITEST_COVERAGE',
  false
);

const isDebug = readBoolean(
  'VITEST_DEBUG',
  false
);

// =============================================================================
// 04. EXECUTION CONFIGURATION
// =============================================================================

const testTimeout = readPositiveInteger(
  'VITEST_TEST_TIMEOUT',
  DEFAULTS.testTimeout
);

const hookTimeout = readPositiveInteger(
  'VITEST_HOOK_TIMEOUT',
  DEFAULTS.hookTimeout
);

const teardownTimeout = readPositiveInteger(
  'VITEST_TEARDOWN_TIMEOUT',
  DEFAULTS.teardownTimeout
);

const retryCount = readNonNegativeInteger(
  'VITEST_RETRY',
  DEFAULTS.retry
);

const maxConcurrency = readPositiveInteger(
  'VITEST_MAX_CONCURRENCY',
  DEFAULTS.maxConcurrency
);

const maxWorkers = readPositiveInteger(
  'VITEST_MAX_WORKERS',
  undefined
);

const pool = readEnum(
  'VITEST_POOL',
  ['forks', 'threads', 'vmThreads'],
  DEFAULTS.pool
);

/**
 * CI execution is sequential by default.
 * Local execution can use file-level parallelism.
 *
 * Explicit environment configuration can override the default.
 */
const fileParallelism = readBoolean(
  'VITEST_FILE_PARALLELISM',
  isCI ? false : true
);

/**
 * Isolation remains enabled by default.
 */
const isolate = readBoolean(
  'VITEST_ISOLATE',
  true
);

// =============================================================================
// 05. TEST DISCOVERY
// =============================================================================

/**
 * Test files supported by the project.
 *
 * Supported:
 * - JavaScript
 * - ECMAScript modules
 * - CommonJS
 * - TypeScript
 * - TypeScript ESM
 * - JSX
 * - TSX
 */
const testInclude = [
  '**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'
];

/**
 * Directories excluded from Vitest discovery.
 *
 * Browser automation, generated artifacts, dependencies,
 * fixtures and deployment output are not unit-test targets.
 */
const testExclude = [
  '**/node_modules/**',

  '**/dist/**',
  '**/build/**',
  '**/out/**',

  '**/coverage/**',
  '**/test-results/**',

  '**/.git/**',
  '**/.next/**',
  '**/.nuxt/**',
  '**/.output/**',
  '**/.cache/**',

  '**/playwright/**',
  '**/playwright-report/**',
  '**/playwright-results/**',
  '**/cypress/**',

  '**/deployment/status/**',
  '**/generated/**',
  '**/vendor/**',

  '**/__fixtures__/**',
  '**/__snapshots__/**',

  '**/public/**'
];

// =============================================================================
// 06. COVERAGE SCOPE
// =============================================================================

/**
 * Application source files included in coverage collection.
 *
 * Extend this list when new production source directories
 * become part of the application architecture.
 */
const coverageInclude = [
  'src/**/*.{js,mjs,cjs,ts,mts,cts,jsx,tsx}',
  'api/**/*.{js,mjs,cjs,ts,mts,cts,jsx,tsx}',
  'server/**/*.{js,mjs,cjs,ts,mts,cts,jsx,tsx}',

  'routes/**/*.{js,mjs,cjs,ts,mts,cts}',
  'controllers/**/*.{js,mjs,cjs,ts,mts,cts}',
  'services/**/*.{js,mjs,cjs,ts,mts,cts}',
  'models/**/*.{js,mjs,cjs,ts,mts,cts}',
  'middleware/**/*.{js,mjs,cjs,ts,mts,cts}',
  'validators/**/*.{js,mjs,cjs,ts,mts,cts}',
  'utils/**/*.{js,mjs,cjs,ts,mts,cts}',

  'server.js'
];

/**
 * Files excluded from coverage calculations.
 */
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
  '**/*.d.ts',

  '**/generated/**',
  '**/migrations/**',
  '**/__fixtures__/**',
  '**/__snapshots__/**',
  '**/vendor/**'
];

// =============================================================================
// 07. REPORTING
// =============================================================================

/**
 * Local execution:
 * - Default reporter
 *
 * CI execution:
 * - Default reporter
 * - JUnit XML reporter
 *
 * The JUnit report can be consumed by GitHub Actions
 * test-reporting integrations and compatible CI systems.
 */
const reporters = isCI
  ? ['default', 'junit']
  : ['default'];

const outputFile = isCI
  ? {
      junit: PATHS.junitReport
    }
  : undefined;

// =============================================================================
// 08. COVERAGE REPORTING
// =============================================================================

const coverageConfiguration = {
  enabled: isCoverageEnabled,

  provider: 'v8',

  reportsDirectory: PATHS.coverageDirectory,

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

  skipFull: true,

  reportOnFailure: true
};

// =============================================================================
// 09. TEST SEQUENCING
// =============================================================================

const sequenceConfiguration = {
  /**
   * Keep test execution order deterministic.
   */
  shuffle: false,

  /**
   * Execute hooks in stack order.
   */
  hooks: 'stack',

  /**
   * Execute setup files in list order.
   */
  setupFiles: 'list'
};

// =============================================================================
// 10. SNAPSHOT CONFIGURATION
// =============================================================================

const snapshotConfiguration = {
  escapeString: false,
  printBasicPrototype: false
};

// =============================================================================
// 11. MOCK AND ENVIRONMENT MANAGEMENT
// =============================================================================

const mockConfiguration = {
  /**
   * Clear mock call history between tests.
   */
  clearMocks: true,

  /**
   * Restore original implementations between tests.
   */
  restoreMocks: true,

  /**
   * Do not automatically reset mock implementations.
   */
  mockReset: false,

  /**
   * Restore stubbed global variables.
   */
  unstubGlobals: true,

  /**
   * Restore stubbed environment variables.
   */
  unstubEnvs: true
};

// =============================================================================
// 12. CI SAFETY POLICY
// =============================================================================

const ciSafetyConfiguration = {
  /**
   * An empty test discovery result is a failure.
   */
  passWithNoTests: false,

  /**
   * Prevent accidental focused tests from passing in CI.
   */
  allowOnly: !isCI
};

// =============================================================================
// 13. DIAGNOSTICS
// =============================================================================

const diagnosticsConfiguration = {
  /**
   * Display heap usage in CI or debug mode.
   */
  logHeapUsage: isCI || isDebug
};

// =============================================================================
// 14. FINAL VITEST CONFIGURATION
// =============================================================================

export default defineConfig({
  test: {
    // -------------------------------------------------------------------------
    // TEST DISCOVERY
    // -------------------------------------------------------------------------

    include: testInclude,

    exclude: testExclude,

    // -------------------------------------------------------------------------
    // TEST ENVIRONMENT
    // -------------------------------------------------------------------------

    environment: 'node',

    globals: false,

    // -------------------------------------------------------------------------
    // EXECUTION ISOLATION
    // -------------------------------------------------------------------------

    isolate,

    pool,

    fileParallelism,

    maxConcurrency,

    ...(maxWorkers !== undefined
      ? {
          maxWorkers
        }
      : {}),

    // -------------------------------------------------------------------------
    // TEST SEQUENCING
    // -------------------------------------------------------------------------

    sequence: sequenceConfiguration,

    // -------------------------------------------------------------------------
    // TIMEOUT POLICIES
    // -------------------------------------------------------------------------

    testTimeout,

    hookTimeout,

    teardownTimeout,

    // -------------------------------------------------------------------------
    // RETRY POLICY
    // -------------------------------------------------------------------------

    retry: retryCount,

    // -------------------------------------------------------------------------
    // MOCK MANAGEMENT
    // -------------------------------------------------------------------------

    ...mockConfiguration,

    // -------------------------------------------------------------------------
    // REPORTING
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

    coverage: coverageConfiguration,

    // -------------------------------------------------------------------------
    // CI SAFETY
    // -------------------------------------------------------------------------

    ...ciSafetyConfiguration,

    // -------------------------------------------------------------------------
    // DIAGNOSTICS
    // -------------------------------------------------------------------------

    ...diagnosticsConfiguration,

    // -------------------------------------------------------------------------
    // SNAPSHOTS
    // -------------------------------------------------------------------------

    snapshotFormat: snapshotConfiguration
  }
});

// =============================================================================
// 15. CONFIGURATION SUMMARY
// =============================================================================

/**
 * Effective configuration is intentionally not printed automatically.
 *
 * Use:
 *
 *   VITEST_DEBUG=true npm run test
 *
 * for additional diagnostic output.
 *
 * Keep secrets and environment values out of test logs.
 */

// =============================================================================
// END OF CONFIGURATION
// =============================================================================
