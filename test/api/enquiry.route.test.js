'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const express = require('express');

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const storageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'medorbits-enquiry-'));
process.env.MEDORBITS_ENQUIRY_DIR = storageDir;

const enquiryRouter = require('../../routes/enquiry');

function listen() {
  const app = express();
  app.use(express.json());
  app.use('/api', enquiryRouter);
  return new Promise((resolve) => {
    const server = http.createServer(app).listen(0, '127.0.0.1', () => resolve(server));
  });
}

function post(server, body) {
  return fetch(`http://127.0.0.1:${server.address().port}/api/enquiry`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
}

const valid = { name: 'Asha Rao', email: 'asha@example.com', phone: '9876543210', course: 'MBBS', message: 'Hello' };

test('enquiry is stored once and the returned id matches the stored id', async () => {
  const server = await listen();
  try {
    const response = await post(server, valid);
    const body = await response.json();
    assert.equal(response.status, 201);
    assert.match(body.data.enquiryId, /^ENQ-\d+-[0-9a-f]{6}$/);

    const lines = fs.readFileSync(path.join(storageDir, 'enquiries.jsonl'), 'utf8').trim().split('\n');
    assert.equal(lines.length, 1);
    assert.equal(JSON.parse(lines[0]).id, body.data.enquiryId);
  } finally {
    server.close();
  }
});

test('later enquiries are appended, never overwriting earlier ones', async () => {
  const server = await listen();
  try {
    await post(server, { ...valid, name: 'Second Person' });
    const lines = fs.readFileSync(path.join(storageDir, 'enquiries.jsonl'), 'utf8').trim().split('\n');
    assert.equal(lines.length, 2);
    assert.equal(JSON.parse(lines[0]).name, 'Asha Rao');
    assert.equal(JSON.parse(lines[1]).name, 'Second Person');
  } finally {
    server.close();
  }
});

test('invalid enquiries are rejected and not stored', async () => {
  const server = await listen();
  try {
    const before = fs.readFileSync(path.join(storageDir, 'enquiries.jsonl'), 'utf8');
    assert.equal((await post(server, { ...valid, email: 'not-an-email' })).status, 400);
    assert.equal((await post(server, { name: 'No Phone', email: 'a@b.co' })).status, 400);
    assert.equal(fs.readFileSync(path.join(storageDir, 'enquiries.jsonl'), 'utf8'), before);
  } finally {
    server.close();
  }
});

test('personal enquiry data is never kept inside a publicly served folder', () => {
  const publicFolders = ['data', 'public', 'assets', 'pages'];
  for (const folder of publicFolders) {
    const entries = fs.readdirSync(path.join(REPO_ROOT, folder), { recursive: true });
    const leaked = entries.filter((entry) => /enquir/i.test(String(entry)) && /\.(jsonl?|csv)$/i.test(String(entry)));
    assert.deepEqual(leaked, [], `${folder}/ must not contain enquiry data`);
  }
});

test.after(() => fs.rmSync(storageDir, { recursive: true, force: true }));
