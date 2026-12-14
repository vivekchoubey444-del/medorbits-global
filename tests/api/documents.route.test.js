'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');

const documentsRouter = require('../../routes/documents');
const index = require('../../data/document-index.json');

function listen() {
  const app = express();
  app.use('/api', documentsRouter);
  return new Promise((resolve) => {
    const server = http.createServer(app).listen(0, '127.0.0.1', () => resolve(server));
  });
}

async function get(server, pathname) {
  const { port } = server.address();
  const response = await fetch(`http://127.0.0.1:${port}${pathname}`);
  return response;
}

test('document index lists real, honestly-labelled files', () => {
  assert.ok(index.total > 0);
  assert.equal(index.total, index.documents.length);
  for (const document of index.documents) {
    assert.match(document.url, /^\/assets\/documents\//);
    assert.ok(['verified', 'content_reviewed', 'not_verified'].includes(document.verificationStatus));
  }
});

test('GET /api/documents filters by category and query', async () => {
  const server = await listen();
  try {
    const response = await get(server, '/api/documents?category=study-abroad&q=visa');
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.ok(body.documents.length > 0);
    assert.ok(body.documents.every((document) => document.category === 'study-abroad'));
  } finally {
    server.close();
  }
});

test('GET /api/documents/:id/download serves a PDF attachment', async () => {
  const server = await listen();
  try {
    const target = index.documents.find((document) => document.extension === 'pdf');
    const response = await get(server, `/api/documents/${encodeURIComponent(target.id)}/download`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-disposition'), /attachment/);
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.equal(bytes.subarray(0, 5).toString(), '%PDF-');
  } finally {
    server.close();
  }
});

test('download rejects unknown ids and path traversal', async () => {
  const server = await listen();
  try {
    for (const id of ['nonexistent', '..%2f..%2fpackage.json', '%2e%2e%2fserver.js']) {
      const response = await get(server, `/api/documents/${id}/download`);
      assert.equal(response.status, 404, `id ${id} must be rejected`);
    }
  } finally {
    server.close();
  }
});
