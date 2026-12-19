'use strict';

/**
 * MedOrbits -- Test Environment Setup
 * File: tests/setup.js
 *
 * Purpose:
 *   Initialize a consistent environment for automated tests.
 *
 * Responsibilities:
 *   - Set the Node.js environment to test.
 *   - Configure a dedicated PostgreSQL test database.
 *   - Provide deterministic test defaults.
 *   - Prevent accidental production configuration.
 *   - Avoid overriding explicitly supplied test settings.
 *
 * Usage:
 *   Configure this file through the test runner's setup mechanism.
 *
 * Security:
 *   Never use production credentials or production databases in tests.
 */

const TEST_DATABASE_URL =
  'postgresql://test:test@localhost:5432/medorbits_test';

const PRODUCTION_ENVIRONMENTS = new Set([
  'production',
]);

/**
 * Set an environment variable only when it is not already defined.
 *
 * This allows CI and local test environments to provide their
 * own isolated test configuration.
 *
 * @param {string} name
 * @param {string} value
 */
function setDefaultEnvironmentVariable(name, value) {
  if (
    process.env[name] === undefined ||
    process.env[name] === ''
  ) {
    process.env[name] = value;
  }
}

/**
 * Initialize the test environment.
 */
function initializeTestEnvironment() {
  const currentEnvironment = process.env.NODE_ENV;

  if (PRODUCTION_ENVIRONMENTS.has(currentEnvironment)) {
    throw new Error(
      '[MedOrbits Tests] Refusing to initialize tests in production.'
    );
  }

  process.env.NODE_ENV = 'test';

  setDefaultEnvironmentVariable(
    'DATABASE_URL',
    TEST_DATABASE_URL
  );

  setDefaultEnvironmentVariable(
    'LOG_LEVEL',
    'silent'
  );

  setDefaultEnvironmentVariable(
    'TZ',
    'UTC'
  );

  const databaseUrl = new URL(process.env.DATABASE_URL);

  if (
    !['postgres:', 'postgresql:'].includes(databaseUrl.protocol)
  ) {
    throw new Error(
      '[MedOrbits Tests] DATABASE_URL must use PostgreSQL.'
    );
  }

  if (
    databaseUrl.pathname.replace(/^\//, '') !==
    'medorbits_test'
  ) {
    throw new Error(
      '[MedOrbits Tests] Refusing to use a database other than medorbits_test.'
    );
  }
}

initializeTestEnvironment();
