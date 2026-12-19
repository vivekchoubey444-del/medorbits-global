'use strict';

/**
 * MedOrbits -- Node.js Test Configuration
 * File: tests/node-test-config.js
 *
 * Purpose:
 *   Centralize Node.js test configuration and runtime requirements.
 *
 * Responsibilities:
 *   - Define the test environment.
 *   - Configure test discovery and execution defaults.
 *   - Reference the shared test setup file.
 *   - Define test timeouts and coverage expectations.
 *   - Keep test execution isolated from production.
 *
 * Compatibility:
 *   Node.js 22.19+
 *   CommonJS configuration module
 *
 * Note:
 *   This file exports configuration data.
 *   It does not automatically configure Jest, Vitest, or Node's
 *   built-in test runner.
 */

const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const TEST_DIRECTORY = __dirname;

const NODE_TEST_CONFIG = Object.freeze({
  project: Object.freeze({
    name: 'medorbits',
    environment: 'test',
    root: ROOT,
  }),

  runtime: Object.freeze({
    minimumNodeVersion: '22.19.0',
    requiredModuleFormat: 'commonjs',
  }),

  environment: Object.freeze({
    NODE_ENV: 'test',
    TZ: 'UTC',
    LOG_LEVEL: 'silent',
  }),

  setup: Object.freeze({
    file: path.join(TEST_DIRECTORY, 'setup.js'),
    enabled: true,
  }),

  discovery: Object.freeze({
    directory: TEST_DIRECTORY,
    patterns: Object.freeze([
      '**/*.test.js',
      '**/*.spec.js',
    ]),
    excludedDirectories: Object.freeze([
      'fixtures',
      'helpers',
      'mocks',
    ]),
  }),

  execution: Object.freeze({
    timeoutMilliseconds: 30000,
    forceExit: false,
    detectOpenHandles: true,
    runInBand: false,
    bail: false,
  }),

  coverage: Object.freeze({
    enabled: true,
    directory: path.join(ROOT, 'coverage'),
    reporters: Object.freeze([
      'text',
      'lcov',
      'html',
    ]),
    include: Object.freeze([
      'src/**/*.js',
      'api/**/*.js',
      'modules/**/*.js',
    ]),
    exclude: Object.freeze([
      '**/*.test.js',
      '**/*.spec.js',
      '**/fixtures/**',
      '**/mocks/**',
      '**/node_modules/**',
    ]),
  }),

  database: Object.freeze({
    engine: 'postgresql',
    requiredDatabaseName: 'medorbits_test',
    allowProductionDatabase: false,
    allowDestructiveOperations: false,
  }),

  security: Object.freeze({
    allowProductionEnvironment: false,
    allowRealPaymentTransactions: false,
    allowExternalEmailDelivery: false,
    allowProductionCredentials: false,
  }),

  reporting: Object.freeze({
    verbose: true,
    showSlowTests: true,
    slowTestThresholdMilliseconds: 1000,
  }),
});

/**
 * Validate the Node.js runtime.
 *
 * @returns {void}
 */
function validateNodeVersion() {
  const [major, minor] = process.versions.node
    .split('.')
    .map(Number);

  const supported =
    major > 22 ||
    (major === 22 && minor >= 19);

  if (!supported) {
    throw new Error(
      `[MedOrbits Tests] Node.js 22.19.0 or newer is required. ` +
      `Current version: ${process.versions.node}`
    );
  }
}

/**
 * Validate that the test environment is not production.
 *
 * @returns {void}
 */
function validateEnvironment() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      '[MedOrbits Tests] Production environment is not permitted.'
    );
  }
}

/**
 * Validate the test database configuration.
 *
 * @returns {void}
 */
function validateDatabaseConfiguration() {
  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    throw new Error(
      '[MedOrbits Tests] DATABASE_URL must be configured. ' +
      'Load tests/setup.js before running database tests.'
    );
  }

  let parsed;

  try {
    parsed = new URL(databaseUrl);
  } catch {
    throw new Error(
      '[MedOrbits Tests] DATABASE_URL is not a valid URL.'
    );
  }

  if (
    !['postgres:', 'postgresql:'].includes(parsed.protocol)
  ) {
    throw new Error(
      '[MedOrbits Tests] Only PostgreSQL is supported by this test configuration.'
    );
  }

  const databaseName = parsed.pathname.replace(/^\/+/, '');

  if (
    databaseName !==
    NODE_TEST_CONFIG.database.requiredDatabaseName
  ) {
    throw new Error(
      '[MedOrbits Tests] Refusing to use an unexpected database. ' +
      `Expected: ${NODE_TEST_CONFIG.database.requiredDatabaseName}`
    );
  }
}

/**
 * Validate the complete test configuration.
 *
 * @returns {typeof NODE_TEST_CONFIG}
 */
function validateTestConfiguration() {
  validateNodeVersion();
  validateEnvironment();
  validateDatabaseConfiguration();

  return NODE_TEST_CONFIG;
}

module.exports = Object.freeze({
  ...NODE_TEST_CONFIG,
  validateNodeVersion,
  validateEnvironment,
  validateDatabaseConfiguration,
  validateTestConfiguration,
});
