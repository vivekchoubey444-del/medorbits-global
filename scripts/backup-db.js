#!/usr/bin/env node

// =============================================================================
// MEDORBITS GLOBAL
// =============================================================================
//
// File: scripts/backup-db.js
// Version: 2.0.0
// Policy: MO-BACKUP-001
//
// PURPOSE
//   Secure PostgreSQL database backup and retention utility.
//
// REQUIREMENTS
//   - Node.js >= 22.13.0
//   - PostgreSQL pg_dump and pg_restore
//   - DATABASE_URL
//
// FEATURES
//   - PostgreSQL custom-format backups.
//   - Archive integrity verification.
//   - Atomic backup finalization.
//   - Private temporary credential files.
//   - Symlink-aware destination validation.
//   - Concurrent execution protection.
//   - Configurable retention.
//   - Dry-run mode.
//   - JSON reporting.
//   - Signal-aware process termination.
//
// SAFETY
//   - Never logs DATABASE_URL or raw PostgreSQL output.
//   - Does not install packages.
//   - Does not modify application source files.
//   - Prunes only matching backup archives.
//   - Does not overwrite existing backup files.
//   - Does not automatically recover stale lock files.
//
// IMPORTANT
//   Local backups are not encrypted off-site backups.
//   Keep backups outside public web roots and source control.
//
// =============================================================================

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import process from 'node:process';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SCRIPT_DIR, '..');

const VERSION = '2.0.0';
const POLICY = 'MO-BACKUP-001';

const DEFAULT_BACKUP_DIR = 'storage/backups/database';
const DEFAULT_KEEP = 14;

const DEFAULT_TIMEOUT_MS = 15 * 60 * 1000;
const MIN_TIMEOUT_MS = 10_000;
const MAX_TIMEOUT_MS = 2 * 60 * 60 * 1000;

const MAX_CAPTURE_BYTES = 5 * 1024 * 1024;
const FORCE_KILL_DELAY_MS = 5000;

const BACKUP_PATTERN =
  /^medorbits-db-\d{4}-\d{2}-\d{2}T.*\.dump$/;

let activeChild = null;
let interrupted = false;
let interruptionSignal = null;

const TEMP_FILES = new Set();

function messageOf(error) {
  return error instanceof Error
    ? error.message
    : 'An unexpected backup error occurred.';
}

function isInside(parent, child) {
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

function parsePositiveInteger(value, name, maximum) {
  if (!/^\d+$/.test(String(value))) {
    throw new Error(`${name} must be a positive integer.`);
  }

  const number = Number(value);

  if (
    !Number.isSafeInteger(number) ||
    number < 1 ||
    number > maximum
  ) {
    throw new Error(
      `${name} must be between 1 and ${maximum}.`
    );
  }

  return number;
}

function parseCli(argv, env = process.env) {
  const options = {
    dryRun: false,
    json: false,
    help: false,
    keep: env.BACKUP_KEEP || String(DEFAULT_KEEP),
    output: env.BACKUP_DIR || DEFAULT_BACKUP_DIR
  };

  const seen = new Set();

  for (const arg of argv) {
    if (arg === '--dry-run') {
      options.dryRun = true;
      continue;
    }

    if (arg === '--json') {
      options.json = true;
      continue;
    }

    if (arg === '--help' || arg === '-h') {
      options.help = true;
      continue;
    }

    const match = arg.match(/^--(keep|output)=(.*)$/);

    if (!match) {
      throw new Error(`Unknown argument: ${arg}`);
    }

    const [, key, value] = match;

    if (seen.has(key)) {
      throw new Error(
        `Option --${key} was provided more than once.`
      );
    }

    seen.add(key);

    if (!value.trim()) {
      throw new Error(`Option --${key} cannot be empty.`);
    }

    options[key] = value;
  }

  options.keep = parsePositiveInteger(
    options.keep,
    'Backup retention count',
    1000
  );

  return options;
}

function resolveBackupDirectory(input) {
  if (
    typeof input !== 'string' ||
    !input.trim() ||
    input.includes('\0')
  ) {
    throw new Error('Backup directory is invalid.');
  }

  const resolved = path.resolve(ROOT, input);

  if (!isInside(ROOT, resolved) || resolved === ROOT) {
    throw new Error(
      'Backup directory must be a subdirectory of the repository.'
    );
  }

  return resolved;
}

function assertNoSymlinkPath(target) {
  if (!isInside(ROOT, target)) {
    throw new Error('Backup path is outside the permitted repository root.');
  }

  const relative = path.relative(ROOT, target);
  const components = relative.split(path.sep).filter(Boolean);

  let current = ROOT;

  for (const component of components) {
    current = path.join(current, component);

    try {
      const stat = fs.lstatSync(current);

      if (stat.isSymbolicLink()) {
        throw new Error(
          `Backup path contains a symbolic link: ${
            path.relative(ROOT, current)
          }`
        );
      }
    } catch (error) {
      if (error.code === 'ENOENT') {
        continue;
      }

      throw error;
    }
  }
}

function ensureBackupDirectory(directory) {
  assertNoSymlinkPath(directory);

  fs.mkdirSync(directory, {
    recursive: true,
    mode: 0o700
  });

  assertNoSymlinkPath(directory);

  const stat = fs.lstatSync(directory);

  if (!stat.isDirectory() || stat.isSymbolicLink()) {
    throw new Error(
      'Backup destination must be a real directory.'
    );
  }

  if (process.platform !== 'win32') {
    fs.chmodSync(directory, 0o700);
  }
}

function decodeUrlPart(value, label) {
  try {
    return decodeURIComponent(value);
  } catch {
    throw new Error(
      `DATABASE_URL contains an invalid encoded ${label}.`
    );
  }
}

function parseDatabaseUrl(value) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error('DATABASE_URL is required.');
  }

  let url;

  try {
    url = new URL(value);
  } catch {
    throw new Error(
      'DATABASE_URL is not a valid connection URI.'
    );
  }

  if (!['postgres:', 'postgresql:'].includes(url.protocol)) {
    throw new Error('DATABASE_URL must use PostgreSQL.');
  }

  if (!url.hostname) {
    throw new Error(
      'DATABASE_URL must include a database hostname.'
    );
  }

  const database = decodeUrlPart(
    url.pathname.replace(/^\//, ''),
    'database name'
  );

  const username = decodeUrlPart(
    url.username,
    'username'
  );

  const password = decodeUrlPart(
    url.password,
    'password'
  );

  if (!database) {
    throw new Error(
      'DATABASE_URL must include a database name.'
    );
  }

  if (!username && password) {
    throw new Error(
      'DATABASE_URL has invalid authentication fields.'
    );
  }

  const port = url.port || '5432';

  if (
    !/^\d+$/.test(port) ||
    Number(port) < 1 ||
    Number(port) > 65535
  ) {
    throw new Error(
      'DATABASE_URL contains an invalid port.'
    );
  }

  const allowedOptions = new Set([
    'sslmode',
    'sslcert',
    'sslkey',
    'sslrootcert',
    'application_name',
    'connect_timeout',
    'target_session_attrs',
    'options'
  ]);

  const parameters = {};

  for (const [key, parameterValue] of url.searchParams.entries()) {
    if (!allowedOptions.has(key)) {
      throw new Error(
        `Unsupported DATABASE_URL query parameter "${key}".`
      );
    }

    if (Object.hasOwn(parameters, key)) {
      throw new Error(
        `Duplicate DATABASE_URL query parameter "${key}".`
      );
    }

    parameters[key] = parameterValue;
  }

  if (
    parameters.sslmode &&
    ![
      'disable',
      'allow',
      'prefer',
      'require',
      'verify-ca',
      'verify-full'
    ].includes(parameters.sslmode)
  ) {
    throw new Error(
      'DATABASE_URL contains an invalid sslmode.'
    );
  }

  if (
    parameters.connect_timeout &&
    !/^\d+$/.test(parameters.connect_timeout)
  ) {
    throw new Error(
      'DATABASE_URL contains an invalid connect_timeout.'
    );
  }

  return {
    host: url.hostname,
    port,
    database,
    username,
    password,
    parameters
  };
}

function getExecutable(name, override) {
  if (!override) {
    return name;
  }

  if (
    typeof override !== 'string' ||
    !path.isAbsolute(override)
  ) {
    throw new Error(
      `${name} must be an absolute executable path.`
    );
  }

  let stat;

  try {
    stat = fs.statSync(override);
  } catch {
    throw new Error(`${name} executable was not found.`);
  }

  if (!stat.isFile()) {
    throw new Error(`${name} must point to a file.`);
  }

  return override;
}

function escapePgPass(value) {
  return String(value)
    .replace(/\\/g, '\\\\')
    .replace(/:/g, '\\:');
}

function escapeServiceValue(value) {
  const text = String(value);

  if (/[\r\n\0]/.test(text)) {
    throw new Error(
      'A database connection setting contains invalid characters.'
    );
  }

  return `"${text
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')}"`;
}

function registerTemporaryFile(file) {
  TEMP_FILES.add(file);
  return file;
}

function removeTemporaryFile(file) {
  try {
    fs.unlinkSync(file);
  } catch (error) {
    if (error.code !== 'ENOENT') {
      return false;
    }
  }

  TEMP_FILES.delete(file);
  return true;
}

function cleanupTemporaryFiles() {
  for (const file of TEMP_FILES) {
    removeTemporaryFile(file);
  }
}

function createTemporaryCredentials(connection, randomId) {
  const prefix = path.join(
    os.tmpdir(),
    `medorbits-pg-${process.pid}-${randomId}`
  );

  const serviceConfigPath = registerTemporaryFile(
    `${prefix}.conf`
  );

  const passFilePath = registerTemporaryFile(
    `${prefix}.pass`
  );

  const serviceLines = [
    '[medorbits_backup]',
    `host=${escapeServiceValue(connection.host)}`,
    `port=${escapeServiceValue(connection.port)}`,
    `dbname=${escapeServiceValue(connection.database)}`,
    `user=${escapeServiceValue(connection.username)}`
  ];

  for (const [key, value] of Object.entries(connection.parameters)) {
    serviceLines.push(
      `${key}=${escapeServiceValue(value)}`
    );
  }

  fs.writeFileSync(
    serviceConfigPath,
    `${serviceLines.join('\n')}\n`,
    {
      encoding: 'utf8',
      flag: 'wx',
      mode: 0o600
    }
  );

  if (connection.password) {
    const passLine = [
      connection.host,
      connection.port,
      connection.database,
      connection.username,
      connection.password
    ].map(escapePgPass).join(':');

    fs.writeFileSync(
      passFilePath,
      `${passLine}\n`,
      {
        encoding: 'utf8',
        flag: 'wx',
        mode: 0o600
      }
    );
  }

  if (process.platform !== 'win32') {
    fs.chmodSync(serviceConfigPath, 0o600);

    if (connection.password) {
      fs.chmodSync(passFilePath, 0o600);
    }
  }

  return {
    serviceConfigPath,
    passFilePath
  };
}

function createChildEnvironment(env, credentials) {
  const childEnv = { ...env };

  delete childEnv.PGPASSWORD;
  delete childEnv.PGHOST;
  delete childEnv.PGPORT;
  delete childEnv.PGDATABASE;
  delete childEnv.PGUSER;
  delete childEnv.PGOPTIONS;
  delete childEnv.PGSSLMODE;
  delete childEnv.PGSSLROOTCERT;
  delete childEnv.PGSSLCERT;
  delete childEnv.PGSSLKEY;

  childEnv.PGSERVICEFILE = credentials.serviceConfigPath;
  childEnv.PGSERVICE = 'medorbits_backup';

  if (fs.existsSync(credentials.passFilePath)) {
    childEnv.PGPASSFILE = credentials.passFilePath;
  } else {
    delete childEnv.PGPASSFILE;
  }

  return childEnv;
}

function runCommand(command, args, options = {}) {
  const {
    timeoutMs = DEFAULT_TIMEOUT_MS,
    env = process.env,
    captureStdout = false
  } = options;

  return new Promise((resolve, reject) => {
    if (interrupted) {
      reject(new Error('Backup operation was interrupted.'));
      return;
    }

    let settled = false;
    let stdout = '';
    let timedOut = false;
    let outputExceeded = false;
    let forceKillTimer;

    const child = spawn(command, args, {
      cwd: ROOT,
      env,
      shell: false,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore']
    });

    activeChild = child;

    function finish(error, result) {
      if (settled) return;

      settled = true;

      clearTimeout(timeout);
      clearTimeout(forceKillTimer);

      if (activeChild === child) {
        activeChild = null;
      }

      if (error) {
        reject(error);
      } else {
        resolve(result);
      }
    }

    function terminateChild() {
      if (child.exitCode !== null || child.signalCode !== null) {
        return;
      }

      try {
        child.kill('SIGTERM');
      } catch {
        // Process may already have exited.
      }

      forceKillTimer = setTimeout(() => {
        if (child.exitCode === null && child.signalCode === null) {
          try {
            child.kill('SIGKILL');
          } catch {
            // Process may already have exited.
          }
        }
      }, FORCE_KILL_DELAY_MS);

      forceKillTimer.unref();
    }

    const timeout = setTimeout(() => {
      timedOut = true;
      terminateChild();
    }, timeoutMs);

    timeout.unref();

    child.stdout.on('data', (chunk) => {
      if (!captureStdout || settled) return;

      stdout += chunk.toString('utf8');

      if (
        Buffer.byteLength(stdout, 'utf8') > MAX_CAPTURE_BYTES
      ) {
        outputExceeded = true;
        terminateChild();
      }
    });

    child.on('error', (error) => {
      finish(
        new Error(
          `Unable to execute ${path.basename(command)}: ${messageOf(error)}`
        )
      );
    });

    child.on('close', (code, signal) => {
      if (interrupted) {
        finish(
          new Error('Backup operation was interrupted.')
        );
        return;
      }

      if (timedOut) {
        finish(
          new Error(
            `${path.basename(command)} timed out after ${timeoutMs} ms.`
          )
        );
        return;
      }

      if (outputExceeded) {
        finish(
          new Error('Command output exceeded the allowed limit.')
        );
        return;
      }

      if (code !== 0) {
        finish(
          new Error(
            `${path.basename(command)} failed ` +
            `(exit=${code}, signal=${signal || 'none'}).`
          )
        );
        return;
      }

      finish(null, { stdout, code });
    });
  });
}

function createTimestamp(date = new Date()) {
  return date.toISOString().replace(/[:.]/g, '-');
}

function listBackupFiles(directory) {
  return fs
    .readdirSync(directory, { withFileTypes: true })
    .filter((entry) => {
      return (
        entry.isFile() &&
        BACKUP_PATTERN.test(entry.name)
      );
    })
    .map((entry) => {
      const file = path.join(directory, entry.name);
      const stat = fs.lstatSync(file);

      if (stat.isSymbolicLink() || !stat.isFile()) {
        return null;
      }

      return {
        file,
        name: entry.name,
        mtimeMs: stat.mtimeMs,
        size: stat.size
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.mtimeMs - a.mtimeMs);
}

function pruneBackups(directory, keep) {
  assertNoSymlinkPath(directory);

  const backups = listBackupFiles(directory);
  const obsolete = backups.slice(keep);
  const removed = [];

  for (const backup of obsolete) {
    assertNoSymlinkPath(backup.file);

    const stat = fs.lstatSync(backup.file);

    if (stat.isSymbolicLink() || !stat.isFile()) {
      throw new Error(
        `Refusing to remove a non-regular backup: ${backup.name}`
      );
    }

    fs.unlinkSync(backup.file);
    removed.push(backup.name);
  }

  return {
    existingBackups: backups.length,
    removed
  };
}

function acquireBackupLock(directory) {
  const lockPath = path.join(directory, '.backup.lock');

  assertNoSymlinkPath(lockPath);

  let descriptor;

  try {
    descriptor = fs.openSync(
      lockPath,
      'wx',
      0o600
    );
  } catch (error) {
    if (error.code === 'EEXIST') {
      throw new Error(
        'Another backup operation is active, or a stale lock file exists. ' +
        'Inspect the lock before removing it.'
      );
    }

    throw error;
  }

  try {
    fs.writeFileSync(
      descriptor,
      JSON.stringify({
        pid: process.pid,
        startedAt: new Date().toISOString(),
        host: os.hostname()
      }) + '\n'
    );

    fs.fsyncSync(descriptor);
  } finally {
    fs.closeSync(descriptor);
  }

  return lockPath;
}

function releaseBackupLock(lockPath) {
  if (!lockPath) return;

  try {
    assertNoSymlinkPath(lockPath);

    const stat = fs.lstatSync(lockPath);

    if (stat.isFile() && !stat.isSymbolicLink()) {
      fs.unlinkSync(lockPath);
    }
  } catch {
    // Best-effort lock cleanup.
  }
}

async function backupDatabase({
  dryRun = false,
  keep = DEFAULT_KEEP,
  output = DEFAULT_BACKUP_DIR,
  env = process.env
} = {}) {
  const connection = parseDatabaseUrl(env.DATABASE_URL);

  const backupDirectory = resolveBackupDirectory(output);

  const timeoutMs = parsePositiveInteger(
    env.BACKUP_TIMEOUT_MS || DEFAULT_TIMEOUT_MS,
    'BACKUP_TIMEOUT_MS',
    MAX_TIMEOUT_MS
  );

  if (timeoutMs < MIN_TIMEOUT_MS) {
    throw new Error(
      `BACKUP_TIMEOUT_MS must be at least ${MIN_TIMEOUT_MS}.`
    );
  }

  const retention = parsePositiveInteger(
    keep,
    'Retention count',
    1000
  );

  const pgDump = getExecutable(
    'pg_dump',
    env.PG_DUMP_PATH
  );

  const pgRestore = getExecutable(
    'pg_restore',
    env.PG_RESTORE_PATH
  );

  assertNoSymlinkPath(backupDirectory);

  const timestamp = createTimestamp();
  const backupName = `medorbits-db-${timestamp}.dump`;

  const finalPath = path.join(
    backupDirectory,
    backupName
  );

  if (dryRun) {
    return {
      ok: true,
      dryRun: true,
      backupFile: path.relative(ROOT, finalPath).split(path.sep).join('/'),
      retentionCount: retention,
      message:
        'Configuration and paths validated. No backup or deletion was performed.'
    };
  }

  ensureBackupDirectory(backupDirectory);

  const randomId = crypto.randomBytes(16).toString('hex');

  const temporaryPath = path.join(
    backupDirectory,
    `.${backupName}.${process.pid}.${randomId}.tmp`
  );

  const credentialsId = crypto.randomBytes(12).toString('hex');

  let lockPath = null;
  let backupFinalized = false;

  try {
    lockPath = acquireBackupLock(backupDirectory);

    if (fs.existsSync(finalPath)) {
      throw new Error('Backup destination already exists.');
    }

    const credentials = createTemporaryCredentials(
      connection,
      credentialsId
    );

    const childEnv = createChildEnvironment(
      env,
      credentials
    );

    const dumpArgs = [
      '--format=custom',
      '--no-owner',
      '--no-acl',
      '--file',
      temporaryPath,
      '--dbname=service=medorbits_backup'
    ];

    await runCommand(pgDump, dumpArgs, {
      timeoutMs,
      env: childEnv
    });

    if (interrupted) {
      throw new Error('Backup operation was interrupted.');
    }

    assertNoSymlinkPath(temporaryPath);

    const temporaryStat = fs.lstatSync(temporaryPath);

    if (
      temporaryStat.isSymbolicLink() ||
      !temporaryStat.isFile() ||
      temporaryStat.size === 0
    ) {
      throw new Error(
        'pg_dump did not produce a valid, non-empty regular archive.'
      );
    }

    await runCommand(
      pgRestore,
      ['--list', temporaryPath],
      {
        timeoutMs: Math.min(timeoutMs, 60_000),
        captureStdout: true,
        env: childEnv
      }
    );

    if (interrupted) {
      throw new Error('Backup operation was interrupted.');
    }

    if (process.platform !== 'win32') {
      fs.chmodSync(temporaryPath, 0o600);
    }

    assertNoSymlinkPath(backupDirectory);

    if (fs.existsSync(finalPath)) {
      throw new Error('Backup destination already exists.');
    }

    fs.renameSync(temporaryPath, finalPath);
    backupFinalized = true;

    const finalStat = fs.lstatSync(finalPath);

    if (
      finalStat.isSymbolicLink() ||
      !finalStat.isFile() ||
      finalStat.size === 0
    ) {
      throw new Error(
        'Final backup failed filesystem verification.'
      );
    }

    let retentionResult = {
      existingBackups: null,
      removed: []
    };

    let retentionWarning = null;

    try {
      retentionResult = pruneBackups(
        backupDirectory,
        retention
      );
    } catch {
      retentionWarning =
        'Backup succeeded, but automatic retention cleanup failed. ' +
        'Review the backup directory manually.';
    }

    return {
      ok: true,
      dryRun: false,
      version: VERSION,
      policy: POLICY,
      backupFile: path.relative(ROOT, finalPath).split(path.sep).join('/'),
      sizeBytes: finalStat.size,
      retentionCount: retention,
      removedBackups: retentionResult.removed,
      retentionWarning,
      message: 'Backup created and archive verification passed.'
    };
  } catch (error) {
    if (!backupFinalized) {
      try {
        if (fs.existsSync(temporaryPath)) {
          assertNoSymlinkPath(temporaryPath);
          fs.unlinkSync(temporaryPath);
        }
      } catch {
        // Best-effort partial archive cleanup.
      }
    }

    throw error;
  } finally {
    cleanupTemporaryFiles();
    releaseBackupLock(lockPath);
  }
}

function printHelp() {
  console.log(`MedOrbits Global Database Backup Utility
Version: ${VERSION}
Policy: ${POLICY}

Usage:
  node scripts/backup-db.js [options]

Options:
  --dry-run          Validate configuration without writing or pruning
  --json             Print machine-readable JSON
  --keep=N           Number of backups to retain (default: 14)
  --output=PATH      Repository-relative backup directory
  -h, --help         Display this help

Required environment:
  DATABASE_URL

Optional environment:
  PG_DUMP_PATH
  PG_RESTORE_PATH
  BACKUP_DIR
  BACKUP_KEEP
  BACKUP_TIMEOUT_MS

Requirements:
  Node.js >= 22.13.0
  PostgreSQL pg_dump and pg_restore
`);
}

function handleSignal(signal) {
  if (interrupted) return;

  interrupted = true;
  interruptionSignal = signal;

  if (!activeChild) return;

  try {
    activeChild.kill('SIGTERM');
  } catch {
    // Process may already have exited.
  }
}

async function main() {
  let options;

  try {
    options = parseCli(process.argv.slice(2));
  } catch (error) {
    console.error(`[MedOrbits Backup] ${messageOf(error)}`);
    process.exitCode = 2;
    return;
  }

  if (options.help) {
    printHelp();
    return;
  }

  try {
    const result = await backupDatabase({
      dryRun: options.dryRun,
      keep: options.keep,
      output: options.output
    });

    if (options.json) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      console.log('MedOrbits Global Database Backup');
      console.log(`Version: ${VERSION}`);
      console.log(`Status: ${result.ok ? 'success' : 'failed'}`);
      console.log(`Dry run: ${result.dryRun ? 'yes' : 'no'}`);
      console.log(`Backup: ${result.backupFile}`);

      if (typeof result.sizeBytes === 'number') {
        console.log(`Size: ${result.sizeBytes} bytes`);
      }

      if (result.removedBackups?.length) {
        console.log(
          `Removed old backups: ${result.removedBackups.length}`
        );
      }

      if (result.retentionWarning) {
        console.warn(result.retentionWarning);
      }

      console.log(result.message);
    }
  } catch (error) {
    const result = {
      ok: false,
      version: VERSION,
      policy: POLICY,
      error: messageOf(error)
    };

    if (options.json) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      console.error(`[MedOrbits Backup] ${result.error}`);
    }

    process.exitCode = interrupted
      ? interruptionSignal === 'SIGINT' ? 130 : 143
      : 1;
  }
}

process.on('SIGINT', () => handleSignal('SIGINT'));
process.on('SIGTERM', () => handleSignal('SIGTERM'));

main().catch((error) => {
  console.error(`[MedOrbits Backup] ${messageOf(error)}`);
  process.exitCode = interrupted
    ? interruptionSignal === 'SIGINT' ? 130 : 143
    : 1;
});

export {
  backupDatabase,
  createTimestamp,
  isInside,
  parseCli,
  parseDatabaseUrl,
  parsePositiveInteger,
  pruneBackups,
  resolveBackupDirectory
};
