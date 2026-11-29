
/**
 * =============================================================================
 * MedOrbits -- Vitest Configuration
 * File: /vitest.config.js
 * Policy version: 2.2.0
 *
 * Runtime: Node.js >= 22
 * Test runner: Vitest
 * Coverage: @vitest/coverage-v8
 *
 * Commands:
 *   npx vitest run
 *   npx vitest
 *   npx vitest run --coverage
 *   npx vitest run --reporter=verbose
 *   npx vitest run tests/
 *   npx vitest run --pool=forks
 *
 * Design goals:
 *   - Deterministic Node.js testing
 *   - Explicit test discovery
 *   - Isolated test execution
 *   - Predictable mock cleanup
 *   - API and repository tooling coverage
 *   - CI-compatible execution
 *   - No implicit developer-specific setup files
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
  "**/*.d.ts",
];

const testPatterns = [
  "tests/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts}",
  "api/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts}",
  "scripts/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts}",
  "tools/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts}",
  "local-agent/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts}",
  "src/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts}",
];

const coveragePatterns = [
  ...sourceExtensions.map((extension) =>
    `api/**/*.${extension}`
  ),
  ...sourceExtensions.map((extension) =>
    `scripts/**/*.${extension}`
  ),
  ...sourceExtensions.map((extension) =>
    `tools/**/*.${extension}`
  ),
  ...sourceExtensions.map((extension) =>
    `src/**/*.${extension}`
  ),
  ...sourceExtensions.map((extension) =>
    `local-agent/**/*.${extension}`
  ),
];

export default defineConfig({
  root: rootDir,

  resolve: {
    alias: {
      "@": resolve(rootDir, "src"),
      "@src": resolve(rootDir, "src"),
      "@api": resolve(rootDir, "api"),
      "@scripts": resolve(rootDir, "scripts"),
      "@tools": resolve(rootDir, "tools"),
      "@local-agent": resolve(rootDir, "local-agent"),
    },
  },

  test: {
    name: "medorbits",

    environment: "node",
    globals: false,

    include: testPatterns,
    exclude: excludedPaths,

    // Test isolation.
    isolate: true,
    fileParallelism: true,

    // Mock lifecycle.
    clearMocks: true,
    mockReset: true,
    restoreMocks: true,

    // Async operation limits.
    testTimeout: 10_000,
    hookTimeout: 10_000,
    teardownTimeout: 10_000,

    // Worker configuration.
    // Avoid a hard-coded worker percentage on small CI instances.
    maxWorkers: 2,
    minWorkers: 1,

    // Predictable environment.
    env: {
      NODE_ENV: "test",
      APP_ENVIRONMENT: "test",
      DEBUG: "false",
      ENABLE_TEST_ROUTES: "false",
      ENABLE_DEMO_DATA: "false",
    },

    // Do not hide intermittent failures with automatic retries.
    retry: 0,

    // Test reporting.
    reporters: ["default"],

    // Snapshot configuration.
    snapshotFormat: {
      printBasicPrototype: false,
    },

    // Coverage is enabled explicitly with --coverage.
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

      exclude: [
        ...excludedPaths,
        "**/*.test.*",
        "**/*.spec.*",
        "**/*.config.*",
        "**/index.{js,mjs,cjs,ts,mts,cts}",
        "**/types/**",
        "**/fixtures/**",
        "**/*.d.ts",
      ],

      // Establish measured coverage before enforcing thresholds.
      thresholds: undefined,

      // Do not automatically include every untested file.
      all: false,
    },
  },
});
