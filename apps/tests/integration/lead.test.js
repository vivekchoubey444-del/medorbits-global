/**
 * MedOrbits Global -- Lead API Integration Tests
 * File: /apps/tests/integration/lead.test.js
 * Version: 3.0.0
 *
 * Endpoint:
 *   POST /api/lead
 *
 * Run:
 *   node --test apps/tests/integration/lead.test.js
 *
 * Environment:
 *   TEST_API_BASE_URL
 *   TEST_DATABASE_URL
 *
 * Requirements:
 *   - Dedicated PostgreSQL test database.
 *   - Running MedOrbits API server.
 *   - Applied leads table migration.
 */

import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";

const { Pool } = pg;

const BASE_URL = (
  process.env.TEST_API_BASE_URL || "http://localhost:3000"
).replace(/\/+$/, "");

const DATABASE_URL = process.env.TEST_DATABASE_URL;
const TIMEOUT_MS = 15000;

let pool;
const createdLeadIds = [];

function createLead(overrides = {}) {
  return {
    name: "Integration Test Student",
    email: `lead-${randomUUID()}@example.com`,
    phone: "9876543210",
    course: "MBBS",
    qualification: "12th Science",
    city: "Noida",
    state: "Uttar Pradesh",
    source: "integration-test",
    message: "I am interested in MBBS admission guidance.",
    consent: true,
    ...overrides,
  };
}

async function submitLead(body, headers = {}) {
  return fetch(`${BASE_URL}/api/lead`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    redirect: "manual",
  });
}

async function readJson(response) {
  assert.match(
    response.headers.get("content-type") || "",
    /application\/json/i
  );

  return response.json();
}

async function getLead(id) {
  const result = await pool.query(
    `SELECT *
     FROM leads
     WHERE id = $1`,
    [id]
  );

  return result.rows[0] || null;
}

before(async () => {
  if (!DATABASE_URL) {
    throw new Error("TEST_DATABASE_URL is required.");
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("Lead integration tests are disabled in production.");
  }

  pool = new Pool({
    connectionString: DATABASE_URL,
    max: 3,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 5000,
  });

  await pool.query("SELECT 1");

  // Fail early if the expected migration has not been applied.
  await pool.query(
    `SELECT id, name, email, consent
     FROM leads
     LIMIT 0`
  );
});

after(async () => {
  if (!pool) return;

  if (createdLeadIds.length) {
    await pool.query(
      "DELETE FROM leads WHERE id = ANY($1)",
      [createdLeadIds]
    );
  }

  await pool.end();
});

test("accepts a valid lead submission", async () => {
  const lead = createLead();

  const response = await submitLead(lead);
  const payload = await readJson(response);

  assert.equal(response.status, 201);
  assert.equal(payload.success, true);
  assert.ok(payload.data.reference);
  assert.ok(payload.data.submittedAt);

  createdLeadIds.push(payload.data.reference);
});

test("persists lead information in PostgreSQL", async () => {
  const lead = createLead();

  const response = await submitLead(lead);
  const payload = await readJson(response);

  assert.equal(response.status, 201);

  const saved = await getLead(payload.data.reference);

  assert.ok(saved);
  assert.equal(saved.name, lead.name);
  assert.equal(saved.email, lead.email.toLowerCase());
  assert.equal(saved.phone, lead.phone);
  assert.equal(saved.course, lead.course);
  assert.equal(saved.qualification, lead.qualification);
  assert.equal(saved.city, lead.city);
  assert.equal(saved.state, lead.state);
  assert.equal(saved.source, lead.source);
  assert.equal(saved.message, lead.message);
  assert.equal(saved.consent, true);
  assert.equal(saved.status, "new");

  createdLeadIds.push(payload.data.reference);
});

test("rejects submissions without consent", async () => {
  const response = await submitLead(
    createLead({ consent: false })
  );

  assert.equal(response.status, 400);
});

test("rejects submissions with missing consent", async () => {
  const lead = createLead();
  delete lead.consent;

  const response = await submitLead(lead);

  assert.equal(response.status, 400);
});

test("rejects missing names", async () => {
  const lead = createLead();
  delete lead.name;

  const response = await submitLead(lead);

  assert.equal(response.status, 400);
});

test("rejects names shorter than the minimum length", async () => {
  const response = await submitLead(
    createLead({ name: "A" })
  );

  assert.equal(response.status, 400);
});

test("rejects names exceeding the maximum length", async () => {
  const response = await submitLead(
    createLead({ name: "A".repeat(101) })
  );

  assert.equal(response.status, 400);
});

test("rejects missing email addresses", async () => {
  const lead = createLead();
  delete lead.email;

  const response = await submitLead(lead);

  assert.equal(response.status, 400);
});

test("rejects invalid email addresses", async () => {
  const response = await submitLead(
    createLead({ email: "invalid-email" })
  );

  assert.equal(response.status, 400);
});

test("rejects invalid Indian mobile numbers", async () => {
  const response = await submitLead(
    createLead({ phone: "12345" })
  );

  assert.equal(response.status, 400);
});

test("accepts omitted optional fields", async () => {
  const lead = {
    name: "Optional Fields Student",
    email: `optional-${randomUUID()}@example.com`,
    consent: true,
  };

  const response = await submitLead(lead);
  const payload = await readJson(response);

  assert.equal(response.status, 201);

  const saved = await getLead(payload.data.reference);

  assert.equal(saved.phone, null);
  assert.equal(saved.course, null);
  assert.equal(saved.qualification, null);
  assert.equal(saved.city, null);
  assert.equal(saved.state, null);
  assert.equal(saved.message, null);

  createdLeadIds.push(payload.data.reference);
});

test("rejects messages exceeding the maximum length", async () => {
  const response = await submitLead(
    createLead({ message: "A".repeat(3001) })
  );

  assert.equal(response.status, 400);
});

test("rejects unsupported request properties", async () => {
  const response = await submitLead(
    createLead({ isAdmin: true })
  );

  assert.equal(response.status, 400);
});

test("rejects malformed JSON", async () => {
  const response = await fetch(`${BASE_URL}/api/lead`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: '{"name":',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  assert.equal(response.status, 400);
});

test("rejects unsupported content types", async () => {
  const response = await fetch(`${BASE_URL}/api/lead`, {
    method: "POST",
    headers: {
      "Content-Type": "text/plain",
    },
    body: "invalid payload",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  assert.equal(response.status, 400);
});

test("rejects unsupported HTTP methods", async () => {
  const response = await fetch(`${BASE_URL}/api/lead`, {
    method: "GET",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  assert.equal(response.status, 405);
});

test("creates unique references for separate leads", async () => {
  const first = await submitLead(createLead());
  const second = await submitLead(createLead());

  const firstPayload = await readJson(first);
  const secondPayload = await readJson(second);

  assert.equal(first.status, 201);
  assert.equal(second.status, 201);

  assert.notEqual(
    firstPayload.data.reference,
    secondPayload.data.reference
  );

  createdLeadIds.push(
    firstPayload.data.reference,
    secondPayload.data.reference
  );
});

test("stores email addresses in normalized lowercase form", async () => {
  const lead = createLead({
    email: `LEAD-${randomUUID()}@EXAMPLE.COM`,
  });

  const response = await submitLead(lead);
  const payload = await readJson(response);

  assert.equal(response.status, 201);

  const saved = await getLead(payload.data.reference);

  assert.equal(saved.email, lead.email.toLowerCase());

  createdLeadIds.push(payload.data.reference);
});

test("does not return sensitive lead details in the response", async () => {
  const lead = createLead();

  const response = await submitLead(lead);
  const payload = await readJson(response);

  assert.equal(response.status, 201);

  const serialized = JSON.stringify(payload);

  assert.equal(serialized.includes(lead.email), false);
  assert.equal(serialized.includes(lead.phone), false);
  assert.equal(serialized.includes(lead.message), false);

  createdLeadIds.push(payload.data.reference);
});

test("does not expose database credentials in API responses", async () => {
  const response = await submitLead(createLead());
  const payload = await readJson(response);

  const serialized = JSON.stringify(payload);

  assert.equal(serialized.includes(DATABASE_URL), false);
  assert.equal(serialized.includes("password="), false);

  if (response.status === 201) {
    createdLeadIds.push(payload.data.reference);
  }
});

test("does not create a lead when consent validation fails", async () => {
  const lead = createLead({
    consent: false,
  });

  const beforeCount = await pool.query(
    "SELECT COUNT(*)::int AS count FROM leads WHERE email = $1",
    [lead.email]
  );

  const response = await submitLead(lead);

  const afterCount = await pool.query(
    "SELECT COUNT(*)::int AS count FROM leads WHERE email = $1",
    [lead.email]
  );

  assert.equal(response.status, 400);
  assert.equal(
    afterCount.rows[0].count,
    beforeCount.rows[0].count
  );
});

test("returns valid JSON for validation errors", async () => {
  const response = await submitLead({
    name: "",
    email: "invalid",
    consent: true,
  });

  assert.equal(response.status, 400);

  const payload = await readJson(response);

  assert.equal(payload.success, false);
});

test("does not expose stack traces in error responses", async () => {
  const response = await submitLead({
    name: "",
    email: "invalid",
    consent: true,
  });

  const payload = await readJson(response);
  const serialized = JSON.stringify(payload);

  assert.equal(serialized.includes("node_modules"), false);
  assert.equal(serialized.includes("at async "), false);
});
