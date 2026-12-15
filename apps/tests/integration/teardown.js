/**
 * MedOrbits Global -- Integration Test Teardown
 * File: /apps/tests/integration/teardown.js
 * Version: 3.0.0
 *
 * Responsibilities:
 * - Remove registered test fixtures.
 * - Close PostgreSQL connections.
 * - Execute registered cleanup callbacks.
 * - Detect cleanup failures.
 * - Prevent production database cleanup.
 *
 * Run:
 *   node --test apps/tests/integration/*.test.js
 */

import {
  closeTestDatabase,
  cleanupTestRecords,
  getTestPool,
  TEST_CONFIG,
} from "./setup.js";

const cleanupCallbacks = [];
const cleanupErrors = [];

let teardownStarted = false;
let teardownCompleted = false;

function assertSafeEnvironment() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Integration teardown is disabled in production.");
  }

  if (!TEST_CONFIG.databaseUrl) {
    throw new Error("TEST_DATABASE_URL is required.");
  }

  const databaseName = new URL(
    TEST_CONFIG.databaseUrl
  ).pathname.replace(/^\/+/, "").toLowerCase();

  if (
    !databaseName.includes("test") &&
    process.env.ALLOW_NON_TEST_DATABASE !== "true"
  ) {
    throw new Error(
      "Refusing cleanup against a database without 'test' in its name."
    );
  }
}

/**
 * Register an asynchronous cleanup operation.
 * Callbacks execute in reverse registration order.
 */
export function registerTeardown(callback) {
  if (typeof callback !== "function") {
    throw new TypeError("Teardown callback must be a function.");
  }

  if (teardownStarted) {
    throw new Error("Teardown has already started.");
  }

  cleanupCallbacks.push(callback);
}

/**
 * Execute registered cleanup callbacks.
 */
async function executeCallbacks() {
  for (const callback of cleanupCallbacks.reverse()) {
    try {
      await callback();
    } catch (error) {
      cleanupErrors.push(error);
    }
  }

  cleanupCallbacks.length = 0;
}

/**
 * Verify that the test database is responsive before cleanup.
 */
async function verifyDatabase() {
  try {
    const pool = getTestPool();
    await pool.query("SELECT 1");
    return true;
  } catch (error) {
    cleanupErrors.push(error);
    return false;
  }
}

/**
 * Run all teardown operations.
 */
export async function teardownIntegrationTests() {
  if (teardownCompleted) return;

  if (teardownStarted) {
    throw new Error("Integration teardown is already running.");
  }

  teardownStarted = true;

  try {
    assertSafeEnvironment();

    await verifyDatabase();

    // Remove explicitly registered database fixtures.
    try {
      await cleanupTestRecords();
    } catch (error) {
      cleanupErrors.push(error);
    }

    // Run custom cleanup operations.
    await executeCallbacks();
  } finally {
    try {
      await closeTestDatabase();
    } catch (error) {
      cleanupErrors.push(error);
    }

    teardownCompleted = true;
  }

  if (cleanupErrors.length) {
    const summary = cleanupErrors
      .map((error, index) => {
        const code = error?.code || "UNKNOWN";
        return `${index + 1}. ${code}: ${error?.message || "Cleanup failed"}`;
      })
      .join("\n");

    throw new AggregateError(
      cleanupErrors,
      `Integration test teardown failed:\n${summary}`
    );
  }
}

/**
 * Return teardown state for diagnostics.
 */
export function getTeardownStatus() {
  return Object.freeze({
    started: teardownStarted,
    completed: teardownCompleted,
    pendingCallbacks: cleanupCallbacks.length,
    errors: cleanupErrors.length,
  });
}

/**
 * Register teardown with the Node.js test runner.
 *
 * Example:
 *   import { after } from "node:test";
 *   import { registerIntegrationTeardown } from "./teardown.js";
 *   after(registerIntegrationTeardown);
 */
export async function registerIntegrationTeardown() {
  await teardownIntegrationTests();
}
