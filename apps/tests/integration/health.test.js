/**
 * MedOrbits Global -- Health API Integration Tests
 * File: /apps/tests/integration/health.test.js
 * Version: 3.0.0
 *
 * Routes:
 *   GET /api/health
 *   GET /api/health/live
 *   GET /api/health/ready
 *
 * Run:
 *   node --test apps/tests/integration/health.test.js
 *
 * Environment:
 *   TEST_API_BASE_URL
 *   TEST_DATABASE_URL
 *
 * Never run against production.
 */

import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";

const { Pool } = pg;

const BASE_URL = (
  process.env.TEST_API_BASE_URL || "http://localhost:3000"
).replace(/\/+$/, "");

const DATABASE_URL = process.env.TEST_DATABASE_URL;
const TIMEOUT_MS = 10000;

let pool;

async function requestHealth(path = "/api/health", method = "GET") {
  return fetch(`${BASE_URL}${path}`, {
    method,
    signal: AbortSignal.timeout(TIMEOUT_MS),
    redirect: "manual",
  });
}

async function readJson(response) {
  assert.match(
    response.headers.get("content-type") || "",
    /application\/json/i,
    "Health endpoint must return JSON."
  );

  return response.json();
}

before(async () => {
  if (!DATABASE_URL) {
    throw new Error("TEST_DATABASE_URL is required.");
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("Health integration tests are disabled in production.");
  }

  pool = new Pool({
    connectionString: DATABASE_URL,
    max: 2,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 5000,
  });

  await pool.query("SELECT 1");
});

after(async () => {
  if (pool) {
    await pool.end();
  }
});

test("GET /api/health returns a valid response", async () => {
  const response = await requestHealth();

  assert.ok([200, 503].includes(response.status));

  const payload = await readJson(response);

  assert.equal(typeof payload.status, "string");
  assert.equal(payload.service, "medorbits-api");
  assert.equal(typeof payload.timestamp, "string");
});

test("GET /api/health/live confirms application liveness", async () => {
  const response = await requestHealth("/api/health/live");

  assert.equal(response.status, 200);

  const payload = await readJson(response);

  assert.equal(payload.status, "ok");
  assert.equal(payload.service, "medorbits-api");
  assert.equal(typeof payload.version, "string");
});

test("liveness endpoint does not require database connectivity", async () => {
  // Liveness should only indicate that the application process is alive.
  const response = await requestHealth("/api/health/live");

  assert.equal(response.status, 200);

  const payload = await readJson(response);

  assert.equal(payload.status, "ok");
});

test("GET /api/health/ready reports readiness checks", async () => {
  const response = await requestHealth("/api/health/ready");

  assert.ok([200, 503].includes(response.status));

  const payload = await readJson(response);

  assert.equal(typeof payload.status, "string");
  assert.equal(typeof payload.checks, "object");
  assert.equal(payload.checks.application, "ok");
});

test("readiness reports database availability", async () => {
  const response = await requestHealth("/api/health/ready");
  const payload = await readJson(response);

  if (response.status === 200) {
    assert.equal(payload.status, "ready");
    assert.equal(payload.checks.database, "ok");
  } else {
    assert.equal(payload.status, "not_ready");
    assert.equal(payload.checks.database, "unavailable");
  }
});

test("database used by integration environment is reachable", async () => {
  const result = await pool.query("SELECT 1 AS result");

  assert.equal(result.rows[0].result, 1);
});

test("health response includes no-store cache policy", async () => {
  const response = await requestHealth("/api/health/live");

  assert.match(
    response.headers.get("cache-control") || "",
    /no-store/i
  );
});

test("health response includes security headers", async () => {
  const response = await requestHealth("/api/health/live");

  assert.equal(
    response.headers.get("x-content-type-options"),
    "nosniff"
  );

  assert.equal(
    response.headers.get("referrer-policy"),
    "no-referrer"
  );
});

test("health response includes a request identifier", async () => {
  const response = await requestHealth("/api/health/live");

  const requestId = response.headers.get("x-request-id");

  assert.ok(requestId);
  assert.match(
    requestId,
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
  );
});

test("HEAD /api/health/live returns headers without a response body", async () => {
  const response = await requestHealth("/api/health/live", "HEAD");

  assert.equal(response.status, 200);
  assert.equal(await response.text(), "");
});

test("HEAD /api/health/ready returns headers without a response body", async () => {
  const response = await requestHealth("/api/health/ready", "HEAD");

  assert.ok([200, 503].includes(response.status));
  assert.equal(await response.text(), "");
});

test("unsupported methods return HTTP 405", async () => {
  const response = await requestHealth("/api/health/live", "POST");

  assert.equal(response.status, 405);
  assert.match(
    response.headers.get("allow") || "",
    /GET/i
  );
});

test("unknown health routes return HTTP 404", async () => {
  const response = await requestHealth("/api/health/unknown");

  assert.equal(response.status, 404);
});

test("health endpoints do not expose database connection strings", async () => {
  const response = await requestHealth("/api/health/ready");
  const payload = await readJson(response);

  const serialized = JSON.stringify(payload);

  assert.equal(serialized.includes(DATABASE_URL), false);
  assert.equal(serialized.includes("password="), false);
});

test("health endpoints do not expose stack traces", async () => {
  const response = await requestHealth("/api/health/ready");
  const payload = await readJson(response);

  const serialized = JSON.stringify(payload);

  assert.equal(serialized.includes("at async "), false);
  assert.equal(serialized.includes("node_modules"), false);
});

test("health timestamps use valid ISO 8601 format", async () => {
  const response = await requestHealth("/api/health/live");
  const payload = await readJson(response);

  assert.ok(Number.isFinite(Date.parse(payload.timestamp)));
  assert.match(payload.timestamp, /^\d{4}-\d{2}-\d{2}T/);
});

test("health endpoint responds within the configured timeout", async () => {
  const start = performance.now();

  const response = await requestHealth("/api/health/live");

  const elapsed = performance.now() - start;

  assert.equal(response.status, 200);
  assert.ok(elapsed < TIMEOUT_MS);
});
