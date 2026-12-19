'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const express = require('express');
const request = require('supertest');

const REPO_ROOT = path.resolve(__dirname, '..', '..');

const STORAGE_ENV = 'MEDORBITS_ENQUIRY_DIR';
const STORAGE_FILENAME = 'enquiries.jsonl';

const PUBLIC_DIRECTORIES = [
  'data',
  'public',
  'assets',
  'pages',
];

const validEnquiry = Object.freeze({
  name: 'Asha Rao',
  email: 'asha@example.com',
  phone: '9876543210',
  course: 'MBBS',
  message: 'Hello',
});

let storageDir;
let originalStorageValue;
let app;

function createTemporaryStorage() {
  return fs.mkdtempSync(
    path.join(os.tmpdir(), 'medorbits-enquiry-test-'),
  );
}

function createApp() {
  const application = express();

  application.disable('x-powered-by');
  application.use(express.json({ limit: '32kb' }));

  // Load the router after configuring the test storage directory.
  // This supports routers that read their storage configuration
  // when the module is initially loaded.
  const enquiryRouter = require('../../routes/enquiry');

  application.use('/api', enquiryRouter);

  return application;
}

function getStorageFile() {
  return path.join(storageDir, STORAGE_FILENAME);
}

function readStoredEnquiries() {
  const file = getStorageFile();

  if (!fs.existsSync(file)) {
    return [];
  }

  const content = fs.readFileSync(file, 'utf8').trim();

  if (!content) {
    return [];
  }

  return content
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

function walkFiles(directory) {
  if (!fs.existsSync(directory)) {
    return [];
  }

  const files = [];

  for (const entry of fs.readdirSync(directory, {
    withFileTypes: true,
  })) {
    const absolutePath = path.join(directory, entry.name);

    // Do not follow symbolic links outside the inspected directory.
    if (entry.isSymbolicLink()) {
      continue;
    }

    if (entry.isDirectory()) {
      files.push(...walkFiles(absolutePath));
      continue;
    }

    if (entry.isFile()) {
      files.push(absolutePath);
    }
  }

  return files;
}

function expectEnquiryResponse(response) {
  expect(response.headers['content-type']).toMatch(
    /application\/json/i,
  );

  expect(response.body).toEqual(expect.any(Object));
  expect(response.body).not.toBeNull();
}

function expectEnquiryId(value) {
  expect(typeof value).toBe('string');

  expect(value).toMatch(
    /^ENQ-\d+-[0-9a-f]{6}$/i,
  );
}

function expectStorageOutsidePublicDirectories() {
  const resolvedStorage = path.resolve(storageDir);

  for (const directory of PUBLIC_DIRECTORIES) {
    const publicPath = path.resolve(REPO_ROOT, directory);
    const relativePath = path.relative(
      publicPath,
      resolvedStorage,
    );

    const isInsidePublicDirectory =
      relativePath === '' ||
      (
        !relativePath.startsWith(`..${path.sep}`) &&
        relativePath !== '..' &&
        !path.isAbsolute(relativePath)
      );

    expect(isInsidePublicDirectory).toBe(false);
  }
}

beforeEach(() => {
  originalStorageValue = process.env[STORAGE_ENV];

  storageDir = createTemporaryStorage();
  process.env[STORAGE_ENV] = storageDir;

  // Prevent the router from retaining a previous test's
  // module-level configuration.
  jest.resetModules();

  app = createApp();
});

afterEach(() => {
  if (originalStorageValue === undefined) {
    delete process.env[STORAGE_ENV];
  } else {
    process.env[STORAGE_ENV] = originalStorageValue;
  }

  if (storageDir && fs.existsSync(storageDir)) {
    fs.rmSync(storageDir, {
      recursive: true,
      force: true,
    });
  }

  storageDir = undefined;
  app = undefined;
});

describe('MedOrbits Enquiry API', () => {
  describe('Enquiry submission', () => {
    test('stores a valid enquiry exactly once', async () => {
      const response = await request(app)
        .post('/api/enquiry')
        .set('Accept', 'application/json')
        .send(validEnquiry);

      expect(response.status).toBe(201);
      expectEnquiryResponse(response);

      expect(response.body.data).toEqual(
        expect.any(Object),
      );

      const enquiryId = response.body.data.enquiryId;

      expectEnquiryId(enquiryId);

      const records = readStoredEnquiries();

      expect(records).toHaveLength(1);
      expect(records[0].id).toBe(enquiryId);
      expect(records[0].name).toBe(validEnquiry.name);
      expect(records[0].email).toBe(validEnquiry.email);
      expect(records[0].course).toBe(validEnquiry.course);
    });

    test('appends subsequent enquiries without overwriting earlier records', async () => {
      const firstResponse = await request(app)
        .post('/api/enquiry')
        .set('Accept', 'application/json')
        .send(validEnquiry);

      expect(firstResponse.status).toBe(201);

      const secondResponse = await request(app)
        .post('/api/enquiry')
        .set('Accept', 'application/json')
        .send({
          ...validEnquiry,
          name: 'Second Person',
          email: 'second@example.com',
        });

      expect(secondResponse.status).toBe(201);

      const firstId = firstResponse.body.data.enquiryId;
      const secondId = secondResponse.body.data.enquiryId;

      expectEnquiryId(firstId);
      expectEnquiryId(secondId);
      expect(secondId).not.toBe(firstId);

      const records = readStoredEnquiries();

      expect(records).toHaveLength(2);

      expect(records[0].id).toBe(firstId);
      expect(records[0].name).toBe('Asha Rao');

      expect(records[1].id).toBe(secondId);
      expect(records[1].name).toBe('Second Person');
    });

    test('does not return an internal server error for a valid enquiry', async () => {
      const response = await request(app)
        .post('/api/enquiry')
        .set('Accept', 'application/json')
        .send(validEnquiry);

      expect(response.status).toBe(201);
      expectEnquiryResponse(response);
    });
  });

  describe('Request validation', () => {
    test('rejects an invalid email address without storing the enquiry', async () => {
      const response = await request(app)
        .post('/api/enquiry')
        .set('Accept', 'application/json')
        .send({
          ...validEnquiry,
          email: 'not-an-email',
        });

      expect(response.status).toBe(400);
      expectEnquiryResponse(response);
      expect(readStoredEnquiries()).toHaveLength(0);
    });

    test('rejects an enquiry with a missing phone number', async () => {
      const { phone, ...invalidEnquiry } = validEnquiry;

      const response = await request(app)
        .post('/api/enquiry')
        .set('Accept', 'application/json')
        .send(invalidEnquiry);

      expect(response.status).toBe(400);
      expectEnquiryResponse(response);
      expect(readStoredEnquiries()).toHaveLength(0);
    });

    test('rejects an empty request body', async () => {
      const response = await request(app)
        .post('/api/enquiry')
        .set('Accept', 'application/json')
        .send({});

      expect(response.status).toBe(400);
      expectEnquiryResponse(response);
      expect(readStoredEnquiries()).toHaveLength(0);
    });

    test('does not store an enquiry containing invalid field types', async () => {
      const response = await request(app)
        .post('/api/enquiry')
        .set('Accept', 'application/json')
        .send({
          ...validEnquiry,
          name: ['Asha Rao'],
        });

      expect([400, 422]).toContain(response.status);
      expectEnquiryResponse(response);
      expect(readStoredEnquiries()).toHaveLength(0);
    });

    test('does not store an enquiry with whitespace-only required fields', async () => {
      const response = await request(app)
        .post('/api/enquiry')
        .set('Accept', 'application/json')
        .send({
          ...validEnquiry,
          name: '   ',
        });

      expect([400, 422]).toContain(response.status);
      expectEnquiryResponse(response);
      expect(readStoredEnquiries()).toHaveLength(0);
    });
  });

  describe('Storage integrity', () => {
    test('uses JSON Lines format with one valid record per line', async () => {
      const response = await request(app)
        .post('/api/enquiry')
        .set('Accept', 'application/json')
        .send(validEnquiry);

      expect(response.status).toBe(201);

      const content = fs.readFileSync(
        getStorageFile(),
        'utf8',
      );

      const lines = content
        .split(/\r?\n/)
        .filter(Boolean);

      expect(lines).toHaveLength(1);

      for (const line of lines) {
        const record = JSON.parse(line);

        expect(record).toEqual(expect.any(Object));
        expect(record.id).toBeTruthy();
      }
    });

    test('stores enquiry data outside publicly served directories', async () => {
      const response = await request(app)
        .post('/api/enquiry')
        .set('Accept', 'application/json')
        .send(validEnquiry);

      expect(response.status).toBe(201);

      expectStorageOutsidePublicDirectories();

      const storageFile = getStorageFile();

      expect(fs.existsSync(storageFile)).toBe(true);
    });

    test('does not place enquiry records in public repository folders', async () => {
      const response = await request(app)
        .post('/api/enquiry')
        .set('Accept', 'application/json')
        .send(validEnquiry);

      expect(response.status).toBe(201);

      for (const directory of PUBLIC_DIRECTORIES) {
        const absoluteDirectory = path.join(
          REPO_ROOT,
          directory,
        );

        for (const file of walkFiles(absoluteDirectory)) {
          const relativeFile = path.relative(
            absoluteDirectory,
            file,
          );

          const isEnquiryData =
            /enquir/i.test(relativeFile) &&
            /\.(jsonl?|csv)$/i.test(relativeFile);

          expect(isEnquiryData).toBe(false);
        }
      }
    });

    test('keeps the returned enquiry ID consistent with the stored record', async () => {
      const response = await request(app)
        .post('/api/enquiry')
        .set('Accept', 'application/json')
        .send(validEnquiry);

      expect(response.status).toBe(201);

      const returnedId = response.body.data.enquiryId;
      const records = readStoredEnquiries();

      expect(records).toHaveLength(1);
      expect(records[0].id).toBe(returnedId);
    });
  });

  describe('HTTP method handling', () => {
    test('rejects unsupported GET requests to the submission endpoint', async () => {
      const response = await request(app)
        .get('/api/enquiry')
        .set('Accept', 'application/json');

      expect([404, 405]).toContain(response.status);
      expect(readStoredEnquiries()).toHaveLength(0);
    });

    test('does not accept unsupported PUT requests', async () => {
      const response = await request(app)
        .put('/api/enquiry')
        .set('Accept', 'application/json')
        .send(validEnquiry);

      expect([404, 405]).toContain(response.status);
      expect(readStoredEnquiries()).toHaveLength(0);
    });
  });
});
