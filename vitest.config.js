
/**
 * MedOrbits -- Vitest Configuration
 * File: /vitest.config.js
 * Version: 2.1.0
 *
 * Runtime:
 *   Node.js >= 22
 *   npm >= 10.8
 *
 * Features:
 *   - Unit and integration testing
 *   - JavaScript, TypeScript and ESM support
 *   - V8 code coverage
 *   - JUnit CI reporting
 *   - Test isolation and mock cleanup
 *   - CI-safe execution
 */

import { defineConfig } from 'vitest/config';

// -----------------------------------------------------------------------------
// ENVIRONMENT
// -----------------------------------------------------------------------------

const isCI = ['true', '1'].includes(
  String(process.env.CI || '').toLowerCase()
);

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
      'server/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts}'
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
      '**/test-results/**',
      '**/playwright-report/**',
      '**/cypress/**',
      '**/deployment/status/**'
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
      shuffle: false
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
    // -------------------------------------------------------------------------

    retry: isCI ? 1 : 0,

    // -------------------------------------------------------------------------
    // REPORTERS
    // -------------------------------------------------------------------------

    reporters: isCI
      ? ['default', 'junit']
      : ['default'],

    outputFile: isCI
      ? {
          junit: './test-results/vitest-junit.xml'
        }
      : undefined,

    // -------------------------------------------------------------------------
    // CODE COVERAGE
    // -------------------------------------------------------------------------

    coverage: {
      enabled: false,

      provider: 'v8',

      reportsDirectory: './coverage/vitest',

      reporter: [
        'text',
        'text-summary',
        'json',
        'json-summary',
        'html',
        'lcov'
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
        'server.js'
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
        '**/fixtures/**'
      ],

      clean: true,

      skipFull: true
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
    // TYPE CHECKING
    // -------------------------------------------------------------------------

    typecheck: {
      enabled: false
    }
  }
});
