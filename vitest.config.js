/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * File: /vitest.config.js
 * Version: 3.2.2
 * Configuration Revision: 2.0.0
 *
 * PURPOSE
 *   Configure isolated JavaScript unit and integration tests.
 *
 * RUNTIME
 *   Node.js >=22
 *   npm >=10.9.0
 *
 * TEST STRATEGY
 *   - Vitest handles explicitly named Vitest test files.
 *   - Node.js native tests remain under node:test.
 *   - Python tests remain managed separately through pytest.
 *   - Browser and end-to-end tests remain separate.
 *
 * CONFIGURATION AUTHORITY
 *   package.json
 *   vitest.config.js
 *
 * COVERAGE PROVIDER
 *   @vitest/coverage-v8
 * ============================================================================
 */

import process from "node:process";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

import { defineConfig } from "vitest/config";

/**
 * ============================================================================
 * 01. PROJECT ROOT
 * ============================================================================
 */

const ROOT_DIR = fileURLToPath(
  new URL(".", import.meta.url)
);

/**
 * ============================================================================
 * 02. ENVIRONMENT DETECTION
 * ============================================================================
 */

const CI = process.env.CI === "true";

const COVERAGE_ENABLED =
  process.env.VITEST_COVERAGE === "true";

/**
 * ============================================================================
 * 03. ENVIRONMENT CONFIGURATION
 * ============================================================================
 */

function readPositiveNumber(name, fallback) {
  const rawValue = process.env[name];

  if (rawValue === undefined || rawValue.trim() === "") {
    return fallback;
  }

  const value = Number(rawValue);

  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(
      `${name} must be a positive finite number.`
    );
  }

  return value;
}

function readPositiveInteger(name) {
  const rawValue = process.env[name];

  if (rawValue === undefined || rawValue.trim() === "") {
    return undefined;
  }

  const value = Number(rawValue);

  if (!Number.isSafeInteger(value) || value < 1) {
    throw new Error(
      `${name} must be a positive integer.`
    );
  }

  return value;
}

const TEST_TIMEOUT = readPositiveNumber(
  "VITEST_TEST_TIMEOUT",
  15_000
);

const HOOK_TIMEOUT = readPositiveNumber(
  "VITEST_HOOK_TIMEOUT",
  15_000
);

const MAX_WORKERS = readPositiveInteger(
  "VITEST_MAX_WORKERS"
);

/**
 * ============================================================================
 * 04. DIRECTORY CONFIGURATION
 * ============================================================================
 */

const COVERAGE_DIRECTORY = resolve(
  ROOT_DIR,
  "coverage",
  "vitest"
);

const JUNIT_REPORT_PATH = resolve(
  ROOT_DIR,
  "reports",
  "vitest-junit.xml"
);

/**
 * ============================================================================
 * 05. TEST FILE DISCOVERY
 * ============================================================================
 *
 * Vitest intentionally discovers only explicitly named test files.
 *
 * Native Node.js tests are not automatically collected.
 */

const TEST_INCLUDE = [
  "tests/**/*.vitest.test.js",
  "tests/**/*.vitest.test.mjs",
  "tests/**/*.vitest.test.cjs",
  "tests/**/*.vitest.spec.js",
  "tests/**/*.vitest.spec.mjs",
  "tests/**/*.vitest.spec.cjs"
];

/**
 * ============================================================================
 * 06. TEST EXCLUSIONS
 * ============================================================================
 */

const TEST_EXCLUDE = [
  "**/node_modules/**",
  "**/.git/**",
  "**/.next/**",
  "**/.vercel/**",
  "**/.wrangler/**",
  "**/dist/**",
  "**/build/**",
  "**/coverage/**",
  "**/reports/**",
  "**/logs/**",
  "**/backups/**",
  "**/tests/e2e/**",
  "**/tests/browser/**",
  "**/tests/fixtures/**",
  "**/tests/mocks/**",
  "**/tests/python/**",
  "**/test-results/**",
  "**/playwright-report/**"
];

/**
 * ============================================================================
 * 07. COVERAGE INCLUDE RULES
 * ============================================================================
 *
 * Add or remove source directories according to the actual repository.
 *
 * Vitest reports only imported files by default unless include patterns
 * explicitly select the source files.
 */

const COVERAGE_INCLUDE = [
  "src/**/*.{js,mjs,cjs}",
  "app/**/*.{js,mjs,cjs}",
  "api/**/*.{js,mjs,cjs}",
  "config/**/*.{js,mjs,cjs}",
  "services/**/*.{js,mjs,cjs}",
  "controllers/**/*.{js,mjs,cjs}",
  "models/**/*.{js,mjs,cjs}",
  "middleware/**/*.{js,mjs,cjs}",
  "utils/**/*.{js,mjs,cjs}",
  "cloudflare/**/*.{js,mjs,cjs}"
];

/**
 * ============================================================================
 * 08. COVERAGE EXCLUSIONS
 * ============================================================================
 */

const COVERAGE_EXCLUDE = [
  "**/*.config.js",
  "**/*.config.mjs",
  "**/*.config.cjs",
  "**/*.d.ts",
  "**/*.min.js",
  "**/node_modules/**",
  "**/.git/**",
  "**/.next/**",
  "**/.wrangler/**",
  "**/dist/**",
  "**/build/**",
  "**/coverage/**",
  "**/reports/**",
  "**/logs/**",
  "**/tests/**",
  "**/test/**",
  "**/fixtures/**",
  "**/mocks/**",
  "**/generated/**",
  "**/vendor/**"
];

/**
 * ============================================================================
 * 09. REPORTER CONFIGURATION
 * ============================================================================
 */

const REPORTERS = CI
  ? ["default", "junit"]
  : ["default"];

/**
 * ============================================================================
 * 10. VITEST CONFIGURATION
 * ============================================================================
 */

export default defineConfig({
  root: ROOT_DIR,

  /**
   * Module resolution.
   */
  resolve: {
    extensions: [
      ".mjs",
      ".js",
      ".cjs",
      ".json"
    ]
  },

  /**
   * Test configuration.
   */
  test: {
    name: "medorbits-unit",

    root: ROOT_DIR,

    environment: "node",

    globals: false,

    include: TEST_INCLUDE,

    exclude: TEST_EXCLUDE,

    /**
     * Test timeouts.
     */
    testTimeout: TEST_TIMEOUT,

    hookTimeout: HOOK_TIMEOUT,

    /**
     * Worker configuration.
     */
    maxWorkers: MAX_WORKERS,

    fileParallelism: !CI,

    isolate: true,

    /**
     * Execution behavior.
     */
    sequence: {
      concurrent: false
    },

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
     * Reporter configuration.
     */
    reporters: REPORTERS,

    outputFile: CI
      ? {
          junit: JUNIT_REPORT_PATH
        }
      : undefined,

    /**
     * Coverage configuration.
     */
    coverage: {
      enabled: COVERAGE_ENABLED,

      provider: "v8",

      reportsDirectory: COVERAGE_DIRECTORY,

      reporter: [
        "text",
        "text-summary",
        "json-summary",
        "html",
        "lcov"
      ],

      include: COVERAGE_INCLUDE,

      exclude: COVERAGE_EXCLUDE,

      reportOnFailure: true,

      clean: true,

      cleanOnRerun: true,

      skipFull: false
    },

    /**
     * Do not silently ignore unhandled errors.
     */
    dangerouslyIgnoreUnhandledErrors: false,

    /**
     * CI diagnostics.
     */
    logHeapUsage: CI
  }
});
