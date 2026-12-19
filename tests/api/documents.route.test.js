import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';

import documentsRouter from '../../routes/documents.js';
import index from '../../data/document-index.json' with { type: 'json' };

const HOST = '127.0.0.1';
const PDF_SIGNATURE = '%PDF-';

const VALID_VERIFICATION_STATUSES = new Set([
  'verified',
  'content_reviewed',
  'not_verified',
]);

const DOCUMENT_URL_PREFIX = '/assets/documents/';

async function listen() {
  const app = express();

  app.disable('x-powered-by');
  app.use('/api', documentsRouter);

  const server = http.createServer(app);

  await new Promise((resolve, reject) => {
    server.once('error', reject);

    server.listen(0, HOST, () => {
      server.removeListener('error', reject);
      resolve();
    });
  });

  return server;
}

async function closeServer(server) {
  if (!server?.listening) return;

  await new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) reject(error);
      else resolve();
    });

    server.closeIdleConnections?.();
  });
}

async function get(server, pathname) {
  assert.ok(server?.listening, 'Test server must be running');

  const address = server.address();

  assert.ok(address && typeof address === 'object');

  return fetch(`http://${HOST}:${address.port}${pathname}`, {
    method: 'GET',
    redirect: 'manual',
    headers: {
      accept: 'application/json, application/pdf',
    },
  });
}

async function withServer(callback) {
  const server = await listen();

  try {
    return await callback(server);
  } finally {
    await closeServer(server);
  }
}

function assertDocumentIndex() {
  assert.ok(index && typeof index === 'object');
  assert.ok(Array.isArray(index.documents));
  assert.ok(Number.isInteger(index.total));
  assert.ok(index.total > 0);
  assert.equal(index.total, index.documents.length);

  const ids = new Set();

  for (const document of index.documents) {
    assert.ok(document && typeof document === 'object');

    assert.equal(typeof document.id, 'string');
    assert.ok(document.id.trim().length > 0);

    assert.ok(
      !ids.has(document.id),
      `Duplicate document ID: ${document.id}`,
    );

    ids.add(document.id);

    assert.equal(typeof document.url, 'string');
    assert.ok(
      document.url.startsWith(DOCUMENT_URL_PREFIX),
      `Unexpected document URL: ${document.url}`,
    );

    assert.ok(
      !document.url.includes('..'),
      `Document URL must not contain traversal segments: ${document.url}`,
    );

    assert.ok(
      VALID_VERIFICATION_STATUSES.has(document.verificationStatus),
      `Invalid verification status for ${document.id}`,
    );
  }
}

test('document index lists real, honestly-labelled files', () => {
  assertDocumentIndex();
});

test('document index contains at least one downloadable PDF', () => {
  const pdfDocuments = index.documents.filter(
    (document) => document.extension?.toLowerCase() === 'pdf',
  );

  assert.ok(
    pdfDocuments.length > 0,
    'At least one PDF document is required for download tests',
  );

  for (const document of pdfDocuments) {
    assert.equal(typeof document.id, 'string');
    assert.ok(document.id.length > 0);
  }
});

test('GET /api/documents returns a successful document response', async () => {
  await withServer(async (server) => {
    const response = await get(server, '/api/documents');

    assert.equal(response.status, 200);

    const body = await response.json();

    assert.ok(body && typeof body === 'object');
    assert.ok(Array.isArray(body.documents));
  });
});

test('GET /api/documents filters by category and query', async () => {
  await withServer(async (server) => {
    const response = await get(
      server,
      '/api/documents?category=study-abroad&q=visa',
    );

    assert.equal(response.status, 200);

    const body = await response.json();

    assert.ok(Array.isArray(body.documents));
    assert.ok(body.documents.length > 0);

    assert.ok(
      body.documents.every(
        (document) => document.category === 'study-abroad',
      ),
      'Every returned document must match the requested category',
    );
  });
});

test('GET /api/documents/:id/download serves a PDF attachment', async () => {
  const target = index.documents.find(
    (document) => document.extension?.toLowerCase() === 'pdf',
  );

  assert.ok(target, 'A PDF document must exist in the document index');

  await withServer(async (server) => {
    const response = await get(
      server,
      `/api/documents/${encodeURIComponent(target.id)}/download`,
    );

    assert.equal(response.status, 200);

    const contentType = response.headers.get('content-type') ?? '';
    const disposition = response.headers.get('content-disposition') ?? '';

    assert.match(contentType, /application\/pdf/i);
    assert.match(disposition, /attachment/i);

    const bytes = Buffer.from(await response.arrayBuffer());

    assert.ok(bytes.length >= 5, 'PDF response must not be empty');
    assert.equal(bytes.subarray(0, 5).toString(), PDF_SIGNATURE);
  });
});

test('download rejects unknown document IDs', async () => {
  await withServer(async (server) => {
    const response = await get(
      server,
      '/api/documents/nonexistent-document-id/download',
    );

    assert.equal(response.status, 404);
  });
});

test('download rejects encoded path traversal attempts', async () => {
  const maliciousIds = [
    '..%2f..%2fpackage.json',
    '%2e%2e%2fserver.js',
    '%2e%2e%5cserver.js',
  ];

  await withServer(async (server) => {
    for (const id of maliciousIds) {
      const response = await get(
        server,
        `/api/documents/${id}/download`,
      );

      assert.equal(
        response.status,
        404,
        `Traversal attempt must be rejected: ${id}`,
      );
    }
  });
});
