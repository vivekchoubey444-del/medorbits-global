#!/usr/bin/env node

/**
 * =============================================================================
 * MEDORBITS | NPM LOCKFILE MANAGER
 *
 * File: tools/validate-lockfiles.js
 * Version: 4.0.0
 *
 * Runtime:
 *   Node.js >= 22
 *   npm >= 10
 *
 * PURPOSE
 *   Validate and synchronize npm package manifests and lockfiles.
 *
 * CAPABILITIES
 *   - Validate package.json and package-lock.json consistency.
 *   - Support npm lockfile versions 2 and 3.
 *   - Compare package identity and dependency declarations.
 *   - Regenerate lockfiles with an explicit --write operation.
 *   - Preview synchronization with --dry-run.
 *   - Preserve original files for rollback after failed writes.
 *   - Validate regenerated lockfiles before accepting changes.
 *   - Produce machine-readable JSON reports.
 *
 * TARGETS
 *   - Root: package.json + package-lock.json (required).
 *   - API:  api/package.json + api/package-lock.json (optional).
 *
 * USAGE
 *   node tools/validate-lockfiles.js
 *   node tools/validate-lockfiles.js --strict
 *   node tools/validate-lockfiles.js --json
 *   node tools/validate-lockfiles.js --dry-run
 *
 * WRITE
 *   npm run locks:write
 *   npm run locks:write -- --strict
 *
 * SAFETY
 *   - Read-only unless --write is explicitly supplied.
 *   - Never modifies package.json.
 *   - npm lifecycle scripts are disabled during lockfile generation.
 *   - Does not run application entry points.
 *   - Does not invoke a shell.
 *   - Rejects repository paths containing symbolic links.
 *   - Uses bounded file reads and bounded process execution.
 *   - Restores original lockfiles if writing or post-validation fails.
 *
 * EXIT CODES
 *   0  All required checks passed.
 *   1  Validation failure, skipped target in strict mode, or write failure.
 *   2  Configuration, dependency, or runtime failure.
 * =============================================================================
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// =============================================================================
// 01 | IDENTITY AND CONFIGURATION
// =============================================================================

const VERSION = '4.0.0';
const TOOL_NAME = 'MedOrbits npm Lockfile Manager';

const SCRIPT_FILE = fileURLToPath(import.meta.url);
const SCRIPT_DIR = path.dirname(SCRIPT_FILE);
const ROOT = path.resolve(SCRIPT_DIR, '..');

const NODE = process.execPath;
const MIN_NODE_MAJOR = 22;
const MIN_NPM_MAJOR = 10;

const DEFAULT_TIMEOUT_MS = 300000;
const MAX_TIMEOUT_MS = 3600000;

const MAX_JSON_SIZE = 50 * 1024 * 1024;
const MAX_OUTPUT_BUFFER = 10 * 1024 * 1024;
const MAX_REPORTED_OUTPUT = 12000;

const SUPPORTED_LOCKFILE_VERSIONS = new Set([2, 3]);

const DEPENDENCY_FIELDS = Object.freeze([
  'dependencies',
  'devDependencies',
  'optionalDependencies',
  'peerDependencies'
]);

// =============================================================================
// 02 | TARGET REGISTRY
// =============================================================================

const TARGETS = Object.freeze([
  Object.freeze({
    id: 'root',
    label: 'Root',
    directory: '.',
    required: true
  }),

  Object.freeze({
    id: 'api',
    label: 'API',
    directory: 'api',
    required: false
  })
]);

// =============================================================================
// 03 | STATE
// =============================================================================

const state = {
  results: [],
  passed: 0,
  failed: 0,
  skipped: 0,
  warnings: 0,
  written: 0,
  unchanged: 0,
  dryRun: 0,
  startedAt: 0
};

let options = null;
let JSON_MODE = false;

// =============================================================================
// 04 | OUTPUT
// =============================================================================

function stdout(message = '') {
  process.stdout.write(`${message}\n`);
}

function stderr(message = '') {
  process.stderr.write(`${message}\n`);
}

function log(level, message) {
  const line = `[${level}] ${message}`;

  if (JSON_MODE) {
    stderr(line);
  } else {
    stdout(line);
  }
}

const info = (message) => log('INFO', message);
const pass = (message) => log('PASS', message);
const warn = (message) => log('WARN', message);
const fail = (message) => log('FAIL', message);

function redactOutput(value) {
  return String(value)
    .replace(
      /\b(password|passwd|secret|token|api[_-]?key|private[_-]?key|database_url)\b(\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s,;]+)/gi,
      '$1$2[REDACTED]'
    )
    .replace(
      /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi,
      'Bearer [REDACTED]'
    );
}

function safeOutput(value) {
  const text = redactOutput(value).trim();

  return text.length > MAX_REPORTED_OUTPUT
    ? `${text.slice(0, MAX_REPORTED_OUTPUT)}\n[OUTPUT TRUNCATED]`
    : text;
}

// =============================================================================
// 05 | CLI
// =============================================================================

function positiveInteger(value, name, minimum, maximum) {
  if (!/^\d+$/.test(value ?? '')) {
    throw new Error(`${name} requires a positive integer.`);
  }

  const parsed = Number(value);

  if (
    !Number.isSafeInteger(parsed) ||
    parsed < minimum ||
    parsed > maximum
  ) {
    throw new Error(
      `${name} must be between ${minimum} and ${maximum}.`
    );
  }

  return parsed;
}

function parseArguments(argv) {
  const config = {
    strict: false,
    json: false,
    write: false,
    dryRun: false,
    help: false,
    version: false,
    timeout: DEFAULT_TIMEOUT_MS
  };

  const seen = new Set();

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === '--') {
      throw new Error('Positional arguments are not supported.');
    }

    if ([
      '--strict',
      '--json',
      '--write',
      '--dry-run',
      '--help',
      '-h',
      '--version'
    ].includes(arg)) {
      const normalized = arg === '-h' ? '--help' : arg;

      if (seen.has(normalized)) {
        throw new Error(`Duplicate option: ${normalized}`);
      }

      seen.add(normalized);

      if (normalized === '--strict') config.strict = true;
      if (normalized === '--json') config.json = true;
      if (normalized === '--write') config.write = true;
      if (normalized === '--dry-run') config.dryRun = true;
      if (normalized === '--help') config.help = true;
      if (normalized === '--version') config.version = true;

      continue;
    }

    if (arg === '--timeout') {
      if (seen.has(arg)) {
        throw new Error('Duplicate --timeout option.');
      }

      seen.add(arg);

      const value = argv[++index];

      config.timeout = positiveInteger(
        value,
        '--timeout',
        1000,
        MAX_TIMEOUT_MS
      );

      continue;
    }

    throw new Error(`Unknown option: ${arg}`);
  }

  if (config.help && config.version) {
    throw new Error('--help and --version cannot be combined.');
  }

  if (config.write && config.dryRun) {
    throw new Error('--write and --dry-run cannot be combined.');
  }

  return config;
}

function printHelp() {
  stdout(`
${TOOL_NAME} v${VERSION}

USAGE
  node tools/validate-lockfiles.js [options]

VALIDATION
  --strict              Treat optional missing targets as failures.
  --json                Output a machine-readable JSON report.

WRITE OPERATIONS
  --dry-run             Preview lockfile synchronization.
  --write               Regenerate lockfiles from package.json.

RUNTIME
  --timeout <ms>        npm operation timeout (1000-3600000).
  --help, -h            Display help.
  --version             Display version.

EXAMPLES
  node tools/validate-lockfiles.js
  node tools/validate-lockfiles.js --strict
  node tools/validate-lockfiles.js --json
  node tools/validate-lockfiles.js --dry-run

  npm run locks:write
  npm run locks:write -- --strict
  npm run locks:write -- --json

TARGETS
  Root: package.json + package-lock.json
  API:  api/package.json + api/package-lock.json

WRITE BEHAVIOR
  - package.json is never intentionally modified.
  - npm lifecycle scripts are disabled.
  - Existing lockfiles are backed up in memory.
  - Failed writes are rolled back.
  - Generated lockfiles are validated before acceptance.

EXIT CODES
  0  All required checks passed.
  1  Validation or write failure.
  2  Configuration or runtime failure.
`);
}

// =============================================================================
// 06 | PATH SECURITY
// =============================================================================

function isInsideRoot(target) {
  const relative = path.relative(ROOT, target);

  return (
    relative === '' ||
    (
      relative !== '..' &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative)
    )
  );
}

function relativePath(target) {
  return path.relative(ROOT, target)
    .split(path.sep)
    .join('/') || '.';
}

function validateRoot() {
  const stat = fs.lstatSync(ROOT);

  if (stat.isSymbolicLink() || !stat.isDirectory()) {
    throw new Error('Repository root must be a real directory.');
  }

  const realRoot = fs.realpathSync(ROOT);

  if (path.resolve(realRoot) !== path.resolve(ROOT)) {
    throw new Error('Repository root resolves unexpectedly.');
  }
}

function inspectPath(target) {
  if (!isInsideRoot(target)) {
    throw new Error(`Path escapes repository root: ${target}`);
  }

  const relative = path.relative(ROOT, target);
  let current = ROOT;

  for (const component of relative.split(path.sep).filter(Boolean)) {
    current = path.join(current, component);

    let stat;

    try {
      stat = fs.lstatSync(current);
    } catch (error) {
      if (error.code === 'ENOENT') {
        return {
          exists: false,
          path: current
        };
      }

      throw new Error(
        `Cannot inspect ${relativePath(current)}: ${error.message}`
      );
    }

    if (stat.isSymbolicLink()) {
      throw new Error(
        `Symbolic link rejected: ${relativePath(current)}`
      );
    }
  }

  const realPath = fs.realpathSync(target);

  if (
    !isInsideRoot(realPath) ||
    path.resolve(realPath) !== path.resolve(target)
  ) {
    throw new Error(
      `Resolved path differs from expected path: ${relativePath(target)}`
    );
  }

  return {
    exists: true,
    path: target
  };
}

// =============================================================================
// 07 | BOUNDED FILE READING
// =============================================================================

function readBytes(file) {
  const inspection = inspectPath(file);

  if (!inspection.exists) {
    throw new Error(`File not found: ${relativePath(file)}`);
  }

  const noFollow = fs.constants.O_NOFOLLOW ?? 0;
  const descriptor = fs.openSync(
    file,
    fs.constants.O_RDONLY | noFollow
  );

  try {
    const before = fs.fstatSync(descriptor);

    if (!before.isFile()) {
      throw new Error(`Not a regular file: ${relativePath(file)}`);
    }

    if (before.size === 0) {
      throw new Error(`Empty file: ${relativePath(file)}`);
    }

    if (before.size > MAX_JSON_SIZE) {
      throw new Error(
        `File exceeds ${MAX_JSON_SIZE} byte limit: ${relativePath(file)}`
      );
    }

    const chunks = [];
    let total = 0;

    while (true) {
      const buffer = Buffer.allocUnsafe(64 * 1024);
      const bytesRead = fs.readSync(
        descriptor,
        buffer,
        0,
        buffer.length,
        null
      );

      if (bytesRead === 0) break;

      total += bytesRead;

      if (total > MAX_JSON_SIZE) {
        throw new Error(
          `File exceeded maximum size while reading: ${relativePath(file)}`
        );
      }

      chunks.push(buffer.subarray(0, bytesRead));
    }

    const after = fs.fstatSync(descriptor);

    if (
      before.dev !== after.dev ||
      before.ino !== after.ino ||
      before.size !== after.size ||
      before.mtimeMs !== after.mtimeMs
    ) {
      throw new Error(
        `File changed while being read: ${relativePath(file)}`
      );
    }

    return {
      buffer: Buffer.concat(chunks, total),
      mode: before.mode & 0o777
    };
  } finally {
    fs.closeSync(descriptor);
  }
}

function readJson(file) {
  const result = readBytes(file);

  let content;

  try {
    content = new TextDecoder('utf-8', {
      fatal: true
    }).decode(result.buffer);
  } catch {
    throw new Error(
      `Invalid UTF-8 encoding: ${relativePath(file)}`
    );
  }

  try {
    return {
      value: JSON.parse(content),
      buffer: result.buffer,
      mode: result.mode
    };
  } catch (error) {
    throw new Error(
      `${relativePath(file)}: Invalid JSON: ${error.message}`
    );
  }
}

// =============================================================================
// 08 | JSON AND MANIFEST VALIDATION
// =============================================================================

function isPlainObject(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value)
  );
}

function stable(value) {
  if (Array.isArray(value)) {
    return value.map(stable);
  }

  if (isPlainObject(value)) {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map(key => [key, stable(value[key])])
    );
  }

  return value;
}

function equalJson(left, right) {
  return JSON.stringify(stable(left ?? {})) ===
    JSON.stringify(stable(right ?? {}));
}

function validateManifestStructure(manifest, label) {
  if (!isPlainObject(manifest)) {
    throw new Error(
      `${label}: package.json must contain a JSON object.`
    );
  }

  if (
    typeof manifest.name !== 'string' ||
    !manifest.name.trim()
  ) {
    throw new Error(
      `${label}: package.json has no valid package name.`
    );
  }

  if (
    typeof manifest.version !== 'string' ||
    !manifest.version.trim()
  ) {
    throw new Error(
      `${label}: package.json has no valid version.`
    );
  }

  for (const field of DEPENDENCY_FIELDS) {
    if (
      manifest[field] !== undefined &&
      !isPlainObject(manifest[field])
    ) {
      throw new Error(
        `${label}: ${field} must be an object.`
      );
    }
  }
}

function validateLockStructure(lock, label) {
  if (!isPlainObject(lock)) {
    throw new Error(
      `${label}: package-lock.json must contain a JSON object.`
    );
  }

  if (!SUPPORTED_LOCKFILE_VERSIONS.has(lock.lockfileVersion)) {
    throw new Error(
      `${label}: unsupported lockfileVersion ${String(lock.lockfileVersion)}.`
    );
  }

  if (!isPlainObject(lock.packages)) {
    throw new Error(
      `${label}: lockfile is missing packages metadata.`
    );
  }

  const lockRoot = lock.packages[''];

  if (!isPlainObject(lockRoot)) {
    throw new Error(
      `${label}: lockfile is missing packages[""] metadata.`
    );
  }

  if (
    typeof lock.name !== 'string' ||
    typeof lock.version !== 'string' ||
    typeof lockRoot.name !== 'string' ||
    typeof lockRoot.version !== 'string'
  ) {
    throw new Error(
      `${label}: lockfile root name or version metadata is missing.`
    );
  }

  return lockRoot;
}

function validateConsistency(manifest, lock, label) {
  validateManifestStructure(manifest, label);

  const lockRoot = validateLockStructure(lock, label);

  for (const location of [
    ['lockfile', lock],
    ['lockfile root', lockRoot]
  ]) {
    if (
      location[1].name !== manifest.name ||
      location[1].version !== manifest.version
    ) {
      throw new Error(
        `${label}: package name or version differs in ${location[0]} metadata.`
      );
    }
  }

  for (const field of DEPENDENCY_FIELDS) {
    if (!equalJson(manifest[field], lockRoot[field])) {
      throw new Error(
        `${label}: ${field} differs between package.json and package-lock.json.`
      );
    }
  }

  return {
    lockfileVersion: lock.lockfileVersion,
    name: manifest.name,
    version: manifest.version
  };
}

// =============================================================================
// 09 | NPM CLI DISCOVERY
// =============================================================================

function getNpmCli() {
  const npmExecPath = process.env.npm_execpath;

  if (!npmExecPath) {
    throw new Error(
      'Write mode requires npm_execpath. Run the command through an npm script, ' +
      'for example: npm run locks:write.'
    );
  }

  const resolved = path.resolve(npmExecPath);

  let stat;

  try {
    stat = fs.statSync(resolved);
  } catch {
    throw new Error(
      `Cannot locate npm CLI from npm_execpath: ${npmExecPath}`
    );
  }

  if (!stat.isFile()) {
    throw new Error('npm_execpath does not point to a regular file.');
  }

  return resolved;
}

function validateNpmRuntime() {
  const npmVersion = process.env.npm_config_user_agent || '';

  const match = npmVersion.match(/npm\/(\d+)\./);

  if (match && Number(match[1]) < MIN_NPM_MAJOR) {
    throw new Error(
      `npm >= ${MIN_NPM_MAJOR} is required. Detected: ${match[0]}`
    );
  }

  if (!match) {
    warn(
      'npm version could not be confirmed from the current process environment.'
    );
  }
}

// =============================================================================
// 10 | LOCKFILE VALIDATION
// =============================================================================

function validateTarget(target) {
  const directory = path.resolve(ROOT, target.directory);

  if (!isInsideRoot(directory)) {
    throw new Error(
      `${target.label}: target escapes repository root.`
    );
  }

  const directoryInspection = inspectPath(directory);

  if (!directoryInspection.exists) {
    if (target.required) {
      throw new Error(
        `${target.label}: required directory does not exist.`
      );
    }

    return {
      status: 'SKIP',
      target: target.id,
      message: 'Optional directory not found.'
    };
  }

  const directoryStat = fs.lstatSync(directory);

  if (!directoryStat.isDirectory()) {
    throw new Error(
      `${target.label}: target is not a directory.`
    );
  }

  const manifestPath = path.join(directory, 'package.json');
  const lockPath = path.join(directory, 'package-lock.json');

  const manifestExists = inspectPath(manifestPath).exists;
  const lockExists = inspectPath(lockPath).exists;

  if (!manifestExists && !lockExists) {
    if (target.required) {
      throw new Error(
        `${target.label}: package.json and package-lock.json are missing.`
      );
    }

    return {
      status: 'SKIP',
      target: target.id,
      message: 'Optional package files not found.'
    };
  }

  if (!manifestExists) {
    throw new Error(
      `${target.label}: package.json is missing.`
    );
  }

  if (!lockExists) {
    throw new Error(
      `${target.label}: package-lock.json is missing.`
    );
  }

  const manifest = readJson(manifestPath).value;
  const lock = readJson(lockPath).value;

  const metadata = validateConsistency(
    manifest,
    lock,
    target.label
  );

  return {
    status: 'PASS',
    target: target.id,
    message: 'Manifest and lockfile are consistent.',
    ...metadata
  };
}

// =============================================================================
// 11 | SAFE RESTORE
// =============================================================================

function atomicRestore(file, original) {
  if (original === null) {
    try {
      fs.unlinkSync(file);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }

    return;
  }

  const directory = path.dirname(file);

  const temporary = path.join(
    directory,
    `.medorbits-restore-${process.pid}-${Date.now()}.tmp`
  );

  try {
    fs.writeFileSync(
      temporary,
      original.buffer,
      {
        flag: 'wx',
        mode: original.mode
      }
    );

    fs.renameSync(temporary, file);
  } finally {
    try {
      fs.unlinkSync(temporary);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
}

function captureOriginal(file) {
  const inspection = inspectPath(file);

  if (!inspection.exists) return null;

  const result = readBytes(file);

  return {
    buffer: result.buffer,
    mode: result.mode
  };
}

// =============================================================================
// 12 | LOCKFILE WRITE OPERATION
// =============================================================================

function runNpmLockfileGeneration(directory, npmCli) {
  const result = spawnSync(
    NODE,
    [
      npmCli,
      'install',
      '--package-lock-only',
      '--ignore-scripts',
      '--no-audit',
      '--no-fund',
      '--no-progress'
    ],
    {
      cwd: directory,
      shell: false,
      windowsHide: true,
      encoding: 'buffer',
      timeout: options.timeout,
      maxBuffer: MAX_OUTPUT_BUFFER,
      stdio: [
        'ignore',
        'pipe',
        'pipe'
      ],
      env: {
        ...process.env,
        npm_config_ignore_scripts: 'true',
        npm_config_audit: 'false',
        npm_config_fund: 'false',
        npm_config_progress: 'false'
      }
    }
  );

  const stdoutText = Buffer.isBuffer(result.stdout)
    ? result.stdout.toString('utf8')
    : '';

  const stderrText = Buffer.isBuffer(result.stderr)
    ? result.stderr.toString('utf8')
    : '';

  const output = safeOutput(
    [stdoutText, stderrText]
      .filter(Boolean)
      .join('\n')
  );

  if (result.error) {
    if (result.error.code === 'ETIMEDOUT') {
      throw new Error(
        `npm lockfile generation timed out after ${options.timeout} ms.\n${output}`
      );
    }

    throw new Error(
      `npm execution failed: ${result.error.message}\n${output}`
    );
  }

  if (result.signal) {
    throw new Error(
      `npm terminated by signal ${result.signal}.\n${output}`
    );
  }

  if (result.status !== 0) {
    throw new Error(
      `npm exited with code ${result.status}.\n${output}`
    );
  }

  return output;
}

function writeTarget(target, npmCli) {
  const directory = path.resolve(ROOT, target.directory);

  const manifestPath = path.join(directory, 'package.json');
  const lockPath = path.join(directory, 'package-lock.json');

  const manifestOriginal = readJson(manifestPath);

  validateManifestStructure(
    manifestOriginal.value,
    target.label
  );

  const originalManifestBytes = manifestOriginal.buffer;

  const originalLock = captureOriginal(lockPath);

  info(`${target.label}: generating package-lock.json.`);

  try {
    const npmOutput = runNpmLockfileGeneration(
      directory,
      npmCli
    );

    // package.json is protected against unintended modification.
    const currentManifest = readBytes(manifestPath);

    if (!currentManifest.buffer.equals(originalManifestBytes)) {
      atomicRestore(manifestPath, {
        buffer: originalManifestBytes,
        mode: manifestOriginal.mode
      });

      throw new Error(
        `${target.label}: npm modified package.json; original manifest restored.`
      );
    }

    // Verify the newly generated lockfile.
    const validation = validateTarget(target);

    if (validation.status !== 'PASS') {
      throw new Error(
        `${target.label}: generated lockfile did not pass validation.`
      );
    }

    return {
      status: 'PASS',
      target: target.id,
      operation: originalLock ? 'updated' : 'created',
      message: validation.message,
      lockfileVersion: validation.lockfileVersion,
      name: validation.name,
      version: validation.version,
      npmOutput
    };
  } catch (error) {
    try {
      atomicRestore(lockPath, originalLock);
    } catch (restoreError) {
      throw new Error(
        `${target.label}: write failed and rollback also failed. ` +
        `Write error: ${error.message}. ` +
        `Rollback error: ${restoreError.message}. ` +
        'Inspect the lockfile manually before proceeding.'
      );
    }

    throw error;
  }
}

// =============================================================================
// 13 | TARGET PROCESSING
// =============================================================================

function processTarget(target, npmCli) {
  try {
    if (options.write) {
      return writeTarget(target, npmCli);
    }

    if (options.dryRun) {
      const validation = validateTarget(target);

      if (validation.status === 'SKIP') {
        return validation;
      }

      return {
        ...validation,
        operation: 'preview',
        message: (
          'Existing lockfile inspected. No files were modified.'
        )
      };
    }

    return validateTarget(target);
  } catch (error) {
    return {
      status: 'FAIL',
      target: target.id,
      message: error.message
    };
  }
}

// =============================================================================
// 14 | REPORT MODEL
// =============================================================================

function buildReport() {
  const durationMs = Number(
    (Number(process.hrtime.bigint() - state.startedAt) / 1e6)
      .toFixed(2)
  );

  const exitCode = (
    state.failed > 0 ||
    (options.strict && state.skipped > 0)
  ) ? 1 : 0;

  return {
    tool: TOOL_NAME,
    version: VERSION,
    status: exitCode === 0 ? 'passed' : 'failed',
    repository: ROOT,
    node: process.version,
    mode: options.write
      ? 'write'
      : options.dryRun
        ? 'dry-run'
        : 'validate',
    strict: options.strict,

    summary: {
      passed: state.passed,
      failed: state.failed,
      skipped: state.skipped,
      warnings: state.warnings,
      written: state.written,
      unchanged: state.unchanged,
      dryRun: state.dryRun,
      total: state.results.length,
      durationMs
    },

    results: state.results,

    exitCode,

    note: (
      'Lockfile consistency does not guarantee dependency security, ' +
      'runtime compatibility, or successful package publication.'
    )
  };
}

function recordResult(result) {
  state.results.push(result);

  if (result.status === 'PASS') {
    state.passed++;

    if (result.operation === 'created' || result.operation === 'updated') {
      state.written++;
    } else if (result.operation === 'preview') {
      state.dryRun++;
    } else {
      state.unchanged++;
    }

    pass(`${result.target}: ${result.message}`);
    return;
  }

  if (result.status === 'SKIP') {
    state.skipped++;
    state.warnings++;

    warn(`${result.target}: ${result.message}`);
    return;
  }

  state.failed++;
  fail(`${result.target}: ${result.message}`);
}

function printReport(report) {
  if (JSON_MODE) {
    stdout(JSON.stringify(report, null, 2));
    return;
  }

  stdout('');
  stdout('============================================================');
  stdout(' MEDORBITS LOCKFILE MANAGEMENT SUMMARY');
  stdout('============================================================');

  stdout(`Repository: ${report.repository}`);
  stdout(`Version:    ${report.version}`);
  stdout(`Node:       ${report.node}`);
  stdout(`Mode:       ${report.mode}`);
  stdout(`Passed:     ${report.summary.passed}`);
  stdout(`Failed:     ${report.summary.failed}`);
  stdout(`Skipped:    ${report.summary.skipped}`);
  stdout(`Written:    ${report.summary.written}`);
  stdout(`Unchanged:  ${report.summary.unchanged}`);
  stdout(`Previews:   ${report.summary.dryRun}`);
  stdout(
    `Duration:   ${(report.summary.durationMs / 1000).toFixed(2)} seconds`
  );

  stdout('============================================================');

  if (report.exitCode !== 0) {
    fail('LOCKFILE MANAGEMENT FAILED.');
  } else {
    pass('ALL CONFIGURED LOCKFILE OPERATIONS COMPLETED.');
  }

  stdout(report.note);
}

// =============================================================================
// 15 | MAIN
// =============================================================================

function main() {
  options = parseArguments(process.argv.slice(2));
  JSON_MODE = options.json;

  if (options.help) {
    printHelp();
    return 0;
  }

  if (options.version) {
    stdout(`${TOOL_NAME} v${VERSION}`);
    return 0;
  }

  validateRoot();

  const nodeMajor = Number(process.versions.node.split('.')[0]);

  if (nodeMajor < 22) {
    throw new Error(
      `Node.js >= 22 is required. Current version: ${process.version}.`
    );
  }

  let npmCli = null;

  if (options.write) {
    validateNpmRuntime();
    npmCli = getNpmCli();
  }

  state.startedAt = process.hrtime.bigint();

  if (!JSON_MODE) {
    stdout('============================================================');
    stdout(' MEDORBITS NPM LOCKFILE MANAGER');
    stdout('============================================================');
    stdout(`Repository: ${ROOT}`);
    stdout(`Version:    ${VERSION}`);
    stdout(`Node:       ${process.version}`);
    stdout(
      `Mode:       ${options.write ? 'WRITE' : options.dryRun ? 'DRY RUN' : 'VALIDATE'}`
    );
    stdout(`Strict:     ${options.strict ? 'enabled' : 'disabled'}`);
    stdout('============================================================');
  }

  for (const target of TARGETS) {
    info(`${target.label}: processing target.`);

    const result = processTarget(target, npmCli);
    recordResult(result);
  }

  const report = buildReport();

  printReport(report);

  return report.exitCode;
}

// =============================================================================
// 16 | ERROR HANDLING
// =============================================================================

try {
  process.exitCode = main();
} catch (error) {
  if (process.argv.includes('--json')) {
    process.stdout.write(
      `${JSON.stringify({
        tool: TOOL_NAME,
        version: VERSION,
        status: 'error',
        error: error.message || String(error),
        exitCode: 2
      }, null, 2)}\n`
    );
  } else {
    process.stderr.write(
      `[FATAL] ${error.stack || error.message || String(error)}\n`
    );
  }

  process.exitCode = 2;
}
