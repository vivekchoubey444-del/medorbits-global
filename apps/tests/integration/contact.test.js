/**
 * MedOrbits Global -- Contact API Integration Tests
 * File: /apps/tests/integration/contact.test.js
 * Version: 3.0.0
 *
 * Run:
 *   node --test apps/tests/integration/contact.test.js
 *
 * Required:
 *   Node.js >=22
 *   Test PostgreSQL database
 *   Contact API endpoint: POST /api/contact
 *
 * Environment:
 *   TEST_API_BASE_URL
 *   TEST_DATABASE_URL
 */

import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";

const { Pool } = pg;

const BASE_URL = (
  process.env.TEST_API_BASE_URL || "http://localhost:3000"
).replace(/\/+$/, "");

const DATABASE_URL = process.env.TEST_DATABASE_URL;

const TEST_TIMEOUT = 15000;

let pool;
let createdIds = [];

const validContact = () => ({
  name: "Integration Test User",
  email: `contact-${randomUUID()}@example.com`,
  phone: "9876543210",
  subject: "Integration test enquiry",
  message: "This is an integration test contact message.",
});

function assertSuccessPayload(payload) {
  assert.equal(typeof payload, "object");
  assert.equal(payload.success, true);
  assert.ok(payload.data);
}

async function postContact(body, headers = {}) {
  return fetch(`${BASE_URL}/api/contact`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TEST_TIMEOUT),
  });
}

async function readJson(response) {
  const contentType = response.headers.get("content-type") || "";

  assert.match(
    contentType,
    /application\/json/i,
    "API should return JSON"
  );

  return response.json();
}

before(async () => {
  if (!DATABASE_URL) {
    throw new Error(
      "TEST_DATABASE_URL is required. Do not run integration tests against production."
    );
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("Integration tests are disabled in production.");
  }

  pool = new Pool({
    connectionString: DATABASE_URL,
    max: 3,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 5000,
  });

  await pool.query("SELECT 1");
});

after(async () => {
  if (pool) {
    if (createdIds.length) {
      await pool.query(
        "DELETE FROM contact_messages WHERE id = ANY($1)",
        [createdIds]
      );
    }

    await pool.end();
  }
});

beforeEach(() => {
  // Each test uses a unique email address.
});

test("contact endpoint responds to valid submissions", async () => {
  const contact = validContact();

  const response = await postContact(contact);
  const payload = await readJson(response);

  assert.equal(response.status, 201);
  assertSuccessPayload(payload);

  assert.ok(payload.data.reference);
  assert.ok(payload.data.submittedAt);

  createdIds.push(payload.data.reference);
});

test("persists submitted contact information", async () => {
  const contact = validContact();

  const response = await postContact(contact);
  const payload = await readJson(response);

  assert.equal(response.status, 201);

  const result = await pool.query(
    `SELECT name, email, phone, subject, message, status
     FROM contact_messages
     WHERE id = $1`,
    [payload.data.reference]
  );

  assert.equal(result.rowCount, 1);

  const saved = result.rows[0];

  assert.equal(saved.name, contact.name);
  assert.equal(saved.email, contact.email.toLowerCase());
  assert.equal(saved.phone, contact.phone);
  assert.equal(saved.subject, contact.subject);
  assert.equal(saved.message, contact.message);
  assert.equal(saved.status, "new");

  createdIds.push(payload.data.reference);
});

test("rejects missing name", async () => {
  const contact = validContact();
  delete contact.name;

  const response = await postContact(contact);

  assert.equal(response.status, 400);
});

test("rejects missing email", async () => {
  const contact = validContact();
  delete contact.email;

  const response = await postContact(contact);

  assert.equal(response.status, 400);
});

test("rejects malformed email addresses", async () => {
  const contact = validContact();
  contact.email = "invalid-email";

  const response = await postContact(contact);

  assert.equal(response.status, 400);
});

test("rejects messages shorter than the minimum length", async () => {
  const contact = validContact();
  contact.message = "Short";

  const response = await postContact(contact);

  assert.equal(response.status, 400);
});

test("rejects messages exceeding the maximum length", async () => {
  const contact = validContact();
  contact.message = "A".repeat(5001);

  const response = await postContact(contact);

  assert.equal(response.status, 400);
});

test("rejects names exceeding the maximum length", async () => {
  const contact = validContact();
  contact.name = "A".repeat(101);

  const response = await postContact(contact);

  assert.equal(response.status, 400);
});

test("rejects unexpected request properties", async () => {
  const contact = {
    ...validContact(),
    isAdmin: true,
  };

  const response = await postContact(contact);

  assert.equal(response.status, 400);
});

test("rejects malformed JSON", async () => {
  const response = await fetch(`${BASE_URL}/api/contact`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: '{"name":',
    signal: AbortSignal.timeout(TEST_TIMEOUT),
  });

  assert.equal(response.status, 400);
});

test("rejects unsupported HTTP methods", async () => {
  const response = await fetch(`${BASE_URL}/api/contact`, {
    method: "GET",
    signal: AbortSignal.timeout(TEST_TIMEOUT),
  });

  assert.equal(response.status, 405);
});

test("rejects requests with unsupported content types", async () => {
  const response = await fetch(`${BASE_URL}/api/contact`, {
    method: "POST",
    headers: {
      "Content-Type": "text/plain",
    },
    body: "invalid content",
    signal: AbortSignal.timeout(TEST_TIMEOUT),
  });

  assert.equal(response.status, 400);
});

test("accepts optional contact fields when omitted", async () => {
  const contact = {
    name: "Optional Fields User",
    email: `optional-${randomUUID()}@example.com`,
    message: "Testing contact submission without optional fields.",
  };

  const response = await postContact(contact);
  const payload = await readJson(response);

  assert.equal(response.status, 201);
  assertSuccessPayload(payload);

  const result = await pool.query(
    `SELECT phone, subject
     FROM contact_messages
     WHERE id = $1`,
    [payload.data.reference]
  );

  assert.equal(result.rowCount, 1);
  assert.equal(result.rows[0].phone, null);
  assert.equal(result.rows[0].subject, null);

  createdIds.push(payload.data.reference);
});

test("returns a unique reference for separate submissions", async () => {
  const first = await postContact(validContact());
  const second = await postContact(validContact());

  const firstPayload = await readJson(first);
  const secondPayload = await readJson(second);

  assert.equal(first.status, 201);
  assert.equal(second.status, 201);

  assert.notEqual(
    firstPayload.data.reference,
    secondPayload.data.reference
  );

  createdIds.push(
    firstPayload.data.reference,
    secondPayload.data.reference
  );
});

test("does not expose database errors in API responses", async () => {
  const contact = validContact();

  const response = await postContact(contact);
  const payload = await readJson(response);

  if (response.status >= 500) {
    const serialized = JSON.stringify(payload);

    assert.equal(serialized.includes(DATABASE_URL), false);
    assert.equal(serialized.includes("password"), false);
    assert.equal(serialized.includes("SELECT"), false);
  } else {
    assert.equal(response.status, 201);
    createdIds.push(payload.data.reference);
  }
});

test("response includes no-store cache policy", async () => {
  const response = await postContact(validContact());

  assert.match(
    response.headers.get("cache-control") || "",
    /no-store/i
  );

  if (response.status === 201) {
    const payload = await readJson(response);
    createdIds.push(payload.data.reference);
  }
});

test("does not return submitted message content in the response", async () => {
  const contact = validContact();

  const response = await postContact(contact);
  const payload = await readJson(response);

  assert.equal(response.status, 201);

  assert.equal(
    JSON.stringify(payload).includes(contact.message),
    false
  );

  createdIds.push(payload.data.reference);
});
