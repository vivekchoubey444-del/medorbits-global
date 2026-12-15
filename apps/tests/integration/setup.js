/**
 * MedOrbits Global -- Integration Test Setup
 * File: /apps/tests/integration/setup.js
 * Version: 3.0.0
 *
 * Runtime: Node.js >=22
 * Test runner: Node.js built-in test runner
 *
 * Responsibilities:
 * - Validate test environment.
 * - Prevent accidental production database access.
 * - Initialize PostgreSQL connection pool.
 * - Provide reusable API request helpers.
 * - Generate test fixtures.
 * - Track and clean up test records.
 *
 * Environment:
 *   NODE_ENV=test
 *   TEST_DATABASE_URL=postgresql://localhost/medorbits_test
 *   TEST_API_BASE_URL=http://localhost:3000
 */

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";

const { Pool } = pg;

const DEFAULT_TIMEOUT_MS = 15000;
const DEFAULT_POOL_SIZE = 5;

let pool = null;
let initialized = false;
let closing = false;

const cleanupTasks = new Map();

export const TEST_CONFIG = Object.freeze({
  environment: process.env.NODE_ENV || "development",
  databaseUrl: process.env.TEST_DATABASE_URL || "",
  apiBaseUrl: (
    process.env.TEST_API_BASE_URL || "http://localhost:3000"
  ).replace(/\/+$/, ""),
  timeoutMs: Number(process.env.TEST_TIMEOUT_MS || DEFAULT_TIMEOUT_MS),
  poolSize: Number(process.env.TEST_DB_POOL_MAX || DEFAULT_POOL_SIZE),
});

function validateConfiguration() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Integration tests cannot run in production.");
  }

  if (!TEST_CONFIG.databaseUrl) {
    throw new Error("TEST_DATABASE_URL is required.");
  }

  if (!Number.isInteger(TEST_CONFIG.timeoutMs) ||
      TEST_CONFIG.timeoutMs < 1000 ||
      TEST_CONFIG.timeoutMs > 120000) {
    throw new Error("TEST_TIMEOUT_MS must be between 1000 and 120000.");
  }

  if (!Number.isInteger(TEST_CONFIG.poolSize) ||
      TEST_CONFIG.poolSize < 1 ||
      TEST_CONFIG.poolSize > 20) {
    throw new Error("TEST_DB_POOL_MAX must be between 1 and 20.");
  }

  const databaseUrl = new URL(TEST_CONFIG.databaseUrl);

  if (!["postgres:", "postgresql:"].includes(databaseUrl.protocol)) {
    throw new Error("TEST_DATABASE_URL must use PostgreSQL.");
  }

  const databaseName = decodeURIComponent(
    databaseUrl.pathname.replace(/^\/+/, "")
  ).toLowerCase();

  if (
    !databaseName.includes("test") &&
    process.env.ALLOW_NON_TEST_DATABASE !== "true"
  ) {
    throw new Error(
      "Database name must contain 'test'. Set ALLOW_NON_TEST_DATABASE=true only for a verified isolated test database."
    );
  }

  const apiUrl = new URL(TEST_CONFIG.apiBaseUrl);

  if (
    apiUrl.protocol !== "http:" &&
    apiUrl.protocol !== "https:"
  ) {
    throw new Error("TEST_API_BASE_URL must use HTTP or HTTPS.");
  }

  if (
    apiUrl.protocol === "https:" &&
    process.env.NODE_ENV !== "test"
  ) {
    throw new Error("HTTPS test API requires NODE_ENV=test.");
  }
}

export async function initializeTestDatabase() {
  if (initialized) return pool;

  if (closing) {
    throw new Error("Test database is shutting down.");
  }

  validateConfiguration();

  pool = new Pool({
    connectionString: TEST_CONFIG.databaseUrl,
    max: TEST_CONFIG.poolSize,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 5000,
    allowExitOnIdle: true,
    application_name: "medorbits-integration-tests",
  });

  pool.on("error", (error) => {
    // Avoid printing connection strings or credentials.
    process.stderr.write(
      `[integration-test] PostgreSQL pool error: ${error.code || "UNKNOWN"}\n`
    );
  });

  try {
    await pool.query("SELECT 1");
    initialized = true;
    return pool;
  } catch (error) {
    await pool.end();
    pool = null;

    throw new Error(
      `Unable to connect to the integration test database: ${error.code || "CONNECTION_FAILED"}`
    );
  }
}

export function getTestPool() {
  if (!pool || !initialized || closing) {
    throw new Error(
      "Test database is not initialized. Call initializeTestDatabase() first."
    );
  }

  return pool;
}

export async function queryTestDatabase(sql, values = []) {
  assert.equal(typeof sql, "string");
  assert.ok(Array.isArray(values));

  return getTestPool().query(sql, values);
}

export async function closeTestDatabase() {
  if (!pool || closing) return;

  closing = true;

  try {
    await pool.end();
  } finally {
    pool = null;
    initialized = false;
    closing = false;
  }
}

export function createTestId(prefix = "test") {
  if (!/^[a-zA-Z0-9_-]{1,30}$/.test(prefix)) {
    throw new Error("Invalid test ID prefix.");
  }

  return `${prefix}-${randomUUID()}`;
}

export function createTestEmail(prefix = "integration") {
  return `${prefix}-${randomUUID()}@example.com`;
}

export function createTestContact(overrides = {}) {
  return {
    name: "Integration Test User",
    email: createTestEmail("contact"),
    phone: "9876543210",
    subject: "Integration Test",
    message: "This is a test contact submission.",
    ...overrides,
  };
}

export function createTestLead(overrides = {}) {
  return {
    name: "Integration Test Student",
    email: createTestEmail("lead"),
    phone: "9876543210",
    course: "MBBS",
    qualification: "12th Science",
    city: "Noida",
    state: "Uttar Pradesh",
    source: "integration-test",
    message: "Interested in admission guidance.",
    consent: true,
    ...overrides,
  };
}

export function createTestPayment(overrides = {}) {
  return {
    productId: createTestId("product"),
    provider: "razorpay",
    customerEmail: createTestEmail("payment"),
    customerName: "Payment Test User",
    ...overrides,
  };
}

export function createTestDocument(overrides = {}) {
  return {
    id: randomUUID(),
    owner_id: createTestId("owner"),
    tenant_id: createTestId("tenant"),
    storage_key: `integration-tests/${randomUUID()}.pdf`,
    file_name: "test-document.pdf",
    mime_type: "application/pdf",
    status: "ready",
    ...overrides,
  };
}

export async function apiRequest(
  path,
  {
    method = "GET",
    body,
    headers = {},
    token,
    timeoutMs = TEST_CONFIG.timeoutMs,
  } = {}
) {
  if (typeof path !== "string" || !path.startsWith("/")) {
    throw new Error("API request path must start with '/'.");
  }

  const requestHeaders = {
    Accept: "application/json",
    ...headers,
  };

  if (token) {
    requestHeaders.Authorization = `Bearer ${token}`;
  }

  let requestBody;

  if (body !== undefined) {
    requestHeaders["Content-Type"] ??= "application/json";
    requestBody =
      typeof body === "string" || Buffer.isBuffer(body)
        ? body
        : JSON.stringify(body);
  }

  return fetch(`${TEST_CONFIG.apiBaseUrl}${path}`, {
    method,
    headers: requestHeaders,
    body: requestBody,
    signal: AbortSignal.timeout(timeoutMs),
    redirect: "manual",
  });
}

export async function readApiJson(response) {
  const contentType = response.headers.get("content-type") || "";

  assert.match(
    contentType,
    /application\/json/i,
    "Expected an application/json response."
  );

  return response.json();
}

export function registerCleanup(table, id, column = "id") {
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(table)) {
    throw new Error("Invalid cleanup table name.");
  }

  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(column)) {
    throw new Error("Invalid cleanup column name.");
  }

  if (id === undefined || id === null) {
    throw new Error("Cleanup identifier is required.");
  }

  const key = `${table}.${column}`;

  if (!cleanupTasks.has(key)) {
    cleanupTasks.set(key, new Set());
  }

  cleanupTasks.get(key).add(id);
}

export async function cleanupTestRecords() {
  const database = getTestPool();

  const tasks = [...cleanupTasks.entries()];

  // Child records should be registered before parent records.
  for (const [key, identifiers] of tasks.reverse()) {
    const [table, column] = key.split(".");

    if (!identifiers.size) continue;

    await database.query(
      `DELETE FROM "${table}" WHERE "${column}" = ANY($1)`,
      [[...identifiers]]
    );
  }

  cleanupTasks.clear();
}

export async function withDatabaseTransaction(callback) {
  const database = getTestPool();
  const client = await database.connect();

  try {
    await client.query("BEGIN");

    const result = await callback(client);

    await client.query("ROLLBACK");

    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // Preserve original error.
    }

    throw error;
  } finally {
    client.release();
  }
}

export async function assertDatabaseAvailable() {
  const result = await getTestPool().query(
    "SELECT 1 AS result"
  );

  assert.equal(result.rows[0].result, 1);
  return true;
}

export async function resetTestState() {
  cleanupTasks.clear();

  if (pool && initialized) {
    await pool.query("SELECT 1");
  }
}

export const TEST_TIMEOUT = TEST_CONFIG.timeoutMs;
