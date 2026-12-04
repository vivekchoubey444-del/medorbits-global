
/**
 * =============================================================================
 * MEDORBITS - VITEST CONFIGURATION
 * File: /vitest.config.js
 * Configuration Version: 3.0.0
 *
 * Runtime: Node.js >= 22
 * Test Runner: Vitest
 * Coverage Provider: V8
 *
 * Commands:
 *   npx vitest run
 *   npx vitest
 *   npx vitest run --coverage
 *   npx vitest run --reporter=verbose
 *   npx vitest run tests/
 *   npx vitest run --pool=forks
 *
 * Design Goals:
 *   - Deterministic Node.js testing
 *   - Explicit test discovery
 *   - Isolated test execution
 *   - Predictable mock lifecycle
 *   - API and backend testing
 *   - Repository tooling coverage
 *   - CI-compatible execution
 *   - No implicit developer-specific setup
 * =============================================================================
 */

import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const rootDir = dirname(fileURLToPath(import.meta.url));

const sourceExtensions = [
  "js",
  "mjs",
  "cjs",
  "ts",
  "mts",
  "cts",
];

const testExtensions = sourceExtensions.join(",");

const testPatterns = [
  `tests/**/*.{test,spec}.{${testExtensions}}`,
  `scripts/**/*.{test,spec}.{${testExtensions}}`,
  `api/**/*.{test,spec}.{${testExtensions}}`,
  `src/**/*.{test,spec}.{${testExtensions}}`,
  `controllers/**/*.{test,spec}.{${testExtensions}}`,
  `services/**/*.{test,spec}.{${testExtensions}}`,
  `routes/**/*.{test,spec}.{${testExtensions}}`,
  `middleware/**/*.{test,spec}.{${testExtensions}}`,
  `models/**/*.{test,spec}.{${testExtensions}}`,
  `validators/**/*.{test,spec}.{${testExtensions}}`,
  `database/**/*.{test,spec}.{${testExtensions}}`,
  `integrations/**/*.{test,spec}.{${testExtensions}}`,
];

const excludedPaths = [
  "**/node_modules/**",
  "**/dist/**",
  "**/build/**",
  "**/coverage/**",
  "**/.git/**",
  "**/.next/**",
  "**/.nuxt/**",
  "**/.cache/**",
  "**/.turbo/**",
  "**/.output/**",
  "**/storage/**",
  "**/uploads/**",
  "**/vendor/**",
  "**/generated/**",
  "**/fixtures/**",
  "**/tmp/**",
  "**/temp/**",
  "**/*.d.ts",
];

const coverageSourceDirectories = [
  "api",
  "scripts",
  "src",
  "controllers",
  "services",
  "routes",
  "middleware",
  "models",
  "validators",
  "database",
  "integrations",
];

const coveragePatterns = coverageSourceDirectories.flatMap(
  (directory) =>
    sourceExtensions.map(
      (extension) => `${directory}/**/*.${extension}`
    )
);

const coverageExclusions = [
  ...excludedPaths,
  "**/*.test.*",
  "**/*.spec.*",
  "**/*.config.*",
  "**/index.{js,mjs,cjs,ts,mts,cts}",
  "**/types/**",
  "**/fixtures/**",
  "**/*.d.ts",
];

export default defineConfig({
  root: rootDir,

  resolve: {
    alias: {
      "@": resolve(rootDir, "src"),
      "@config": resolve(rootDir, "config"),
      "@controllers": resolve(rootDir, "controllers"),
      "@models": resolve(rootDir, "models"),
      "@routes": resolve(rootDir, "routes"),
      "@services": resolve(rootDir, "services"),
      "@middleware": resolve(rootDir, "middleware"),
      "@validators": resolve(rootDir, "validators"),
      "@database": resolve(rootDir, "database"),
      "@integrations": resolve(rootDir, "integrations"),
      "@scripts": resolve(rootDir, "scripts"),
      "@assets": resolve(rootDir, "assets"),
      "@data": resolve(rootDir, "data"),
    },
  },

  test: {
    name: "medorbits",

    // ---------------------------------------------------------
    // Environment
    // ---------------------------------------------------------

    environment: "node",
    globals: false,

    env: {
      NODE_ENV: "test",
      APP_ENVIRONMENT: "test",
      DEBUG: "false",
      ENABLE_TEST_ROUTES: "false",
      ENABLE_DEMO_DATA: "false",
    },

    // ---------------------------------------------------------
    // Test discovery
    // ---------------------------------------------------------

    include: testPatterns,
    exclude: excludedPaths,

    includeSource: [],

    passWithNoTests: false,

    // ---------------------------------------------------------
    // Isolation and execution
    // ---------------------------------------------------------

    isolate: true,
    fileParallelism: true,

    maxWorkers: 2,
    minWorkers: 1,

    retry: 0,

    // ---------------------------------------------------------
    // Timeouts
    // ---------------------------------------------------------

    testTimeout: 10000,
    hookTimeout: 10000,
    teardownTimeout: 10000,

    // ---------------------------------------------------------
    // Mock lifecycle
    // ---------------------------------------------------------

    clearMocks: true,
    mockReset: true,
    restoreMocks: true,

    unstubGlobals: true,
    unstubEnvs: true,

    // ---------------------------------------------------------
    // Test reporting
    // ---------------------------------------------------------

    reporters: ["default"],

    // ---------------------------------------------------------
    // Snapshot configuration
    // ---------------------------------------------------------

    snapshotFormat: {
      printBasicPrototype: false,
    },

    // ---------------------------------------------------------
    // Coverage
    // ---------------------------------------------------------

    coverage: {
      provider: "v8",

      enabled: false,

      reportsDirectory: resolve(
        rootDir,
        "coverage"
      ),

      reporter: [
        "text",
        "text-summary",
        "html",
        "lcov",
        "json-summary",
      ],

      include: coveragePatterns,

      exclude: coverageExclusions,

      // Coverage thresholds are intentionally not enforced
      // until the existing baseline has been measured.
      thresholds: undefined,

      // Do not automatically include every untested file.
      all: false,

      // Avoid failing the run merely because a report
      // cannot be generated for an empty coverage result.
      reportOnFailure: true,
    },
  },
});
