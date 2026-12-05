
/**
 * =============================================================================
 * MEDORBITS - VITEST CONFIGURATION
 * File: /vitest.config.js
 * Configuration Version: 4.0.0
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
 *
 * Requirements:
 *   npm install --save-dev vitest @vitest/coverage-v8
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

const extensions = sourceExtensions.join(",");

const testPatterns = [
  `tests/**/*.{test,spec}.{${extensions}}`,
  `scripts/**/*.{test,spec}.{${extensions}}`,
  `api/**/*.{test,spec}.{${extensions}}`,
  `src/**/*.{test,spec}.{${extensions}}`,
  `controllers/**/*.{test,spec}.{${extensions}}`,
  `services/**/*.{test,spec}.{${extensions}}`,
  `routes/**/*.{test,spec}.{${extensions}}`,
  `middleware/**/*.{test,spec}.{${extensions}}`,
  `models/**/*.{test,spec}.{${extensions}}`,
  `validators/**/*.{test,spec}.{${extensions}}`,
  `database/**/*.{test,spec}.{${extensions}}`,
  `integrations/**/*.{test,spec}.{${extensions}}`,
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
  "**/.venv/**",
  "**/venv/**",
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

    // Environment
    environment: "node",
    globals: false,

    env: {
      NODE_ENV: "test",
      APP_ENVIRONMENT: "test",
      DEBUG: "false",
      ENABLE_TEST_ROUTES: "false",
      ENABLE_DEMO_DATA: "false",
      TEST_MODE: "true",
    },

    // Test discovery
    include: testPatterns,
    exclude: excludedPaths,
    passWithNoTests: false,

    // Isolation and execution
    isolate: true,
    fileParallelism: true,
    maxWorkers: 2,
    minWorkers: 1,
    retry: 0,

    // Timeouts
    testTimeout: 10000,
    hookTimeout: 10000,
    teardownTimeout: 10000,

    // Mock lifecycle
    clearMocks: true,
    mockReset: true,
    restoreMocks: true,
    unstubGlobals: true,
    unstubEnvs: true,

    // Reporting
    reporters: ["default"],

    // Snapshot configuration
    snapshotFormat: {
      printBasicPrototype: false,
    },

    // Coverage
    coverage: {
      provider: "v8",
      enabled: false,

      reportsDirectory: resolve(rootDir, "coverage"),

      reporter: [
        "text",
        "text-summary",
        "html",
        "lcov",
        "json-summary",
      ],

      include: coveragePatterns,
      exclude: coverageExclusions,

      all: false,
      reportOnFailure: true,

      // Enable after measuring the existing baseline.
      // thresholds: {
      //   statements: 70,
      //   branches: 60,
      //   functions: 70,
      //   lines: 70,
      // },
    },
  },
});
