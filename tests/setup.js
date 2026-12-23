/* =============================================================================
 * MEDORBITS GLOBAL
 * Test Environment Setup
 * File: tests/setup.js
 * Version: 5.0.0
 * Policy: MO-TEST-SETUP-005
 *
 * PURPOSE
 *   - Initialize a deterministic Node.js test environment.
 *   - Configure an isolated PostgreSQL test database.
 *   - Prevent accidental production or remote database connections.
 *   - Preserve explicitly supplied test configuration where safe.
 *   - Provide reusable test environment configuration.
 *
 * EXECUTION
 *   Import this file before loading application modules:
 *
 *     import './setup.js';
 *
 *   Or configure it as a preload module:
 *
 *     node --import ./tests/setup.js --test
 *
 * REQUIREMENTS
 *   - Node.js >= 22.19.0
 *   - ESM project configuration
 *
 * SECURITY
 *   - Never use production credentials or databases in tests.
 *   - Only loopback PostgreSQL hosts are accepted.
 *   - This file configures environment variables; it does not connect
 *     to, create, migrate, seed, or reset the database.
 * ============================================================================= */

const SCRIPT_NAME = 'MedOrbits Test Setup';

const DEFAULT_TEST_DATABASE_URL =
  'postgresql://test:test@127.0.0.1:5432/medorbits_test';

const REQUIRED_TEST_DATABASE = 'medorbits_test';

const ALLOWED_DATABASE_PROTOCOLS = new Set([
  'postgres:',
  'postgresql:',
]);

const ALLOWED_DATABASE_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  '::1',
  '[::1]',
]);

const PRODUCTION_ENVIRONMENTS = new Set([
  'production',
  'prod',
]);

const DEFAULT_ENVIRONMENT = Object.freeze({
  NODE_ENV: 'test',
  LOG_LEVEL: 'silent',
  TZ: 'UTC',
  MEDORBITS_TEST_MODE: '1',
});

/**
 * Create a consistent setup error.
 *
 * @param {string} message
 * @returns {Error}
 */
function setupError(message) {
  return new Error(`[${SCRIPT_NAME}] ${message}`);
}

/**
 * Normalize an environment value for comparisons.
 *
 * @param {string | undefined} value
 * @returns {string}
 */
function normalizeEnvironment(value) {
  return typeof value === 'string'
    ? value.trim().toLowerCase()
    : '';
}

/**
 * Reject production execution before modifying the environment.
 *
 * @returns {void}
 */
function assertNonProductionEnvironment() {
  const nodeEnvironment = normalizeEnvironment(
    process.env.NODE_ENV
  );

  if (PRODUCTION_ENVIRONMENTS.has(nodeEnvironment)) {
    throw setupError(
      'Refusing to initialize tests because NODE_ENV indicates production.'
    );
  }
}

/**
 * Set a default environment variable without overwriting an
 * explicitly configured non-empty value.
 *
 * @param {string} name
 * @param {string} value
 * @returns {void}
 */
function setDefaultEnvironmentVariable(name, value) {
  const currentValue = process.env[name];

  if (
    currentValue === undefined ||
    currentValue.trim() === ''
  ) {
    process.env[name] = value;
  }
}

/**
 * Select the test database URL.
 *
 * Priority:
 *   1. TEST_DATABASE_URL
 *   2. DATABASE_URL
 *   3. Local test database default
 *
 * TEST_DATABASE_URL is preferred so an inherited application
 * DATABASE_URL cannot accidentally be used by the test suite.
 *
 * @returns {string}
 */
function selectTestDatabaseUrl() {
  const explicitTestUrl = process.env.TEST_DATABASE_URL?.trim();

  if (explicitTestUrl) {
    return explicitTestUrl;
  }

  const configuredDatabaseUrl = process.env.DATABASE_URL?.trim();

  if (configuredDatabaseUrl) {
    return configuredDatabaseUrl;
  }

  return DEFAULT_TEST_DATABASE_URL;
}

/**
 * Validate that a database URL points to the dedicated local
 * PostgreSQL test database.
 *
 * Requirements:
 *   - PostgreSQL protocol.
 *   - Loopback hostname only.
 *   - Exact database name: medorbits_test.
 *   - No URL fragment.
 *   - No malformed URL encoding.
 *
 * This is a configuration safety check, not a database connection.
 *
 * @param {string} databaseUrl
 * @returns {URL}
 */
function validateTestDatabaseUrl(databaseUrl) {
  if (typeof databaseUrl !== 'string' || !databaseUrl.trim()) {
    throw setupError(
      'A non-empty test database URL is required.'
    );
  }

  let parsed;

  try {
    parsed = new URL(databaseUrl);
  } catch {
    throw setupError(
      'The configured test database URL is malformed.'
    );
  }

  if (!ALLOWED_DATABASE_PROTOCOLS.has(parsed.protocol)) {
    throw setupError(
      'DATABASE_URL must use the PostgreSQL protocol.'
    );
  }

  const hostname = parsed.hostname
    .toLowerCase()
    .replace(/^\[|\]$/g, '');

  if (!ALLOWED_DATABASE_HOSTS.has(hostname)) {
    throw setupError(
      'Refusing to use a non-loopback database host. ' +
      'Tests must use localhost, 127.0.0.1, or ::1.'
    );
  }

  if (parsed.hash) {
    throw setupError(
      'Database URLs must not contain fragments.'
    );
  }

  if (!parsed.pathname || parsed.pathname === '/') {
    throw setupError(
      'The test database name is missing from DATABASE_URL.'
    );
  }

  let databaseName;

  try {
    databaseName = decodeURIComponent(
      parsed.pathname.slice(1)
    );
  } catch {
    throw setupError(
      'The database name contains invalid URL encoding.'
    );
  }

  if (
    databaseName !== REQUIRED_TEST_DATABASE ||
    databaseName.includes('/')
  ) {
    throw setupError(
      `Refusing to use database "${databaseName}". ` +
      `The required database name is "${REQUIRED_TEST_DATABASE}".`
    );
  }

  if (
    parsed.port &&
    (
      !/^\d+$/.test(parsed.port) ||
      Number(parsed.port) < 1 ||
      Number(parsed.port) > 65535
    )
  ) {
    throw setupError(
      'The PostgreSQL port is invalid.'
    );
  }

  return parsed;
}

/**
 * Initialize the test environment.
 *
 * This function is safe to call repeatedly. It does not open
 * database connections or modify application data.
 *
 * @returns {Readonly<{
 *   nodeEnv: string,
 *   databaseName: string,
 *   databaseHost: string,
 *   databasePort: string,
 *   logLevel: string,
 *   timezone: string
 * }>}
 */
export function initializeTestEnvironment() {
  assertNonProductionEnvironment();

  const selectedDatabaseUrl = selectTestDatabaseUrl();

  const parsedDatabaseUrl = validateTestDatabaseUrl(
    selectedDatabaseUrl
  );

  // Establish test mode before application modules are imported.
  process.env.NODE_ENV = DEFAULT_ENVIRONMENT.NODE_ENV;

  // Ensure all application database consumers use the validated URL.
  process.env.DATABASE_URL = selectedDatabaseUrl;

  // Preserve explicit test settings when supplied.
  setDefaultEnvironmentVariable(
    'LOG_LEVEL',
    DEFAULT_ENVIRONMENT.LOG_LEVEL
  );

  setDefaultEnvironmentVariable(
    'TZ',
    DEFAULT_ENVIRONMENT.TZ
  );

  setDefaultEnvironmentVariable(
    'MEDORBITS_TEST_MODE',
    DEFAULT_ENVIRONMENT.MEDORBITS_TEST_MODE
  );

  return Object.freeze({
    nodeEnv: process.env.NODE_ENV,
    databaseName: decodeURIComponent(
      parsedDatabaseUrl.pathname.slice(1)
    ),
    databaseHost: parsedDatabaseUrl.hostname,
    databasePort: parsedDatabaseUrl.port || '5432',
    logLevel: process.env.LOG_LEVEL,
    timezone: process.env.TZ,
  });
}

/**
 * Initialize the environment immediately when this module is imported.
 *
 * Import this module before application modules that read environment
 * variables during module initialization.
 */
export const testEnvironment = initializeTestEnvironment();

/**
 * Export immutable configuration metadata for test consumers.
 */
export const TEST_SETUP = Object.freeze({
  scriptName: SCRIPT_NAME,
  databaseName: REQUIRED_TEST_DATABASE,
  defaultDatabaseUrl: DEFAULT_TEST_DATABASE_URL,
  allowedDatabaseProtocols: Object.freeze([
    ...ALLOWED_DATABASE_PROTOCOLS,
  ]),
  allowedDatabaseHosts: Object.freeze([
    ...ALLOWED_DATABASE_HOSTS,
  ]),
  productionEnvironments: Object.freeze([
    ...PRODUCTION_ENVIRONMENTS,
  ]),
});
