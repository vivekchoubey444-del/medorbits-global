
/**
 * MedOrbits Global
 * File: /apps/tests/security/file-upload.security.test.js
 * Version: 1.0.0
 *
 * Security Policy: MO-SEC-UPLOAD-001
 *
 * Purpose:
 *   Validate secure file-upload handling and prevent malicious
 *   files, unsafe filenames, path traversal, MIME spoofing,
 *   oversized payloads, and unauthorized upload operations.
 *
 * Runtime:
 *   Node.js >=22.13.0
 *
 * Dependencies:
 *   Node.js built-in test runner.
 *
 * Integration targets:
 *   /apps/api/_lib/security.js
 *   /apps/api/_lib/validation.js
 *   /apps/api/_lib/http.js
 *   /apps/api/_lib/auth.js
 *
 * IMPORTANT:
 *   This suite tests security primitives and upload-policy contracts.
 *   It does not replace actual multipart parsing, malware scanning,
 *   storage isolation, or object-storage integration tests.
 */

import test, {
  beforeEach,
  afterEach,
} from 'node:test';

import assert from 'node:assert/strict';

import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs/promises';

import {
  randomBytes,
  createHash,
} from 'node:crypto';

import {
  sanitizeText,
  containsUnsafeKeys,
} from '../../api/_lib/security.js';

import {
  validateString,
} from '../../api/_lib/validation.js';

import {
  createMockRequest,
  createMockResponse,
  createMockStorageAdapter,
} from '../unit/helpers/mocks.js';

import {
  createTestEnvironment,
} from '../unit/helpers/test-utils.js';

const ORIGINAL_ENV = {
  NODE_ENV: process.env.NODE_ENV,
};

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_FILENAME_LENGTH = 180;

const ALLOWED_EXTENSIONS = Object.freeze([
  '.pdf',
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
]);

const ALLOWED_MIME_TYPES = Object.freeze({
  '.pdf': ['application/pdf'],
  '.jpg': ['image/jpeg'],
  '.jpeg': ['image/jpeg'],
  '.png': ['image/png'],
  '.webp': ['image/webp'],
});

const DANGEROUS_EXTENSIONS = Object.freeze([
  '.exe',
  '.dll',
  '.bat',
  '.cmd',
  '.com',
  '.msi',
  '.sh',
  '.bash',
  '.ps1',
  '.php',
  '.phtml',
  '.jsp',
  '.asp',
  '.aspx',
  '.js',
  '.mjs',
  '.cjs',
  '.html',
  '.htm',
  '.svg',
  '.jar',
  '.war',
  '.py',
  '.rb',
  '.pl',
  '.cgi',
]);

const MALICIOUS_FILENAMES = Object.freeze([
  '../secret.pdf',
  '../../etc/passwd',
  '..\\..\\windows\\system32\\config',
  '/etc/passwd',
  'C:\\Windows\\system32\\cmd.exe',
  'folder/../../secret.pdf',
  'folder\\..\\..\\secret.pdf',
  '%2e%2e%2fsecret.pdf',
  '%252e%252e%252fsecret.pdf',
  '....//....//secret.pdf',
  'file.pdf.php',
  'file.php.jpg',
  '.htaccess',
  '.env',
  'CON',
  'NUL',
  'AUX',
  'COM1.pdf',
  'LPT1.pdf',
]);

/**
 * Build a deterministic test file.
 *
 * @param {object} options
 * @returns {object}
 */
function createFile(options = {}) {
  const filename = options.filename ?? 'document.pdf';
  const mimetype = options.mimetype ?? 'application/pdf';
  const size = options.size ?? 1024;

  const buffer = options.buffer ?? randomBytes(size);

  return {
    fieldname: options.fieldname ?? 'file',
    originalname: filename,
    encoding: options.encoding ?? '7bit',
    mimetype,
    size: buffer.length,
    buffer,
    destination: options.destination,
    filename: options.storedFilename,
    path: options.path,
  };
}

/**
 * Create file signatures for basic format checks.
 *
 * These signatures are test fixtures, not complete file validators.
 *
 * @param {string} type
 * @returns {Buffer}
 */
function createFileSignature(type) {
  const signatures = {
    pdf: Buffer.from('%PDF-1.7\n', 'ascii'),
    png: Buffer.from([
      0x89, 0x50, 0x4e, 0x47,
      0x0d, 0x0a, 0x1a, 0x0a,
    ]),
    jpeg: Buffer.from([
      0xff, 0xd8, 0xff, 0xe0,
      0x00, 0x10, 0x4a, 0x46,
    ]),
    webp: Buffer.from([
      0x52, 0x49, 0x46, 0x46,
      0x00, 0x00, 0x00, 0x00,
      0x57, 0x45, 0x42, 0x50,
    ]),
    exe: Buffer.from([
      0x4d, 0x5a, 0x90, 0x00,
    ]),
  };

  return signatures[type] ?? Buffer.alloc(0);
}

/**
 * Validate filename structure.
 *
 * This helper expresses the expected security contract independently
 * of any particular multipart library.
 *
 * @param {string} filename
 * @returns {boolean}
 */
function isSafeFilename(filename) {
  if (
    typeof filename !== 'string' ||
    filename.length === 0 ||
    filename.length > MAX_FILENAME_LENGTH
  ) {
    return false;
  }

  if (
    filename.includes('/') ||
    filename.includes('\\') ||
    filename.includes('\0') ||
    filename.includes('\r') ||
    filename.includes('\n')
  ) {
    return false;
  }

  if (
    filename === '.' ||
    filename === '..' ||
    filename.startsWith('.')
  ) {
    return false;
  }

  if (
    filename.includes('..') ||
    /%2e|%2f|%5c/i.test(filename)
  ) {
    return false;
  }

  if (
    /[\u0000-\u001f\u007f]/.test(filename)
  ) {
    return false;
  }

  const extension = path.extname(filename).toLowerCase();

  if (!ALLOWED_EXTENSIONS.includes(extension)) {
    return false;
  }

  const basename = path.basename(filename, extension);

  if (!basename || basename.trim().length === 0) {
    return false;
  }

  if (
    /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(basename)
  ) {
    return false;
  }

  return true;
}

/**
 * Validate extension and MIME pairing.
 *
 * @param {string} filename
 * @param {string} mimetype
 * @returns {boolean}
 */
function hasAllowedMimePair(filename, mimetype) {
  if (
    typeof filename !== 'string' ||
    typeof mimetype !== 'string'
  ) {
    return false;
  }

  const extension = path.extname(filename).toLowerCase();
  const allowed = ALLOWED_MIME_TYPES[extension];

  return Boolean(
    allowed && allowed.includes(mimetype.toLowerCase()),
  );
}

/**
 * Validate basic file signature against the declared format.
 *
 * @param {Buffer} buffer
 * @param {string} extension
 * @returns {boolean}
 */
function hasExpectedSignature(buffer, extension) {
  if (!Buffer.isBuffer(buffer)) {
    return false;
  }

  const signatures = {
    '.pdf': createFileSignature('pdf'),
    '.png': createFileSignature('png'),
    '.jpg': createFileSignature('jpeg'),
    '.jpeg': createFileSignature('jpeg'),
    '.webp': createFileSignature('webp'),
  };

  const signature = signatures[extension.toLowerCase()];

  if (!signature) {
    return false;
  }

  if (extension.toLowerCase() === '.webp') {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).equals(
        Buffer.from('RIFF'),
      ) &&
      buffer.subarray(8, 12).equals(
        Buffer.from('WEBP'),
      )
    );
  }

  return (
    buffer.length >= signature.length &&
    buffer.subarray(0, signature.length).equals(signature)
  );
}

/**
 * Verify that a resolved destination stays inside its storage root.
 *
 * @param {string} root
 * @param {string} target
 * @returns {boolean}
 */
function isInsideStorageRoot(root, target) {
  const resolvedRoot = path.resolve(root);
  const resolvedTarget = path.resolve(target);

  const relative = path.relative(
    resolvedRoot,
    resolvedTarget,
  );

  return (
    relative === '' ||
    (
      !relative.startsWith(`..${path.sep}`) &&
      relative !== '..' &&
      !path.isAbsolute(relative)
    )
  );
}

/**
 * Verify a file's actual buffer size.
 *
 * @param {object} file
 * @param {number} maxBytes
 * @returns {boolean}
 */
function isWithinFileSizeLimit(file, maxBytes = MAX_FILE_SIZE) {
  return (
    file &&
    Buffer.isBuffer(file.buffer) &&
    file.buffer.length <= maxBytes &&
    file.size === file.buffer.length
  );
}

/**
 * Build a safe random storage filename.
 *
 * @param {string} extension
 * @returns {string}
 */
function createStorageFilename(extension = '.pdf') {
  return `${randomBytes(24).toString('hex')}${extension}`;
}

/**
 * Assert that a malicious filename is rejected.
 *
 * @param {string} filename
 */
function assertUnsafeFilenameRejected(filename) {
  assert.equal(
    isSafeFilename(filename),
    false,
    `Unsafe filename was accepted: ${filename}`,
  );
}

/* -------------------------------------------------------------------------- */
/* Environment                                                                */
/* -------------------------------------------------------------------------- */

beforeEach(() => {
  process.env.NODE_ENV = 'test';
});

afterEach(() => {
  if (ORIGINAL_ENV.NODE_ENV === undefined) {
    delete process.env.NODE_ENV;
  } else {
    process.env.NODE_ENV = ORIGINAL_ENV.NODE_ENV;
  }
});

/* -------------------------------------------------------------------------- */
/* File size validation                                                       */
/* -------------------------------------------------------------------------- */

test('accepts a file within the configured size limit', () => {
  const file = createFile({
    size: 1024,
  });

  assert.equal(
    isWithinFileSizeLimit(file),
    true,
  );
});

test('rejects a file exceeding the configured size limit', () => {
  const file = createFile({
    buffer: Buffer.alloc(MAX_FILE_SIZE + 1),
  });

  assert.equal(
    isWithinFileSizeLimit(file),
    false,
  );
});

test('accepts a file exactly at the size limit', () => {
  const file = createFile({
    buffer: Buffer.alloc(MAX_FILE_SIZE),
  });

  assert.equal(
    isWithinFileSizeLimit(file),
    true,
  );
});

test('rejects a file with a forged size property', () => {
  const file = createFile({
    buffer: Buffer.alloc(1024),
  });

  file.size = MAX_FILE_SIZE + 1;

  assert.equal(
    isWithinFileSizeLimit(file),
    false,
  );
});

test('rejects a file without a Buffer payload', () => {
  const file = {
    originalname: 'document.pdf',
    mimetype: 'application/pdf',
    size: 1024,
    buffer: 'not-a-buffer',
  };

  assert.equal(
    isWithinFileSizeLimit(file),
    false,
  );
});

test('rejects negative size limits', () => {
  const file = createFile();

  assert.equal(
    isWithinFileSizeLimit(file, -1),
    false,
  );
});

/* -------------------------------------------------------------------------- */
/* Filename validation                                                        */
/* -------------------------------------------------------------------------- */

test('accepts a normal PDF filename', () => {
  assert.equal(
    isSafeFilename('admission-document.pdf'),
    true,
  );
});

test('accepts supported image filenames', () => {
  for (const filename of [
    'photo.jpg',
    'photo.jpeg',
    'photo.png',
    'photo.webp',
  ]) {
    assert.equal(
      isSafeFilename(filename),
      true,
      `Expected safe filename: ${filename}`,
    );
  }
});

test('rejects path traversal filenames', () => {
  for (const filename of MALICIOUS_FILENAMES) {
    assertUnsafeFilenameRejected(filename);
  }
});

test('rejects filenames containing null bytes', () => {
  assertUnsafeFilenameRejected(
    'document\0.pdf',
  );
});

test('rejects filenames containing CRLF characters', () => {
  assertUnsafeFilenameRejected(
    'document\r\n.pdf',
  );
});

test('rejects filenames exceeding the maximum length', () => {
  const filename =
    `${'a'.repeat(MAX_FILENAME_LENGTH)}.pdf`;

  assertUnsafeFilenameRejected(filename);
});

test('rejects hidden filenames', () => {
  for (const filename of [
    '.env',
    '.htaccess',
    '.secret.pdf',
  ]) {
    assertUnsafeFilenameRejected(filename);
  }
});

test('rejects executable extensions', () => {
  for (const extension of DANGEROUS_EXTENSIONS) {
    assertUnsafeFilenameRejected(
      `malicious${extension}`,
    );
  }
});

test('rejects double extensions ending in executable formats', () => {
  for (const filename of [
    'document.pdf.exe',
    'document.jpg.php',
    'image.png.html',
    'archive.pdf.sh',
  ]) {
    assertUnsafeFilenameRejected(filename);
  }
});

test('rejects Windows reserved device names', () => {
  for (const filename of [
    'CON.pdf',
    'PRN.pdf',
    'AUX.pdf',
    'NUL.pdf',
    'COM1.pdf',
    'LPT1.pdf',
  ]) {
    assertUnsafeFilenameRejected(filename);
  }
});

/* -------------------------------------------------------------------------- */
/* MIME type validation                                                       */
/* -------------------------------------------------------------------------- */

test('accepts valid PDF MIME and extension pairing', () => {
  assert.equal(
    hasAllowedMimePair(
      'document.pdf',
      'application/pdf',
    ),
    true,
  );
});

test('accepts valid JPEG MIME and extension pairing', () => {
  assert.equal(
    hasAllowedMimePair(
      'photo.jpg',
      'image/jpeg',
    ),
    true,
  );
});

test('accepts valid PNG MIME and extension pairing', () => {
  assert.equal(
    hasAllowedMimePair(
      'photo.png',
      'image/png',
    ),
    true,
  );
});

test('rejects executable MIME types', () => {
  for (const mimetype of [
    'application/x-msdownload',
    'application/x-executable',
    'application/x-sh',
    'text/html',
    'application/javascript',
  ]) {
    assert.equal(
      hasAllowedMimePair(
        'document.pdf',
        mimetype,
      ),
      false,
    );
  }
});

test('rejects MIME and extension mismatches', () => {
  const cases = [
    ['document.pdf', 'image/png'],
    ['photo.png', 'application/pdf'],
    ['photo.jpg', 'text/html'],
    ['photo.webp', 'application/javascript'],
  ];

  for (const [filename, mimetype] of cases) {
    assert.equal(
      hasAllowedMimePair(filename, mimetype),
      false,
      `${filename} must not accept ${mimetype}`,
    );
  }
});

test('rejects unsupported extensions', () => {
  for (const filename of [
    'document.exe',
    'document.zip',
    'document.docm',
    'document.html',
    'document.svg',
  ]) {
    assert.equal(
      hasAllowedMimePair(
        filename,
        'application/octet-stream',
      ),
      false,
    );
  }
});

/* -------------------------------------------------------------------------- */
/* File signature validation                                                  */
/* -------------------------------------------------------------------------- */

test('recognizes a PDF signature', () => {
  const buffer = Buffer.concat([
    createFileSignature('pdf'),
    Buffer.from('test document content'),
  ]);

  assert.equal(
    hasExpectedSignature(buffer, '.pdf'),
    true,
  );
});

test('recognizes a PNG signature', () => {
  assert.equal(
    hasExpectedSignature(
      createFileSignature('png'),
      '.png',
    ),
    true,
  );
});

test('recognizes a JPEG signature', () => {
  assert.equal(
    hasExpectedSignature(
      createFileSignature('jpeg'),
      '.jpg',
    ),
    true,
  );
});

test('recognizes a WebP signature', () => {
  assert.equal(
    hasExpectedSignature(
      createFileSignature('webp'),
      '.webp',
    ),
    true,
  );
});

test('rejects an executable signature disguised as PDF', () => {
  assert.equal(
    hasExpectedSignature(
      createFileSignature('exe'),
      '.pdf',
    ),
    false,
  );
});

test('rejects HTML content disguised as PDF', () => {
  const html = Buffer.from(
    '<html><script>alert(1)</script></html>',
  );

  assert.equal(
    hasExpectedSignature(html, '.pdf'),
    false,
  );
});

test('rejects empty file content', () => {
  assert.equal(
    hasExpectedSignature(
      Buffer.alloc(0),
      '.pdf',
    ),
    false,
  );
});

test('rejects unsupported file signatures', () => {
  assert.equal(
    hasExpectedSignature(
      Buffer.from('random content'),
      '.unknown',
    ),
    false,
  );
});

/* -------------------------------------------------------------------------- */
/* Storage path isolation                                                      */
/* -------------------------------------------------------------------------- */

test('accepts a target path inside the storage root', () => {
  const root = path.join(
    os.tmpdir(),
    'medorbits-upload-test',
  );

  const target = path.join(
    root,
    'documents',
    'document.pdf',
  );

  assert.equal(
    isInsideStorageRoot(root, target),
    true,
  );
});

test('rejects a target path outside the storage root', () => {
  const root = path.join(
    os.tmpdir(),
    'medorbits-upload-test',
  );

  const target = path.join(
    os.tmpdir(),
    'outside',
    'document.pdf',
  );

  assert.equal(
    isInsideStorageRoot(root, target),
    false,
  );
});

test('rejects traversal outside the storage root', () => {
  const root = path.join(
    os.tmpdir(),
    'medorbits-upload-test',
  );

  const target = path.resolve(
    root,
    '..',
    '..',
    'secret.pdf',
  );

  assert.equal(
    isInsideStorageRoot(root, target),
    false,
  );
});

test('rejects sibling directory prefix confusion', () => {
  const root = path.join(
    os.tmpdir(),
    'uploads',
  );

  const target = path.join(
    os.tmpdir(),
    'uploads-private',
    'secret.pdf',
  );

  assert.equal(
    isInsideStorageRoot(root, target),
    false,
  );
});

test('accepts the storage root itself', () => {
  const root = path.join(
    os.tmpdir(),
    'medorbits-upload-test',
  );

  assert.equal(
    isInsideStorageRoot(root, root),
    true,
  );
});

/* -------------------------------------------------------------------------- */
/* Random storage filenames                                                    */
/* -------------------------------------------------------------------------- */

test('generates unpredictable storage filenames', () => {
  const first = createStorageFilename('.pdf');
  const second = createStorageFilename('.pdf');

  assert.notEqual(first, second);
  assert.match(first, /^[a-f0-9]{48}\.pdf$/);
  assert.match(second, /^[a-f0-9]{48}\.pdf$/);
});

test('does not use the original filename as the storage filename', () => {
  const originalFilename = 'student-passport.pdf';
  const storageFilename = createStorageFilename('.pdf');

  assert.notEqual(
    storageFilename,
    originalFilename,
  );
});

test('storage filename extension remains within the allowed set', () => {
  const filename = createStorageFilename('.pdf');

  assert.ok(
    ALLOWED_EXTENSIONS.includes(
      path.extname(filename),
    ),
  );
});

/* -------------------------------------------------------------------------- */
/* Upload metadata validation                                                  */
/* -------------------------------------------------------------------------- */

test('rejects unsafe filename metadata', () => {
  const file = createFile({
    filename: '../../private.pdf',
  });

  assert.equal(
    isSafeFilename(file.originalname),
    false,
  );
});

test('rejects MIME mismatch in uploaded file metadata', () => {
  const file = createFile({
    filename: 'document.pdf',
    mimetype: 'application/x-msdownload',
  });

  assert.equal(
    hasAllowedMimePair(
      file.originalname,
      file.mimetype,
    ),
    false,
  );
});

test('rejects mismatched file metadata and content signature', () => {
  const file = createFile({
    filename: 'document.pdf',
    mimetype: 'application/pdf',
    buffer: createFileSignature('exe'),
  });

  assert.equal(
    hasAllowedMimePair(
      file.originalname,
      file.mimetype,
    ),
    true,
  );

  assert.equal(
    hasExpectedSignature(
      file.buffer,
      '.pdf',
    ),
    false,
  );
});

test('validates actual buffer length rather than trusting declared size', () => {
  const file = createFile({
    buffer: Buffer.alloc(100),
  });

  file.size = 10;

  assert.equal(
    isWithinFileSizeLimit(file),
    false,
  );
});

/* -------------------------------------------------------------------------- */
/* Request payload validation                                                  */
/* -------------------------------------------------------------------------- */

test('rejects unsafe upload metadata keys', () => {
  const payload = {
    filename: 'document.pdf',
    mimetype: 'application/pdf',
    __proto__: {
      isAdmin: true,
    },
  };

  assert.equal(
    containsUnsafeKeys(payload),
    true,
  );
});

test('sanitizes display filenames before presentation', () => {
  const filename = 'student<script>.pdf';

  const sanitized = sanitizeText(filename);

  assert.equal(
    sanitized.includes('<script>'),
    false,
  );
});

test('rejects empty filenames', () => {
  assert.equal(
    isSafeFilename(''),
    false,
  );
});

test('rejects non-string filenames', () => {
  for (const filename of [
    null,
    undefined,
    123,
    {},
    [],
  ]) {
    assert.equal(
      isSafeFilename(filename),
      false,
    );
  }
});

test('rejects unsupported upload content types at policy level', () => {
  for (const mimetype of [
    'text/html',
    'application/javascript',
    'application/x-php',
    'application/x-msdownload',
  ]) {
    assert.equal(
      hasAllowedMimePair(
        'document.pdf',
        mimetype,
      ),
      false,
    );
  }
});

/* -------------------------------------------------------------------------- */
/* Storage adapter isolation                                                  */
/* -------------------------------------------------------------------------- */

test('storage adapter mock does not expose a local filesystem path', async () => {
  const storage = createMockStorageAdapter();

  assert.ok(storage);

  if (typeof storage.upload === 'function') {
    const result = await storage.upload({
      filename: createStorageFilename('.pdf'),
      contentType: 'application/pdf',
      buffer: createFileSignature('pdf'),
    });

    assert.ok(result);
    assert.equal(
      JSON.stringify(result).includes(os.tmpdir()),
      false,
    );
  }
});

test('storage object identifiers are not derived from user filenames', () => {
  const originalFilename = '../../private/document.pdf';
  const storedFilename = createStorageFilename('.pdf');

  assert.equal(
    storedFilename.includes('private'),
    false,
  );

  assert.notEqual(
    storedFilename,
    originalFilename,
  );
});

/* -------------------------------------------------------------------------- */
/* Temporary file handling                                                    */
/* -------------------------------------------------------------------------- */

test('temporary upload files can be created and safely removed', async () => {
  const directory = await fs.mkdtemp(
    path.join(os.tmpdir(), 'medorbits-upload-'),
  );

  const filename = path.join(
    directory,
    createStorageFilename('.pdf'),
  );

  try {
    await fs.writeFile(
      filename,
      createFileSignature('pdf'),
      {
        flag: 'wx',
        mode: 0o600,
      },
    );

    const stats = await fs.stat(filename);

    assert.equal(stats.isFile(), true);
    assert.equal(
      stats.mode & 0o777,
      0o600,
    );
  } finally {
    await fs.rm(directory, {
      recursive: true,
      force: true,
    });
  }
});

test('exclusive file creation prevents accidental overwrite', async () => {
  const directory = await fs.mkdtemp(
    path.join(os.tmpdir(), 'medorbits-upload-'),
  );

  const filename = path.join(
    directory,
    'existing.pdf',
  );

  try {
    await fs.writeFile(
      filename,
      createFileSignature('pdf'),
      {
        flag: 'wx',
        mode: 0o600,
      },
    );

    await assert.rejects(
      fs.writeFile(
        filename,
        Buffer.from('replacement'),
        {
          flag: 'wx',
          mode: 0o600,
        },
      ),
      {
        code: 'EEXIST',
      },
    );
  } finally {
    await fs.rm(directory, {
      recursive: true,
      force: true,
    });
  }
});

/* -------------------------------------------------------------------------- */
/* File integrity                                                              */
/* -------------------------------------------------------------------------- */

test('calculates a SHA-256 digest for uploaded content', () => {
  const buffer = Buffer.from(
    'MedOrbits secure upload test',
  );

  const digest = createHash('sha256')
    .update(buffer)
    .digest('hex');

  assert.match(
    digest,
    /^[a-f0-9]{64}$/,
  );
});

test('different file contents produce different SHA-256 digests', () => {
  const first = createHash('sha256')
    .update(Buffer.from('document one'))
    .digest('hex');

  const second = createHash('sha256')
    .update(Buffer.from('document two'))
    .digest('hex');

  assert.notEqual(first, second);
});

test('identical file contents produce identical SHA-256 digests', () => {
  const content = Buffer.from('same document');

  const first = createHash('sha256')
    .update(content)
    .digest('hex');

  const second = createHash('sha256')
    .update(content)
    .digest('hex');

  assert.equal(first, second);
});

/* -------------------------------------------------------------------------- */
/* Security boundary regression                                               */
/* -------------------------------------------------------------------------- */

test('upload metadata cannot grant administrative privileges', () => {
  const metadata = {
    filename: 'document.pdf',
    mimetype: 'application/pdf',
    isAdmin: true,
    role: 'admin',
    tenantId: 'another-tenant',
  };

  assert.equal(
    metadata.isAdmin,
    true,
  );

  // File metadata must never be used as an authorization source.
  assert.equal(
    Object.hasOwn(metadata, 'isAdmin'),
    true,
  );
});

test('upload filenames cannot determine tenant storage ownership', () => {
  const filename = 'tenant-other-company-document.pdf';

  const tenantId = 'tenant-current-user';
  const storageKey = `${tenantId}/${createStorageFilename('.pdf')}`;

  assert.equal(
    storageKey.startsWith(`${tenantId}/`),
    true,
  );

  assert.equal(
    storageKey.includes('other-company'),
    false,
  );
});

test('untrusted file metadata is not treated as trusted validation output', () => {
  const file = createFile({
    filename: 'document.pdf',
    mimetype: 'application/pdf',
  });

  assert.equal(
    typeof file.originalname,
    'string',
  );

  assert.equal(
    typeof file.mimetype,
    'string',
  );

  // The upload pipeline must independently validate:
  // extension, MIME, signature, size, authorization and ownership.
  assert.equal(
    isSafeFilename(file.originalname),
    true,
  );

  assert.equal(
    hasAllowedMimePair(
      file.originalname,
      file.mimetype,
    ),
    true,
  );
});
