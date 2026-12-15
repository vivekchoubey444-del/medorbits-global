/**
 * =============================================================================
 * MEDORBITS GLOBAL | ENVIRONMENT BACKUP ENGINE
 * =============================================================================
 *
 * File:
 *   /tools/environment/environment-backup.js
 *
 * Policy:
 *   MO-ENVIRONMENT-BACKUP-001
 *
 * Version:
 *   1.0.0
 *
 * Runtime:
 *   Node.js >=22.19.0
 *
 * Purpose:
 *   - Discover environment configuration files.
 *   - Create encrypted environment backups.
 *   - Protect secrets using AES-256-GCM.
 *   - Derive encryption keys using scrypt.
 *   - Generate SHA-256 file checksums.
 *   - Prevent accidental plaintext secret exposure.
 *   - Exclude dependency, build and backup directories.
 *   - Write backups atomically.
 *
 * Security:
 *   - No third-party dependencies.
 *   - No plaintext backup files.
 *   - No secret values in console output.
 *   - No symbolic-link traversal.
 *   - Restrictive backup file permissions.
 *
 * Required environment variable:
 *   MEDORBITS_BACKUP_PASSPHRASE
 *
 * Optional:
 *   MEDORBITS_BACKUP_ROOT
 *   MEDORBITS_BACKUP_OUTPUT
 *   MEDORBITS_BACKUP_MAX_FILES
 *   MEDORBITS_BACKUP_MAX_FILE_BYTES
 *   MEDORBITS_BACKUP_MAX_TOTAL_BYTES
 *
 * Usage:
 *   node tools/environment/environment-backup.js
 *   node tools/environment/environment-backup.js --dry-run
 *   node tools/environment/environment-backup.js --root /path/to/project
 *
 * =============================================================================
 */

import {
  createCipheriv,
  createHash,
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual
} from 'node:crypto';

import {
  access,
  chmod,
  mkdir,
  open,
  readdir,
  rename,
  rm,
  stat
} from 'node:fs/promises';

import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

// =============================================================================
// CONSTANTS
// =============================================================================

const scrypt = promisify(scryptCallback);

const POLICY = Object.freeze({
  id: 'MO-ENVIRONMENT-BACKUP-001',
  version: '1.0.0',
  algorithm: 'aes-256-gcm',
  keyDerivation: 'scrypt',
  checksumAlgorithm: 'sha256',
  envelopeFormat: 'MEDORBITS-ENV-BACKUP',
  envelopeVersion: 1
});

const SCRIPT_DIRECTORY = path.dirname(fileURLToPath(import.meta.url));

const DEFAULT_PROJECT_ROOT = path.resolve(
  SCRIPT_DIRECTORY,
  '../..'
);

const DEFAULT_BACKUP_DIRECTORY = path.resolve(
  DEFAULT_PROJECT_ROOT,
  '..',
  '.medorbits-backups',
  'environment'
);

const DEFAULT_LIMITS = Object.freeze({
  maxFiles: 250,
  maxFileBytes: 5 * 1024 * 1024,
  maxTotalBytes: 50 * 1024 * 1024,
  minPassphraseLength: 16
});

const SCRYPT_PARAMETERS = Object.freeze({
  N: 32768,
  r: 8,
  p: 1,
  maxmem: 64 * 1024 * 1024
});

const KEY_LENGTH = 32;
const SALT_LENGTH = 32;
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;

const EXCLUDED_DIRECTORIES = new Set([
  '.git',
  '.hg',
  '.svn',
  'node_modules',
  'vendor',
  'dist',
  'build',
  'coverage',
  '.next',
  '.nuxt',
  '.output',
  '.cache',
  '.turbo',
  '.vercel',
  '.netlify',
  '.medorbits-backups',
  'backups',
  'backup'
]);

const EXCLUDED_ENVIRONMENT_NAMES = new Set([
  '.env.example',
  '.env.sample',
  '.env.template',
  '.env.defaults',
  '.env.dist',
  '.env.test.example',
  '.env.production.example',
  '.env.development.example'
]);

const EXCLUDED_ENVIRONMENT_SUFFIXES = [
  '.example',
  '.sample',
  '.template',
  '.defaults',
  '.dist'
];

const BACKUP_FILE_PREFIX = 'medorbits-environment-';
const BACKUP_FILE_EXTENSION = '.enc';

// =============================================================================
// ERRORS
// =============================================================================

class EnvironmentBackupError extends Error {
  constructor(message, options = {}) {
    super(message, options);
    this.name = 'EnvironmentBackupError';
    this.code = options.code || 'ENV_BACKUP_ERROR';
  }
}

// =============================================================================
// LOGGING
// =============================================================================

function logInfo(message) {
  process.stdout.write(`[ENV-BACKUP] INFO: ${message}\n`);
}

function logWarning(message) {
  process.stderr.write(`[ENV-BACKUP] WARNING: ${message}\n`);
}

function logError(message) {
  process.stderr.write(`[ENV-BACKUP] ERROR: ${message}\n`);
}

// =============================================================================
// ARGUMENT PARSING
// =============================================================================

function parseArguments(argv) {
  const options = {
    root: process.env.MEDORBITS_BACKUP_ROOT || DEFAULT_PROJECT_ROOT,
    output: process.env.MEDORBITS_BACKUP_OUTPUT || DEFAULT_BACKUP_DIRECTORY,
    dryRun: false,
    help: false
  };

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];

    if (argument === '--dry-run') {
      options.dryRun = true;
      continue;
    }

    if (argument === '--help' || argument === '-h') {
      options.help = true;
      continue;
    }

    if (argument === '--root' || argument === '--output') {
      const value = argv[index + 1];

      if (!value || value.startsWith('--')) {
        throw new EnvironmentBackupError(
          `Missing value for ${argument}.`,
          { code: 'INVALID_ARGUMENT' }
        );
      }

      if (argument === '--root') {
        options.root = value;
      } else {
        options.output = value;
      }

      index += 1;
      continue;
    }

    throw new EnvironmentBackupError(
      `Unsupported argument: ${argument}`,
      { code: 'INVALID_ARGUMENT' }
    );
  }

  options.root = path.resolve(options.root);
  options.output = path.resolve(options.output);

  return options;
}

function printHelp() {
  process.stdout.write(`
MedOrbits Environment Backup Engine

Usage:
  node tools/environment/environment-backup.js [options]

Options:
  --root <directory>     Project root directory.
  --output <directory>   Backup destination.
  --dry-run              Discover files without creating a backup.
  --help, -h             Show this help.

Required environment:
  MEDORBITS_BACKUP_PASSPHRASE

Optional environment:
  MEDORBITS_BACKUP_ROOT
  MEDORBITS_BACKUP_OUTPUT
  MEDORBITS_BACKUP_MAX_FILES
  MEDORBITS_BACKUP_MAX_FILE_BYTES
  MEDORBITS_BACKUP_MAX_TOTAL_BYTES

Security:
  Backups are encrypted using AES-256-GCM.
  No plaintext backup is generated.
`);
}

// =============================================================================
// CONFIGURATION
// =============================================================================

function readPositiveInteger(name, fallback, maximum) {
  const raw = process.env[name];

  if (raw === undefined || raw === '') {
    return fallback;
  }

  if (!/^[0-9]+$/.test(raw)) {
    throw new EnvironmentBackupError(
      `${name} must be a positive integer.`,
      { code: 'INVALID_CONFIGURATION' }
    );
  }

  const value = Number(raw);

  if (!Number.isSafeInteger(value) || value <= 0 || value > maximum) {
    throw new EnvironmentBackupError(
      `${name} is outside its permitted range.`,
      { code: 'INVALID_CONFIGURATION' }
    );
  }

  return value;
}

function loadConfiguration() {
  const passphrase = process.env.MEDORBITS_BACKUP_PASSPHRASE;

  if (
    typeof passphrase !== 'string' ||
    passphrase.length < DEFAULT_LIMITS.minPassphraseLength
  ) {
    throw new EnvironmentBackupError(
      'MEDORBITS_BACKUP_PASSPHRASE must contain at least 16 characters.',
      { code: 'MISSING_OR_WEAK_PASSPHRASE' }
    );
  }

  if (passphrase.includes('\0')) {
    throw new EnvironmentBackupError(
      'The backup passphrase contains an invalid character.',
      { code: 'INVALID_PASSPHRASE' }
    );
  }

  return Object.freeze({
    passphrase,
    maxFiles: readPositiveInteger(
      'MEDORBITS_BACKUP_MAX_FILES',
      DEFAULT_LIMITS.maxFiles,
      10000
    ),
    maxFileBytes: readPositiveInteger(
      'MEDORBITS_BACKUP_MAX_FILE_BYTES',
      DEFAULT_LIMITS.maxFileBytes,
      100 * 1024 * 1024
    ),
    maxTotalBytes: readPositiveInteger(
      'MEDORBITS_BACKUP_MAX_TOTAL_BYTES',
      DEFAULT_LIMITS.maxTotalBytes,
      1024 * 1024 * 1024
    )
  });
}

// =============================================================================
// PATH VALIDATION
// =============================================================================

function isPathInside(parent, child) {
  const relative = path.relative(parent, child);

  return (
    relative === '' ||
    (
      relative !== '..' &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative)
    )
  );
}

async function validateDirectories(options) {
  let rootStats;

  try {
    rootStats = await stat(options.root);
  } catch {
    throw new EnvironmentBackupError(
      'Project root directory does not exist.',
      { code: 'ROOT_NOT_FOUND' }
    );
  }

  if (!rootStats.isDirectory()) {
    throw new EnvironmentBackupError(
      'Project root must be a directory.',
      { code: 'INVALID_ROOT' }
    );
  }

  if (options.output === options.root) {
    throw new EnvironmentBackupError(
      'Backup output cannot be the project root.',
      { code: 'INVALID_BACKUP_DESTINATION' }
    );
  }

  return true;
}

// =============================================================================
// ENVIRONMENT FILE FILTERING
// =============================================================================

function isEnvironmentFilename(filename) {
  if (!filename.startsWith('.env')) {
    return false;
  }

  if (EXCLUDED_ENVIRONMENT_NAMES.has(filename)) {
    return false;
  }

  if (
    EXCLUDED_ENVIRONMENT_SUFFIXES.some((suffix) =>
      filename.endsWith(suffix)
    )
  ) {
    return false;
  }

  return (
    filename === '.env' ||
    filename.startsWith('.env.')
  );
}

function shouldExcludeDirectory(directoryName) {
  return (
    EXCLUDED_DIRECTORIES.has(directoryName) ||
    directoryName.startsWith('.medorbits-backup-')
  );
}

// =============================================================================
// SAFE FILE DISCOVERY
// =============================================================================

async function discoverEnvironmentFiles(root, output, limits) {
  const discovered = [];
  let totalBytes = 0;

  async function walk(directory) {
    let entries;

    try {
      entries = await readdir(directory, {
        withFileTypes: true
      });
    } catch (error) {
      throw new EnvironmentBackupError(
        `Cannot read directory: ${path.relative(root, directory) || '.'}`,
        {
          code: 'DIRECTORY_READ_FAILED',
          cause: error
        }
      );
    }

    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      const absolutePath = path.join(directory, entry.name);

      if (entry.isSymbolicLink()) {
        continue;
      }

      if (entry.isDirectory()) {
        if (shouldExcludeDirectory(entry.name)) {
          continue;
        }

        if (isPathInside(absolutePath, output)) {
          continue;
        }

        await walk(absolutePath);
        continue;
      }

      if (!entry.isFile() || !isEnvironmentFilename(entry.name)) {
        continue;
      }

      const fileStats = await stat(absolutePath);

      if (!fileStats.isFile()) {
        continue;
      }

      if (fileStats.size <= 0) {
        logWarning(
          `Skipping empty environment file: ${path.relative(root, absolutePath)}`
        );
        continue;
      }

      if (fileStats.size > limits.maxFileBytes) {
        throw new EnvironmentBackupError(
          `Environment file exceeds the configured size limit: ${path.relative(root, absolutePath)}`,
          { code: 'FILE_SIZE_LIMIT_EXCEEDED' }
        );
      }

      totalBytes += fileStats.size;

      if (totalBytes > limits.maxTotalBytes) {
        throw new EnvironmentBackupError(
          'Total environment backup size exceeds the configured limit.',
          { code: 'TOTAL_SIZE_LIMIT_EXCEEDED' }
        );
      }

      discovered.push({
        absolutePath,
        relativePath: path.relative(root, absolutePath),
        size: fileStats.size,
        modifiedAt: fileStats.mtime.toISOString()
      });

      if (discovered.length > limits.maxFiles) {
        throw new EnvironmentBackupError(
          'Environment file count exceeds the configured limit.',
          { code: 'FILE_COUNT_LIMIT_EXCEEDED' }
        );
      }
    }
  }

  await walk(root);

  discovered.sort((a, b) =>
    a.relativePath.localeCompare(b.relativePath)
  );

  return {
    files: discovered,
    totalBytes
  };
}

// =============================================================================
// FILE CHECKSUM
// =============================================================================

function calculateChecksum(buffer) {
  return createHash(POLICY.checksumAlgorithm)
    .update(buffer)
    .digest('hex');
}

// =============================================================================
// FILE COLLECTION
// =============================================================================

async function collectEnvironmentFiles(files, root) {
  const records = [];

  for (const file of files) {
    let fileBuffer;

    try {
      const fileStats = await stat(file.absolutePath);

      if (!fileStats.isFile()) {
        throw new Error('Not a regular file.');
      }

      if (fileStats.isSymbolicLink()) {
        throw new Error('Symbolic links are not permitted.');
      }

      fileBuffer = await open(file.absolutePath, 'r');

      const currentStats = await fileBuffer.stat();

      if (currentStats.size !== file.size) {
        throw new Error('File changed during backup discovery.');
      }

      const content = await fileBuffer.readFile();

      if (content.length !== file.size) {
        throw new Error('File size changed during collection.');
      }

      records.push({
        path: path.relative(root, file.absolutePath).split(path.sep).join('/'),
        size: content.length,
        modifiedAt: currentStats.mtime.toISOString(),
        checksum: calculateChecksum(content),
        content: content.toString('base64')
      });
    } catch (error) {
      throw new EnvironmentBackupError(
        `Unable to safely collect environment file: ${file.relativePath}`,
        {
          code: 'FILE_COLLECTION_FAILED',
          cause: error
        }
      );
    } finally {
      if (fileBuffer) {
        await fileBuffer.close().catch(() => {});
      }
    }
  }

  return records;
}

// =============================================================================
// ENCRYPTION KEY DERIVATION
// =============================================================================

async function deriveEncryptionKey(passphrase, salt) {
  return scrypt(
    passphrase,
    salt,
    KEY_LENGTH,
    SCRYPT_PARAMETERS
  );
}

// =============================================================================
// BACKUP ENVELOPE
// =============================================================================

function createEnvelopeHeader(metadata) {
  return Buffer.from(
    JSON.stringify({
      format: POLICY.envelopeFormat,
      version: POLICY.envelopeVersion,
      algorithm: POLICY.algorithm,
      keyDerivation: POLICY.keyDerivation,
      salt: metadata.salt.toString('base64'),
      iv: metadata.iv.toString('base64'),
      authTag: metadata.authTag.toString('base64'),
      createdAt: metadata.createdAt,
      policy: POLICY.id
    }),
    'utf8'
  );
}

async function encryptBackup(records, configuration) {
  const salt = randomBytes(SALT_LENGTH);
  const iv = randomBytes(IV_LENGTH);

  const encryptionKey = await deriveEncryptionKey(
    configuration.passphrase,
    salt
  );

  const payload = {
    format: POLICY.envelopeFormat,
    version: POLICY.envelopeVersion,
    policy: {
      id: POLICY.id,
      version: POLICY.version
    },
    createdAt: new Date().toISOString(),
    fileCount: records.length,
    files: records
  };

  const plaintext = Buffer.from(
    JSON.stringify(payload),
    'utf8'
  );

  const cipher = createCipheriv(
    POLICY.algorithm,
    encryptionKey,
    iv,
    {
      authTagLength: AUTH_TAG_LENGTH
    }
  );

  cipher.setAAD(
    Buffer.from(
      `${POLICY.envelopeFormat}:${POLICY.envelopeVersion}`,
      'utf8'
    )
  );

  const encrypted = Buffer.concat([
    cipher.update(plaintext),
    cipher.final()
  ]);

  const authTag = cipher.getAuthTag();

  const header = createEnvelopeHeader({
    salt,
    iv,
    authTag,
    createdAt: payload.createdAt
  });

  const headerLength = Buffer.alloc(4);
  headerLength.writeUInt32BE(header.length, 0);

  encryptionKey.fill(0);

  return {
    buffer: Buffer.concat([
      Buffer.from('MOENVBAK1', 'ascii'),
      headerLength,
      header,
      encrypted
    ]),
    metadata: {
      createdAt: payload.createdAt,
      fileCount: records.length,
      plaintextBytes: plaintext.length,
      encryptedBytes: encrypted.length
    }
  };
}

// =============================================================================
// BACKUP FILE NAMING
// =============================================================================

function createBackupFilename(date = new Date()) {
  const timestamp = date
    .toISOString()
    .replace(/[:.]/g, '-');

  return `${BACKUP_FILE_PREFIX}${timestamp}${BACKUP_FILE_EXTENSION}`;
}

// =============================================================================
// ATOMIC BACKUP WRITER
// =============================================================================

async function writeBackup(outputDirectory, filename, buffer) {
  await mkdir(outputDirectory, {
    recursive: true,
    mode: 0o700
  });

  try {
    await chmod(outputDirectory, 0o700);
  } catch {
    logWarning('Unable to change backup directory permissions.');
  }

  const finalPath = path.join(outputDirectory, filename);

  const temporaryPath = path.join(
    outputDirectory,
    `.${filename}.${randomBytes(8).toString('hex')}.tmp`
  );

  let fileHandle;

  try {
    fileHandle = await open(
      temporaryPath,
      'wx',
      0o600
    );

    await fileHandle.writeFile(buffer);
    await fileHandle.sync();
    await fileHandle.close();

    fileHandle = null;

    await rename(temporaryPath, finalPath);

    try {
      await chmod(finalPath, 0o600);
    } catch {
      logWarning('Unable to change backup file permissions.');
    }

    return finalPath;
  } catch (error) {
    if (fileHandle) {
      await fileHandle.close().catch(() => {});
    }

    await rm(temporaryPath, {
      force: true
    }).catch(() => {});

    throw new EnvironmentBackupError(
      'Unable to write encrypted environment backup.',
      {
        code: 'BACKUP_WRITE_FAILED',
        cause: error
      }
    );
  }
}

// =============================================================================
// BACKUP EXECUTION
// =============================================================================

async function runBackup(options) {
  await validateDirectories(options);

  const configuration = loadConfiguration();

  logInfo(`Project root: ${options.root}`);
  logInfo(`Backup destination: ${options.output}`);

  const discovery = await discoverEnvironmentFiles(
    options.root,
    options.output,
    configuration
  );

  if (discovery.files.length === 0) {
    throw new EnvironmentBackupError(
      'No eligible environment files were found.',
      { code: 'NO_ENVIRONMENT_FILES' }
    );
  }

  logInfo(`Environment files discovered: ${discovery.files.length}`);
  logInfo(`Total source size: ${discovery.totalBytes} bytes`);

  if (options.dryRun) {
    for (const file of discovery.files) {
      logInfo(
        `DRY RUN: ${file.relativePath} (${file.size} bytes)`
      );
    }

    logInfo('Dry run completed. No backup was created.');
    return;
  }

  const records = await collectEnvironmentFiles(
    discovery.files,
    options.root
  );

  const encrypted = await encryptBackup(
    records,
    configuration
  );

  const filename = createBackupFilename(
    new Date(encrypted.metadata.createdAt)
  );

  const backupPath = await writeBackup(
    options.output,
    filename,
    encrypted.buffer
  );

  logInfo('Encrypted environment backup completed.');
  logInfo(`Files backed up: ${encrypted.metadata.fileCount}`);
  logInfo(`Encrypted backup size: ${encrypted.buffer.length} bytes`);
  logInfo(`Backup filename: ${filename}`);
  logInfo(`Backup location: ${backupPath}`);
  logInfo('Encryption: AES-256-GCM');
  logInfo('Key derivation: scrypt');
  logInfo('File checksums: SHA-256');
  logInfo('Backup contents: encrypted.');
}

// =============================================================================
// MAIN
// =============================================================================

async function main() {
  let options;

  try {
    options = parseArguments(process.argv.slice(2));

    if (options.help) {
      printHelp();
      return;
    }

    await runBackup(options);
  } catch (error) {
    const message =
      error instanceof EnvironmentBackupError
        ? error.message
        : 'Unexpected environment backup failure.';

    logError(message);

    if (error?.code === 'MISSING_OR_WEAK_PASSPHRASE') {
      logError(
        'Configure MEDORBITS_BACKUP_PASSPHRASE before running the backup.'
      );
    }

    process.exitCode = 1;
  }
}

// =============================================================================
// EXECUTION GUARD
// =============================================================================

const isDirectExecution =
  process.argv[1] &&
  path.resolve(process.argv[1]) ===
    fileURLToPath(import.meta.url);

if (isDirectExecution) {
  await main();
}

// =============================================================================
// MODULE EXPORTS
// =============================================================================

export {
  POLICY,
  EnvironmentBackupError,
  calculateChecksum,
  createBackupFilename,
  discoverEnvironmentFiles,
  encryptBackup,
  isEnvironmentFilename,
  parseArguments,
  runBackup
};
