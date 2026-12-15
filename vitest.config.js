
/**
 * =============================================================================
 * MEDORBITS -- VITEST CONFIGURATION
 * File: vitest.config.js
 * Version: 3.0.8
 *
 * Purpose:
 *   Configure Vitest for isolated JavaScript unit and integration tests.
 *
 * Runtime:
 *   Node.js >=22.13.0
 *   npm >=10.8.0
 *
 * Test strategy:
 *   - Vitest is an optional test runner.
 *   - Node.js native tests remain under node:test.
 *   - Vitest tests use explicit .vitest.test / .vitest.spec filenames.
 *   - Python tests are managed separately through pytest.
 *
 * Configuration authority:
 *   package.json
 *   vitest.config.js
 * =============================================================================
 */

import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const ROOT_DIR = fileURLToPath(new URL(".", import.meta.url));

const CI = process.env.CI === "true";

const COVERAGE_ENABLED =
  process.env.VITEST_COVERAGE === "true";

const TEST_TIMEOUT = Number(
  process.env.VITEST_TEST_TIMEOUT || 15_000
);

const HOOK_TIMEOUT = Number(
  process.env.VITEST_HOOK_TIMEOUT || 15_000
);

const MAX_WORKERS = process.env.VITEST_MAX_WORKERS
  ? Number(process.env.VITEST_MAX_WORKERS)
  : undefined;

if (!Number.isFinite(TEST_TIMEOUT) || TEST_TIMEOUT <= 0) {
  throw new Error(
    "VITEST_TEST_TIMEOUT must be a positive number."
  );
}

if (!Number.isFinite(HOOK_TIMEOUT) || HOOK_TIMEOUT <= 0) {
  throw new Error(
    "VITEST_HOOK_TIMEOUT must be a positive number."
  );
}

if (
  MAX_WORKERS !== undefined &&
  (!Number.isInteger(MAX_WORKERS) || MAX_WORKERS < 1)
) {
  throw new Error(
    "VITEST_MAX_WORKERS must be a positive integer."
  );
}

export default defineConfig({
  root: ROOT_DIR,

  /**
   * Module resolution.
   */
  resolve: {
    extensions: [
      ".mjs",
      ".js",
      ".json"
    ]
  },

  /**
   * Test execution configuration.
   */
  test: {
    name: "medorbits-unit",

    root: ROOT_DIR,

    environment: "node",

    globals: false,

    include: [
      "tests/**/*.vitest.test.js",
      "tests/**/*.vitest.test.mjs",
      "tests/**/*.vitest.spec.js",
      "tests/**/*.vitest.spec.mjs"
    ],

    exclude: [
      "**/node_modules/**",
      "**/dist/**",
      "**/build/**",
      "**/coverage/**",
      "**/.git/**",
      "**/python/**",
      "**/tests/e2e/**",
      "**/tests/browser/**",
      "**/tests/fixtures/**"
    ],

    /**
     * Timeouts.
     */
    testTimeout: TEST_TIMEOUT,
    hookTimeout: HOOK_TIMEOUT,

    /**
     * Execution controls.
     */
    maxWorkers: MAX_WORKERS,

    fileParallelism: !CI,

    isolate: true,

    /**
     * Mock lifecycle.
     */
    clearMocks: true,
    mockReset: false,
    restoreMocks: true,

    /**
     * Environment cleanup.
     */
    unstubEnvs: true,
    unstubGlobals: true,

    /**
     * Reporting.
     */
    reporters: CI
      ? ["default", "junit"]
      : ["default"],

    outputFile: CI
      ? {
          junit: "reports/vitest-junit.xml"
        }
      : undefined,

    /**
     * Coverage.
     *
     * Enable with:
     * VITEST_COVERAGE=true
     */
    coverage: {
      enabled: COVERAGE_ENABLED,

      provider: "v8",

      reportsDirectory: resolve(
        ROOT_DIR,
        "coverage/vitest"
      ),

      reporter: [
        "text",
        "json-summary",
        "html",
        "lcov"
      ],

      include: [
        "src/**/*.js",
        "app/**/*.js",
        "api/**/*.js",
        "config/**/*.js",
        "services/**/*.js",
        "controllers/**/*.js",
        "models/**/*.js",
        "middleware/**/*.js",
        "utils/**/*.js"
      ],

      exclude: [
        "**/*.config.js",
        "**/*.config.mjs",
        "**/*.d.ts",
        "**/index.js",
        "**/node_modules/**",
        "**/dist/**",
        "**/build/**",
        "**/coverage/**",
        "**/tests/**",
        "**/fixtures/**",
        "**/mocks/**"
      ],

      reportOnFailure: true
    },

    /**
     * Prevent accidental reliance on browser APIs in Node tests.
     */
    environmentOptions: {},

    /**
     * Diagnostic behavior.
     */
    dangerouslyIgnoreUnhandledErrors: false,

    logHeapUsage: CI
  }
});
