/**
 * =============================================================================
 * MEDORBITS -- VITEST CONFIGURATION
 * File: /vitest.config.js
 * Version: 2.2.0
 *
 * Runtime:
 *   Node.js >= 22
 *   npm >= 10.8
 *
 * Features:
 *   - Unit and integration testing
 *   - JavaScript, TypeScript and ESM test discovery
 *   - V8 code coverage
 *   - JUnit CI reporting
 *   - Test isolation and mock cleanup
 *   - Controlled CI execution
 *   - Explicit test discovery and exclusions
 *
 * Notes:
 *   - Coverage is enabled through the CLI or npm script.
 *   - TypeScript type checking is handled separately.
 *   - No browser environment is assumed.
 * =============================================================================
 */

import { defineConfig } from 'vitest/config';

// -----------------------------------------------------------------------------
// ENVIRONMENT
// -----------------------------------------------------------------------------

const normalizeBoolean = (value) =>
  ['true', '1', 'yes'].includes(String(value ?? '').trim().toLowerCase());

const isCI =
  normalizeBoolean(process.env.CI) ||
  normalizeBoolean(process.env.GITHUB_ACTIONS);

const isCoverageEnabled = normalizeBoolean(process.env.VITEST_COVERAGE);

// -----------------------------------------------------------------------------
// PATHS
// -----------------------------------------------------------------------------

const junitReport = './test-results/vitest-junit.xml';

const coverageDirectory = './coverage/vitest';

// -----------------------------------------------------------------------------
// CONFIGURATION
// -----------------------------------------------------------------------------

export default defineConfig({
  test: {
    // -------------------------------------------------------------------------
    // TEST DISCOVERY
    // -------------------------------------------------------------------------

    include: [
      'tests/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts}',
      'test/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts}',
      'src/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts}',
      'api/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts}',
      'server/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts}',
    ],

    exclude: [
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
      '**/fixtures/**',
    ],

    // -------------------------------------------------------------------------
    // TEST ENVIRONMENT
    // -------------------------------------------------------------------------

    environment: 'node',

    globals: false,

    // -------------------------------------------------------------------------
    // ISOLATION AND EXECUTION
    // -------------------------------------------------------------------------

    isolate: true,

    fileParallelism: !isCI,

    sequence: {
      shuffle: false,
      hooks: 'stack',
      setupFiles: 'list',
    },

    maxConcurrency: 5,

    // -------------------------------------------------------------------------
    // MOCK MANAGEMENT
    // -------------------------------------------------------------------------

    clearMocks: true,

    restoreMocks: true,

    mockReset: false,

    unstubGlobals: true,

    unstubEnvs: true,

    // -------------------------------------------------------------------------
    // TIMEOUTS
    // -------------------------------------------------------------------------

    testTimeout: 15000,

    hookTimeout: 15000,

    teardownTimeout: 10000,

    // -------------------------------------------------------------------------
    // RETRIES
    // -----------------------------------------------------------------------------
    // One CI retry helps diagnose intermittent infrastructure failures.
    // It should not replace fixing nondeterministic tests.

    retry: isCI ? 1 : 0,

    // -------------------------------------------------------------------------
    // REPORTERS
    // -------------------------------------------------------------------------

    reporters: isCI
      ? ['default', 'junit']
      : ['default'],

    outputFile: isCI
      ? {
          junit: junitReport,
        }
      : undefined,

    // -------------------------------------------------------------------------
    // CODE COVERAGE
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
        'lcov',
      ],

      include: [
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
        'server.js',
      ],

      exclude: [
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
        '**/fixtures/**',
      ],

      clean: true,

      skipFull: true,
    },

    // -------------------------------------------------------------------------
    // CI SAFETY
    // -------------------------------------------------------------------------

    passWithNoTests: false,

    allowOnly: !isCI,

    // -------------------------------------------------------------------------
    // LOGGING
    // -------------------------------------------------------------------------

    logHeapUsage: isCI,

    // -------------------------------------------------------------------------
    // SNAPSHOTS
    // -------------------------------------------------------------------------

    snapshotFormat: {
      escapeString: false,
      printBasicPrototype: false,
    },
  },
});
