/**
 * MedOrbits Global -- Download API Integration Tests
 * File: /apps/tests/integration/download.test.js
 * Version: 3.0.0
 *
 * Run:
 *   node --test apps/tests/integration/download.test.js
 *
 * Required:
 *   TEST_API_BASE_URL
 *   TEST_DATABASE_URL
 *   TEST_AUTH_TOKEN
 *
 * The test server must expose:
 *   GET /api/download?id=<document-id>
 *
 * Use a dedicated test database and test storage adapter.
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
const AUTH_TOKEN = process.env.TEST_AUTH_TOKEN;

const TEST_TIMEOUT = 15000;

const OWNER_ID = `test-owner-${randomUUID()}`;
const OTHER_USER_ID = `test-user-${randomUUID()}`;
const TENANT_ID = `test-tenant-${randomUUID()}`;

let pool;
let documentId;
let otherDocumentId;
let adminDocumentId;

function testDocument(overrides = {}) {
  return {
    id: randomUUID(),
    owner_id: OWNER_ID,
    tenant_id: TENANT_ID,
    storage_key: `integration-tests/${randomUUID()}.pdf`,
    file_name: "test-document.pdf",
    mime_type: "application/pdf",
    status: "ready",
    ...overrides,
  };
}

async function insertDocument(document) {
  await pool.query(
    `INSERT INTO documents (
       id, owner_id, tenant_id, storage_key,
       file_name, mime_type, status, created_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())`,
    [
      document.id,
      document.owner_id,
      document.tenant_id,
      document.storage_key,
      document.file_name,
      document.mime_type,
      document.status,
    ]
  );

  return document.id;
}

async function requestDownload(id, token = AUTH_TOKEN) {
  const headers = {};

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  return fetch(
    `${BASE_URL}/api/download?id=${encodeURIComponent(id)}`,
    {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(TEST_TIMEOUT),
      redirect: "manual",
    }
  );
}

async function readJson(response) {
  assert.match(
    response.headers.get("content-type") || "",
    /application\/json/i
  );

  return response.json();
}

before(async () => {
  if (!DATABASE_URL) {
    throw new Error("TEST_DATABASE_URL is required.");
  }

  if (!AUTH_TOKEN) {
    throw new Error(
      "TEST_AUTH_TOKEN is required for authenticated download tests."
    );
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("Integration tests cannot run in production.");
  }

  pool = new Pool({
    connectionString: DATABASE_URL,
    max: 3,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 5000,
  });

  await pool.query("SELECT 1");

  documentId = await insertDocument(testDocument());

  otherDocumentId = await insertDocument(
    testDocument({
      owner_id: OTHER_USER_ID,
    })
  );

  adminDocumentId = await insertDocument(
    testDocument({
      owner_id: OTHER_USER_ID,
      status: "ready",
    })
  );
});

after(async () => {
  if (!pool) return;

  const ids = [documentId, otherDocumentId, adminDocumentId].filter(Boolean);

  if (ids.length) {
    await pool.query(
      "DELETE FROM document_download_audit WHERE document_id = ANY($1)",
      [ids]
    );

    await pool.query(
      "DELETE FROM documents WHERE id = ANY($1)",
      [ids]
    );
  }

  await pool.end();
});

test("downloads endpoint requires authentication", async () => {
  const response = await requestDownload(documentId, null);

  assert.equal(response.status, 401);
});

test("rejects malformed bearer tokens", async () => {
  const response = await requestDownload(documentId, "invalid-token");

  assert.equal(response.status, 401);
});

test("rejects missing document identifiers", async () => {
  const response = await fetch(`${BASE_URL}/api/download`, {
    headers: {
      Authorization: `Bearer ${AUTH_TOKEN}`,
    },
    signal: AbortSignal.timeout(TEST_TIMEOUT),
  });

  assert.equal(response.status, 400);
});

test("rejects malformed document identifiers", async () => {
  const response = await requestDownload("../private/secrets");

  assert.equal(response.status, 400);
});

test("returns a secure signed download URL for an authorized owner", async () => {
  const response = await requestDownload(documentId);

  assert.equal(response.status, 200);

  const payload = await readJson(response);

  assert.equal(payload.success, true);
  assert.equal(payload.data.documentId, documentId);
  assert.equal(payload.data.fileName, "test-document.pdf");

  assert.match(payload.data.downloadUrl, /^https:\/\//);
  assert.equal(payload.data.expiresIn, 300);
});

test("does not expose internal storage keys", async () => {
  const response = await requestDownload(documentId);
  const payload = await readJson(response);

  assert.equal(
    JSON.stringify(payload).includes("integration-tests/"),
    false
  );
});

test("does not expose filesystem paths", async () => {
  const response = await requestDownload(documentId);
  const payload = await readJson(response);

  const serialized = JSON.stringify(payload);

  assert.equal(serialized.includes("/var/"), false);
  assert.equal(serialized.includes("/mnt/"), false);
  assert.equal(serialized.includes("storage_key"), false);
});

test("does not expose another user's document", async () => {
  const response = await requestDownload(otherDocumentId);

  assert.equal(response.status, 404);
});

test("does not issue links for missing documents", async () => {
  const response = await requestDownload(randomUUID());

  assert.equal(response.status, 404);
});

test("rejects documents that are not ready", async () => {
  const unavailableId = await insertDocument(
    testDocument({
      status: "processing",
    })
  );

  try {
    const response = await requestDownload(unavailableId);

    assert.equal(response.status, 404);
  } finally {
    await pool.query(
      "DELETE FROM documents WHERE id = $1",
      [unavailableId]
    );
  }
});

test("records successful download-link issuance", async () => {
  const response = await requestDownload(documentId);

  assert.equal(response.status, 200);

  const audit = await pool.query(
    `SELECT document_id, action
     FROM document_download_audit
     WHERE document_id = $1
       AND action = 'signed_url_issued'`,
    [documentId]
  );

  assert.ok(audit.rowCount >= 1);
});

test("does not create audit records for unauthorized requests", async () => {
  const beforeCount = await pool.query(
    `SELECT COUNT(*)::int AS count
     FROM document_download_audit
     WHERE document_id = $1`,
    [otherDocumentId]
  );

  const response = await requestDownload(otherDocumentId);

  assert.equal(response.status, 404);

  const afterCount = await pool.query(
    `SELECT COUNT(*)::int AS count
     FROM document_download_audit
     WHERE document_id = $1`,
    [otherDocumentId]
  );

  assert.equal(
    afterCount.rows[0].count,
    beforeCount.rows[0].count
  );
});

test("rejects unsupported HTTP methods", async () => {
  const response = await fetch(
    `${BASE_URL}/api/download?id=${documentId}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${AUTH_TOKEN}`,
      },
      signal: AbortSignal.timeout(TEST_TIMEOUT),
    }
  );

  assert.equal(response.status, 405);
});

test("response uses no-store cache policy", async () => {
  const response = await requestDownload(documentId);

  assert.match(
    response.headers.get("cache-control") || "",
    /no-store/i
  );
});

test("response does not redirect directly to private storage", async () => {
  const response = await requestDownload(documentId);

  assert.equal(response.status, 200);
  assert.equal(response.status >= 300 && response.status < 400, false);
});

test("signed URL has a bounded expiry", async () => {
  const response = await requestDownload(documentId);

  assert.equal(response.status, 200);

  const payload = await readJson(response);

  assert.equal(payload.data.expiresIn, 300);
  assert.ok(payload.data.expiresIn > 0);
  assert.ok(payload.data.expiresIn <= 600);
});

test("does not expose database connection details", async () => {
  const response = await requestDownload(documentId);
  const payload = await readJson(response);

  const serialized = JSON.stringify(payload);

  assert.equal(serialized.includes(DATABASE_URL), false);
  assert.equal(serialized.includes("password="), false);
});
