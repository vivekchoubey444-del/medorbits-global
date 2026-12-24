#!/usr/bin/env node
'use strict';

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 *
 * Component : Local Agent Core Runtime
 * File      : index.js
 * Version   : 5.0.0
 * Project   : 4.3.0
 * Policy    : MO-AGENT-RUNTIME-005
 *
 * Runtime:
 *   Node.js >= 22.19.0
 *
 * Dependencies:
 *   Node.js built-in modules only.
 *
 * Responsibilities:
 *   - Runtime and environment validation
 *   - Private filesystem initialization
 *   - Exclusive PID and lock ownership
 *   - Atomic process registration
 *   - Loopback-only HTTP server
 *   - Health, readiness and status endpoints
 *   - Structured JSONL operational and error logging
 *   - Bounded log rotation
 *   - Sensitive-value redaction
 *   - Request limits and rate limiting
 *   - Optional bearer authentication
 *   - Graceful shutdown
 *   - Fail-closed startup and cleanup
 *
 * Runtime storage:
 *   .medorbits-local-agent/runtime/
 *   .medorbits-local-agent/logs/
 *
 * =============================================================================
 */

const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const os = require('node:os');
const crypto = require('node:crypto');
const process = require('node:process');
const net = require('node:net');

// =============================================================================
// 01. APPLICATION IDENTITY
// =============================================================================

const APP = Object.freeze({
  name: 'MedOrbits Local Agent',
  service: 'medorbits-local-agent',
  version: '5.0.0',
  projectVersion: '4.3.0',
  minimumNodeVersion: '22.19.0',
});

const EXIT_CODES = Object.freeze({
  SUCCESS: 0,
  GENERAL_ERROR: 1,
  CONFIGURATION_ERROR: 2,
  SERVER_ERROR: 3,
  LOCK_ERROR: 4,
  SECURITY_ERROR: 5,
});

const LEVELS = Object.freeze({
  DEBUG: 10,
  INFO: 20,
  WARN: 30,
  ERROR: 40,
  FATAL: 50,
});

const DEFAULT_HOST = '127.0.0.1';
const DEFAULT_PORT = 4317;

const MAX_LOG_LINE_BYTES = 65536;
const MAX_RATE_LIMIT_ENTRIES = 10000;
const MAX_REQUEST_ID_LENGTH = 128;
const MAX_REQUEST_BODY_BYTES = 65536;

const SENSITIVE_KEY_PATTERN =
  /password|passwd|secret|token|authorization|credential|api.?key|private.?key|cookie|session.?id|encryption.?key/i;

const SECRET_VALUE_PATTERNS = [
  /\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi,
  /\bBasic\s+[A-Za-z0-9+/=]+/gi,
  /\b(api[_-]?key|access[_-]?token|refresh[_-]?token)\s*[:=]\s*["']?[^"' \t,;]+/gi,
];

// =============================================================================
// 02. CANONICAL DIRECTORY RESOLUTION
// =============================================================================

// Canonical deployment:
//   REPOSITORY_ROOT/index.js
//   REPOSITORY_ROOT/.medorbits-local-agent/
//
// Backward-compatible deployment:
//   REPOSITORY_ROOT/.medorbits-local-agent/index.js

const RUNNING_FROM_RUNTIME_DIRECTORY =
  path.basename(__dirname) === '.medorbits-local-agent';

const PROJECT_ROOT = RUNNING_FROM_RUNTIME_DIRECTORY
  ? path.resolve(__dirname, '..')
  : path.resolve(__dirname);

const BASE_DIR = RUNNING_FROM_RUNTIME_DIRECTORY
  ? path.resolve(__dirname)
  : path.join(PROJECT_ROOT, '.medorbits-local-agent');

const RUNTIME_DIR = path.join(BASE_DIR, 'runtime');
const LOG_DIR = path.join(BASE_DIR, 'logs');

const PID_FILE = path.join(RUNTIME_DIR, 'agent.pid');
const LOCK_FILE = path.join(RUNTIME_DIR, 'agent.lock');

const AGENT_LOG = path.join(LOG_DIR, 'agent.log');
const ERROR_LOG = path.join(LOG_DIR, 'error.log');

const CONFIG_ROOT = path.join(
  PROJECT_ROOT,
  'config',
  'local_agent'
);

// =============================================================================
// 03. APPLICATION STATE
// =============================================================================

const state = {
  instanceId: crypto.randomUUID(),

  initialized: false,
  ready: false,
  shuttingDown: false,
  fatalError: false,

  startedAt: null,
  startedAtMs: null,

  server: null,

  lockOwned: false,
  lockFd: null,
  lockIdentity: null,

  pidOwned: false,
  pidIdentity: null,

  configuration: null,

  requestCount: 0,
  activeRequests: 0,
  rejectedRequests: 0,
  lastRequestAt: null,

  rateLimitBuckets: new Map(),

  shutdownPromise: null,
  shutdownReason: null,

  logWriteFailureReported: false,
};

let startupComplete = false;

// =============================================================================
// 04. ENVIRONMENT PARSING
// =============================================================================

function getString(name, fallback) {
  const value = process.env[name];

  if (value === undefined || value.trim() === '') {
    return fallback;
  }

  return value.trim();
}

function getBoolean(name, fallback) {
  const value = process.env[name];

  if (value === undefined || value.trim() === '') {
    return fallback;
  }

  const normalized = value.trim().toLowerCase();

  if (['true', '1', 'yes'].includes(normalized)) {
    return true;
  }

  if (['false', '0', 'no'].includes(normalized)) {
    return false;
  }

  throw new Error(`Invalid boolean configuration: ${name}`);
}

function getInteger(name, fallback, minimum, maximum) {
  const raw = process.env[name];

  if (raw === undefined || raw.trim() === '') {
    return fallback;
  }

  if (!/^(0|[1-9]\d*)$/.test(raw.trim())) {
    throw new Error(`Invalid integer configuration: ${name}`);
  }

  const value = Number(raw);

  if (
    !Number.isSafeInteger(value) ||
    value < minimum ||
    value > maximum
  ) {
    throw new Error(`Configuration out of range: ${name}`);
  }

  return value;
}

function getEnum(name, fallback, allowed) {
  const value = getString(name, fallback);

  if (!allowed.includes(value)) {
    throw new Error(`Invalid configuration value: ${name}`);
  }

  return value;
}

// =============================================================================
// 05. CONFIGURATION
// =============================================================================

function loadConfiguration() {
  const environment = getEnum(
    'NODE_ENV',
    'production',
    ['development', 'test', 'production']
  );

  const host = getString(
    'MEDORBITS_AGENT_HOST',
    DEFAULT_HOST
  );

  // Supports the canonical environment variable and the older alias.
  const port = getInteger(
    'MEDORBITS_AGENT_PORT',
    getInteger(
      'MEDORBITS_AGENT_NODE_PORT',
      DEFAULT_PORT,
      1,
      65535
    ),
    1,
    65535
  );

  const requestTimeout = getInteger(
    'MEDORBITS_AGENT_REQUEST_TIMEOUT_MS',
    30000,
    1000,
    120000
  );

  const headersTimeout = getInteger(
    'MEDORBITS_AGENT_HEADERS_TIMEOUT_MS',
    10000,
    1000,
    120000
  );

  const keepAliveTimeout = getInteger(
    'MEDORBITS_AGENT_KEEPALIVE_TIMEOUT_MS',
    5000,
    1000,
    60000
  );

  const shutdownTimeout = getInteger(
    'MEDORBITS_AGENT_SHUTDOWN_TIMEOUT_MS',
    15000,
    1000,
    120000
  );

  const maxRequestsPerSocket = getInteger(
    'MEDORBITS_AGENT_MAX_REQUESTS',
    1000,
    1,
    10000
  );

  const maxHeaderSize = getInteger(
    'MEDORBITS_AGENT_MAX_HEADER_SIZE_BYTES',
    16384,
    1024,
    65536
  );

  const maxLogSize = getInteger(
    'MEDORBITS_AGENT_LOG_MAX_SIZE_BYTES',
    10485760,
    1024,
    104857600
  );

  const maxLogArchives = getInteger(
    'MEDORBITS_AGENT_LOG_MAX_FILES',
    10,
    1,
    20
  );

  const rateLimitEnabled = getBoolean(
    'MEDORBITS_AGENT_ENABLE_RATE_LIMIT',
    true
  );

  const rateLimitWindow = getInteger(
    'MEDORBITS_AGENT_RATE_LIMIT_WINDOW_MS',
    60000,
    1000,
    3600000
  );

  const rateLimitMaximum = getInteger(
    'MEDORBITS_AGENT_RATE_LIMIT_MAX_REQUESTS',
    120,
    1,
    10000
  );

  const maxConcurrentRequests = getInteger(
    'MEDORBITS_AGENT_MAX_CONCURRENT_REQUESTS',
    50,
    1,
    1000
  );

  const logLevel = getEnum(
    'MEDORBITS_AGENT_LOG_LEVEL',
    'info',
    ['debug', 'info', 'warn', 'error', 'fatal']
  ).toUpperCase();

  const gracefulShutdown = getBoolean(
    'MEDORBITS_AGENT_ENABLE_GRACEFUL_SHUTDOWN',
    true
  );

  const allowRemoteConnections = getBoolean(
    'MEDORBITS_AGENT_ALLOW_REMOTE_CONNECTIONS',
    false
  );

  const requireLocalhost = getBoolean(
    'MEDORBITS_AGENT_REQUIRE_LOCALHOST',
    true
  );

  const trustProxy = getBoolean(
    'MEDORBITS_AGENT_TRUST_PROXY',
    false
  );

  const enableCors = getBoolean(
    'MEDORBITS_AGENT_ENABLE_CORS',
    false
  );

  const authenticationEnabled = getBoolean(
    'MEDORBITS_AGENT_ENABLE_AUTHENTICATION',
    false
  );

  const authToken = getString(
    'MEDORBITS_AGENT_AUTH_TOKEN',
    ''
  );

  if (allowRemoteConnections || !requireLocalhost) {
    throw new Error(
      'Remote access is unsupported by this local-only agent.'
    );
  }

  if (trustProxy) {
    throw new Error(
      'Proxy trust is disabled.'
    );
  }

  if (enableCors) {
    throw new Error(
      'CORS is disabled for this local service.'
    );
  }

  if (
    authenticationEnabled &&
    Buffer.byteLength(authToken, 'utf8') < 32
  ) {
    throw new Error(
      'Authentication requires a securely provisioned token ' +
      'of at least 32 bytes.'
    );
  }

  if (
    host !== '127.0.0.1' &&
    host !== '::1'
  ) {
    throw new Error(
      'Only explicit IPv4 or IPv6 loopback binding is supported.'
    );
  }

  if (net.isIP(host) === 0) {
    throw new Error('Invalid loopback bind address.');
  }

  if (headersTimeout > requestTimeout) {
    throw new Error(
      'Headers timeout must not exceed request timeout.'
    );
  }

  if (keepAliveTimeout >= headersTimeout) {
    throw new Error(
      'Keep-alive timeout must be less than headers timeout.'
    );
  }

  return Object.freeze({
    environment,
    host,
    port,

    requestTimeout,
    headersTimeout,
    keepAliveTimeout,
    shutdownTimeout,

    maxRequestsPerSocket,
    maxHeaderSize,
    maxConcurrentRequests,

    maxLogSize,
    maxLogArchives,
    logLevel,

    gracefulShutdown,

    rateLimitEnabled,
    rateLimitWindow,
    rateLimitMaximum,

    authenticationEnabled,
    authToken,
  });
}

// =============================================================================
// 06. FILESYSTEM SECURITY
// =============================================================================

function assertNotSymlink(target, label) {
  try {
    const stat = fs.lstatSync(target);

    if (stat.isSymbolicLink()) {
      throw new Error(`${label} must not be a symbolic link.`);
    }
  } catch (error) {
    if (error.code === 'ENOENT') {
      return;
    }

    throw error;
  }
}

function assertRegularFile(target, label) {
  assertNotSymlink(target, label);

  const stat = fs.lstatSync(target);

  if (!stat.isFile()) {
    throw new Error(`${label} must be a regular file.`);
  }
}

function ensurePrivateDirectory(target) {
  assertNotSymlink(target, 'Runtime directory');

  fs.mkdirSync(target, {
    recursive: true,
    mode: 0o700,
  });

  assertNotSymlink(target, 'Runtime directory');

  const stat = fs.lstatSync(target);

  if (!stat.isDirectory()) {
    throw new Error('Runtime path is not a directory.');
  }

  if (process.platform !== 'win32') {
    fs.chmodSync(target, 0o700);
  }
}

function ensurePrivateLogFile(target) {
  assertNotSymlink(target, 'Log file');

  if (!fs.existsSync(target)) {
    const fd = fs.openSync(target, 'wx', 0o600);
    fs.closeSync(fd);
  }

  assertRegularFile(target, 'Log file');

  if (process.platform !== 'win32') {
    fs.chmodSync(target, 0o600);
  }
}

function initializeDirectories() {
  assertNotSymlink(BASE_DIR, 'Agent runtime root');

  ensurePrivateDirectory(RUNTIME_DIR);
  ensurePrivateDirectory(LOG_DIR);

  ensurePrivateLogFile(AGENT_LOG);
  ensurePrivateLogFile(ERROR_LOG);

  assertNotSymlink(PID_FILE, 'PID file');
  assertNotSymlink(LOCK_FILE, 'Lock file');
}

// =============================================================================
// 07. REDACTION
// =============================================================================

function redactString(value) {
  let output = String(value);

  for (const pattern of SECRET_VALUE_PATTERNS) {
    output = output.replace(pattern, '[REDACTED]');
  }

  return output;
}

function sanitize(value, depth = 0, seen = new WeakSet()) {
  if (depth > 7) {
    return '[MAX_DEPTH]';
  }

  if (value instanceof Error) {
    return {
      name: value.name,
      message: redactString(value.message),
      code: value.code || undefined,
    };
  }

  if (
    value === null ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    return value;
  }

  if (typeof value === 'string') {
    return redactString(value);
  }

  if (typeof value === 'bigint') {
    return value.toString();
  }

  if (typeof value === 'undefined') {
    return undefined;
  }

  if (typeof value !== 'object') {
    return String(value);
  }

  if (seen.has(value)) {
    return '[CIRCULAR]';
  }

  seen.add(value);

  if (Array.isArray(value)) {
    return value
      .slice(0, 100)
      .map((item) => sanitize(item, depth + 1, seen));
  }

  const output = {};

  for (const [key, item] of Object.entries(value).slice(0, 100)) {
    output[key] = SENSITIVE_KEY_PATTERN.test(key)
      ? '[REDACTED]'
      : sanitize(item, depth + 1, seen);
  }

  return output;
}

// =============================================================================
// 08. LOG ROTATION
// =============================================================================

function rotateLog(file) {
  const configuration = state.configuration;

  if (!configuration) {
    return;
  }

  assertRegularFile(file, 'Log file');

  if (fs.statSync(file).size < configuration.maxLogSize) {
    return;
  }

  for (
    let index = configuration.maxLogArchives;
    index >= 1;
    index--
  ) {
    const source = index === 1
      ? file
      : `${file}.${index - 1}`;

    const destination = `${file}.${index}`;

    if (!fs.existsSync(source)) {
      continue;
    }

    assertRegularFile(source, 'Log archive');

    if (fs.existsSync(destination)) {
      assertRegularFile(destination, 'Log archive');
      fs.unlinkSync(destination);
    }

    fs.renameSync(source, destination);
  }

  const fd = fs.openSync(file, 'wx', 0o600);
  fs.closeSync(fd);
}

// =============================================================================
// 09. STRUCTURED LOGGING
// =============================================================================

function writeLog(level, event, message, metadata = {}) {
  const numericLevel = LEVELS[level];

  if (!numericLevel) {
    return;
  }

  const minimumLevel = state.configuration
    ? LEVELS[state.configuration.logLevel]
    : LEVELS.INFO;

  if (numericLevel < minimumLevel) {
    return;
  }

  const record = {
    timestamp: new Date().toISOString(),
    level,
    service: APP.service,
    version: APP.version,
    projectVersion: APP.projectVersion,
    instanceId: state.instanceId,
    pid: process.pid,
    event,
    message: redactString(message),
    metadata: sanitize(metadata),
  };

  let line;

  try {
    line = `${JSON.stringify(record)}\n`;
  } catch {
    line = JSON.stringify({
      timestamp: new Date().toISOString(),
      level: 'ERROR',
      event: 'LOG_SERIALIZATION_FAILURE',
      message: 'Unable to serialize log record.',
    }) + '\n';
  }

  if (Buffer.byteLength(line) > MAX_LOG_LINE_BYTES) {
    line = JSON.stringify({
      timestamp: new Date().toISOString(),
      level,
      event,
      message: 'Log record exceeded size limit.',
      instanceId: state.instanceId,
      pid: process.pid,
    }) + '\n';
  }

  const destination = numericLevel >= LEVELS.ERROR
    ? ERROR_LOG
    : AGENT_LOG;

  try {
    assertRegularFile(destination, 'Log file');
    rotateLog(destination);

    fs.appendFileSync(destination, line, {
      encoding: 'utf8',
      mode: 0o600,
    });

    if (numericLevel >= LEVELS.ERROR) {
      process.stderr.write(line);
    } else {
      process.stdout.write(line);
    }
  } catch (error) {
    if (!state.logWriteFailureReported) {
      state.logWriteFailureReported = true;

      process.stderr.write(
        `[MEDORBITS_LOG_FAILURE] ${redactString(error.message)}\n`
      );
    }
  }
}

const logger = Object.freeze({
  debug(event, message, metadata = {}) {
    writeLog('DEBUG', event, message, metadata);
  },
  info(event, message, metadata = {}) {
    writeLog('INFO', event, message, metadata);
  },
  warn(event, message, metadata = {}) {
    writeLog('WARN', event, message, metadata);
  },
  error(event, message, metadata = {}) {
    writeLog('ERROR', event, message, metadata);
  },
  fatal(event, message, metadata = {}) {
    writeLog('FATAL', event, message, metadata);
  },
});

// =============================================================================
// 10. RUNTIME VALIDATION
// =============================================================================

function compareVersions(left, right) {
  const a = left.split('.').map(Number);
  const b = right.split('.').map(Number);

  for (let index = 0; index < 3; index++) {
    if (a[index] > b[index]) return 1;
    if (a[index] < b[index]) return -1;
  }

  return 0;
}

function validateRuntime() {
  if (
    compareVersions(
      process.versions.node,
      APP.minimumNodeVersion
    ) < 0
  ) {
    throw new Error(
      `Node.js >= ${APP.minimumNodeVersion} required.`
    );
  }

  if (!['linux', 'darwin', 'win32'].includes(process.platform)) {
    throw new Error(
      `Unsupported operating system: ${process.platform}`
    );
  }

  if (process.getuid && process.getuid() === 0) {
    throw new Error(
      'Running the local agent as root is not permitted.'
    );
  }
}

// =============================================================================
// 11. PROCESS IDENTITY
// =============================================================================

function isProcessAlive(pid) {
  if (!Number.isSafeInteger(pid) || pid <= 0) {
    return false;
  }

  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    if (error.code === 'EPERM') return true;
    if (error.code === 'ESRCH') return false;
    throw error;
  }
}

// =============================================================================
// 12. FILE IDENTITY
// =============================================================================

function getFileIdentity(target) {
  const stat = fs.lstatSync(target);

  if (!stat.isFile() || stat.isSymbolicLink()) {
    throw new Error('Unsafe process registration file.');
  }

  return {
    dev: stat.dev,
    ino: stat.ino,
  };
}

function identityMatches(target, identity) {
  if (!identity) {
    return false;
  }

  try {
    const current = getFileIdentity(target);

    return (
      current.dev === identity.dev &&
      current.ino === identity.ino
    );
  } catch {
    return false;
  }
}

// =============================================================================
// 13. LOCK MANAGEMENT
// =============================================================================

function readLockFile() {
  try {
    assertRegularFile(LOCK_FILE, 'Lock file');

    const lock = JSON.parse(
      fs.readFileSync(LOCK_FILE, 'utf8')
    );

    if (
      !lock ||
      lock.service !== APP.service ||
      !Number.isSafeInteger(lock.pid) ||
      lock.pid <= 0 ||
      typeof lock.instanceId !== 'string'
    ) {
      return null;
    }

    return lock;
  } catch {
    return null;
  }
}

function verifyLockOwnership() {
  if (!state.lockOwned || state.lockFd === null) {
    throw new Error('Agent does not own the lock.');
  }

  if (!identityMatches(LOCK_FILE, state.lockIdentity)) {
    throw new Error('Lock file identity changed.');
  }

  const lock = readLockFile();

  if (
    !lock ||
    lock.pid !== process.pid ||
    lock.instanceId !== state.instanceId
  ) {
    throw new Error('Lock ownership verification failed.');
  }

  return lock;
}

function acquireLock() {
  assertNotSymlink(LOCK_FILE, 'Lock file');

  const lock = {
    service: APP.service,
    version: APP.version,
    pid: process.pid,
    instanceId: state.instanceId,
    hostname: os.hostname(),
    startedAt: new Date().toISOString(),
    status: 'initializing',
  };

  const flags =
    fs.constants.O_WRONLY |
    fs.constants.O_CREAT |
    fs.constants.O_EXCL |
    (fs.constants.O_NOFOLLOW || 0);

  let fd;

  try {
    fd = fs.openSync(LOCK_FILE, flags, 0o600);
  } catch (error) {
    if (error.code === 'EEXIST') {
      const existing = readLockFile();

      if (existing && isProcessAlive(existing.pid)) {
        throw new Error(
          `Agent already running with PID ${existing.pid}.`
        );
      }

      throw new Error(
        'Existing lock requires manual inspection. ' +
        'Automatic stale-lock recovery is disabled.'
      );
    }

    throw error;
  }

  state.lockFd = fd;
  state.lockOwned = true;

  try {
    state.lockIdentity = getFileIdentity(LOCK_FILE);

    fs.writeFileSync(fd, JSON.stringify(lock, null, 2), 'utf8');
    fs.fsyncSync(fd);
  } catch (error) {
    try {
      fs.closeSync(fd);
    } catch {
      // Preserve original error.
    }

    state.lockFd = null;

    if (identityMatches(LOCK_FILE, state.lockIdentity)) {
      try {
        fs.unlinkSync(LOCK_FILE);
      } catch {
        // Preserve original error.
      }
    }

    state.lockOwned = false;
    state.lockIdentity = null;

    throw error;
  }

  logger.info(
    'LOCK_ACQUIRED',
    'Exclusive agent lock acquired.',
    {
      pid: process.pid,
      instanceId: state.instanceId,
    }
  );
}

function updateLockStatus(status) {
  const lock = verifyLockOwnership();

  const updated = {
    ...lock,
    status,
    updatedAt: new Date().toISOString(),
  };

  const content = JSON.stringify(updated, null, 2);

  fs.ftruncateSync(state.lockFd, 0);
  fs.writeSync(state.lockFd, content, 0, 'utf8');
  fs.fsyncSync(state.lockFd);
}

// =============================================================================
// 14. PID MANAGEMENT
// =============================================================================

function verifyPidFile() {
  if (!state.pidOwned) {
    throw new Error('Agent does not own a PID file.');
  }

  if (!identityMatches(PID_FILE, state.pidIdentity)) {
    throw new Error('PID file identity changed.');
  }

  const content = fs.readFileSync(PID_FILE, 'utf8').trim();

  if (content !== String(process.pid)) {
    throw new Error('PID ownership verification failed.');
  }
}

function createPidFile() {
  assertNotSymlink(PID_FILE, 'PID file');

  if (fs.existsSync(PID_FILE)) {
    throw new Error(
      'Existing PID file requires manual inspection.'
    );
  }

  const flags =
    fs.constants.O_WRONLY |
    fs.constants.O_CREAT |
    fs.constants.O_EXCL |
    (fs.constants.O_NOFOLLOW || 0);

  const fd = fs.openSync(PID_FILE, flags, 0o600);

  try {
    state.pidIdentity = getFileIdentity(PID_FILE);

    fs.writeFileSync(fd, `${process.pid}\n`, 'utf8');
    fs.fsyncSync(fd);

    state.pidOwned = true;
  } catch (error) {
    fs.closeSync(fd);

    if (identityMatches(PID_FILE, state.pidIdentity)) {
      try {
        fs.unlinkSync(PID_FILE);
      } catch {
        // Preserve original error.
      }
    }

    state.pidIdentity = null;
    state.pidOwned = false;

    throw error;
  }

  fs.closeSync(fd);

  logger.info(
    'PID_REGISTERED',
    'Agent PID file created.',
    {
      pid: process.pid,
      instanceId: state.instanceId,
    }
  );
}

function removePidFile() {
  if (!state.pidOwned) return;

  try {
    verifyPidFile();
    fs.unlinkSync(PID_FILE);

    logger.info(
      'PID_REMOVED',
      'Agent PID file removed.'
    );
  } catch (error) {
    logger.error(
      'PID_CLEANUP_FAILED',
      'PID file was not removed.',
      {
        message: error.message,
      }
    );
  }

  state.pidOwned = false;
  state.pidIdentity = null;
}

function releaseLock() {
  if (!state.lockOwned) return;

  try {
    verifyLockOwnership();
    fs.unlinkSync(LOCK_FILE);

    logger.info(
      'LOCK_RELEASED',
      'Agent lock released.'
    );
  } catch (error) {
    logger.error(
      'LOCK_RELEASE_FAILED',
      'Lock file was not removed.',
      {
        message: error.message,
      }
    );
  }

  if (state.lockFd !== null) {
    try {
      fs.closeSync(state.lockFd);
    } catch (error) {
      logger.warn(
        'LOCK_DESCRIPTOR_CLOSE_FAILED',
        'Unable to close lock descriptor.',
        {
          code: error.code,
        }
      );
    }

    state.lockFd = null;
  }

  state.lockOwned = false;
  state.lockIdentity = null;
}

// =============================================================================
// 15. REQUEST IDENTIFIERS
// =============================================================================

function getRequestId(request) {
  const supplied = request.headers['x-request-id'];

  if (
    typeof supplied === 'string' &&
    supplied.length <= MAX_REQUEST_ID_LENGTH &&
    /^[A-Za-z0-9._-]+$/.test(supplied)
  ) {
    return supplied;
  }

  return crypto.randomUUID();
}

// =============================================================================
// 16. HTTP RESPONSE UTILITIES
// =============================================================================

function sendJson(response, statusCode, data, requestId) {
  if (response.headersSent || response.destroyed) {
    return;
  }

  const body = JSON.stringify(data);

  response.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store, no-cache, must-revalidate',
    'Pragma': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'X-Request-ID': requestId,
    'Connection': 'close',
  });

  response.end(body);
}

function sendError(response, statusCode, code, message, requestId) {
  sendJson(
    response,
    statusCode,
    {
      success: false,
      error: {
        code,
        message,
      },
      requestId,
      timestamp: new Date().toISOString(),
    },
    requestId
  );
}

// =============================================================================
// 17. RATE LIMITING
// =============================================================================

function getClientAddress(request) {
  // Forwarded headers are never trusted.
  return request.socket.remoteAddress || 'unknown';
}

function checkRateLimit(address) {
  const configuration = state.configuration;

  if (!configuration.rateLimitEnabled) {
    return {
      allowed: true,
      remaining: configuration.rateLimitMaximum,
    };
  }

  const now = Date.now();
  const existing = state.rateLimitBuckets.get(address);

  if (
    !existing ||
    now - existing.startedAt >= configuration.rateLimitWindow
  ) {
    if (state.rateLimitBuckets.size >= MAX_RATE_LIMIT_ENTRIES) {
      const firstKey = state.rateLimitBuckets.keys().next().value;

      if (firstKey !== undefined) {
        state.rateLimitBuckets.delete(firstKey);
      }
    }

    state.rateLimitBuckets.set(address, {
      startedAt: now,
      count: 1,
    });

    return {
      allowed: true,
      remaining: configuration.rateLimitMaximum - 1,
    };
  }

  existing.count += 1;

  return {
    allowed: existing.count <= configuration.rateLimitMaximum,
    remaining: Math.max(
      0,
      configuration.rateLimitMaximum - existing.count
    ),
  };
}

// =============================================================================
// 18. SYSTEM INFORMATION
// =============================================================================

function getSystemInformation() {
  const memory = process.memoryUsage();

  return {
    platform: process.platform,
    architecture: process.arch,
    nodeVersion: process.version,

    cpuCount: os.cpus().length,

    totalMemoryBytes: os.totalmem(),
    freeMemoryBytes: os.freemem(),

    processUptimeSeconds: Math.floor(process.uptime()),

    memoryUsage: {
      rssBytes: memory.rss,
      heapUsedBytes: memory.heapUsed,
      heapTotalBytes: memory.heapTotal,
      externalBytes: memory.external,
    },
  };
}

function getStatus() {
  return {
    success: true,

    service: APP.service,
    name: APP.name,
    version: APP.version,
    projectVersion: APP.projectVersion,

    status: state.shuttingDown
      ? 'shutting_down'
      : state.ready
        ? 'healthy'
        : 'starting',

    instanceId: state.instanceId,
    pid: process.pid,

    environment: state.configuration.environment,

    startedAt: state.startedAt,

    uptimeSeconds: state.startedAtMs
      ? Math.floor((Date.now() - state.startedAtMs) / 1000)
      : 0,

    requests: {
      total: state.requestCount,
      active: state.activeRequests,
      rejected: state.rejectedRequests,
      lastRequestAt: state.lastRequestAt,
    },

    system: getSystemInformation(),

    timestamp: new Date().toISOString(),
  };
}

// =============================================================================
// 19. AUTHENTICATION
// =============================================================================

function verifyAuthentication(request) {
  if (!state.configuration.authenticationEnabled) {
    return true;
  }

  const authorization = request.headers.authorization;

  if (typeof authorization !== 'string') {
    return false;
  }

  const match = authorization.match(/^Bearer ([^\s]+)$/);

  if (!match) {
    return false;
  }

  const supplied = Buffer.from(match[1]);
  const expected = Buffer.from(state.configuration.authToken);

  if (supplied.length !== expected.length) {
    return false;
  }

  return crypto.timingSafeEqual(supplied, expected);
}

// =============================================================================
// 20. HTTP REQUEST HANDLER
// =============================================================================

function createRequestHandler() {
  const routes = new Set([
    '/health',
    '/ready',
    '/status',
  ]);

  return function handleRequest(request, response) {
    const requestId = getRequestId(request);

    state.requestCount += 1;
    state.activeRequests += 1;
    state.lastRequestAt = new Date().toISOString();

    let finished = false;

    function finishRequest() {
      if (finished) return;

      finished = true;

      state.activeRequests = Math.max(
        0,
        state.activeRequests - 1
      );
    }

    response.once('finish', finishRequest);
    response.once('close', finishRequest);

    response.setHeader('X-Request-ID', requestId);
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Cache-Control', 'no-store');

    try {
      if (state.shuttingDown) {
        state.rejectedRequests += 1;

        sendError(
          response,
          503,
          'SERVICE_SHUTTING_DOWN',
          'Agent is shutting down.',
          requestId
        );

        return;
      }

      if (
        state.activeRequests >
        state.configuration.maxConcurrentRequests
      ) {
        state.rejectedRequests += 1;

        sendError(
          response,
          503,
          'CONCURRENCY_LIMIT_EXCEEDED',
          'Agent is temporarily busy.',
          requestId
        );

        return;
      }

      const rateLimit = checkRateLimit(
        getClientAddress(request)
      );

      response.setHeader(
        'X-RateLimit-Limit',
        String(state.configuration.rateLimitMaximum)
      );

      response.setHeader(
        'X-RateLimit-Remaining',
        String(rateLimit.remaining)
      );

      if (!rateLimit.allowed) {
        state.rejectedRequests += 1;

        sendError(
          response,
          429,
          'RATE_LIMIT_EXCEEDED',
          'Too many requests.',
          requestId
        );

        return;
      }

      const parsedUrl = new URL(
        request.url || '/',
        'http://localhost'
      );

      if (parsedUrl.search || parsedUrl.hash) {
        sendError(
          response,
          400,
          'INVALID_REQUEST_TARGET',
          'Query strings and fragments are not supported.',
          requestId
        );

        return;
      }

      const pathname = parsedUrl.pathname;

      if (!routes.has(pathname)) {
        sendError(
          response,
          404,
          'ROUTE_NOT_FOUND',
          'Requested endpoint was not found.',
          requestId
        );

        return;
      }

      if (request.method !== 'GET') {
        response.setHeader('Allow', 'GET');

        sendError(
          response,
          405,
          'METHOD_NOT_ALLOWED',
          'Only GET requests are supported.',
          requestId
        );

        return;
      }

      if (!verifyAuthentication(request)) {
        state.rejectedRequests += 1;

        sendError(
          response,
          401,
          'AUTHENTICATION_REQUIRED',
          'Authentication is required.',
          requestId
        );

        return;
      }

      switch (pathname) {
        case '/health':
          sendJson(
            response,
            200,
            {
              success: true,
              service: APP.service,
              status: 'healthy',
              timestamp: new Date().toISOString(),
            },
            requestId
          );
          break;

        case '/ready':
          sendJson(
            response,
            state.ready ? 200 : 503,
            {
              success: state.ready,
              service: APP.service,
              ready: state.ready,
              timestamp: new Date().toISOString(),
            },
            requestId
          );
          break;

        case '/status':
          sendJson(
            response,
            200,
            getStatus(),
            requestId
          );
          break;

        default:
          sendError(
            response,
            404,
            'ROUTE_NOT_FOUND',
            'Requested endpoint was not found.',
            requestId
          );
      }
    } catch (error) {
      logger.error(
        'REQUEST_HANDLER_FAILURE',
        'HTTP request could not be processed.',
        {
          requestId,
          code: error.code,
          message: error.message,
        }
      );

      if (!response.headersSent) {
        sendError(
          response,
          500,
          'INTERNAL_ERROR',
          'An internal error occurred.',
          requestId
        );
      } else if (!response.destroyed) {
        response.destroy();
      }
    }
  };
}

// =============================================================================
// 21. HTTP SERVER
// =============================================================================

function createServer(configuration) {
  const server = http.createServer(
    {
      maxHeaderSize: configuration.maxHeaderSize,
      insecureHTTPParser: false,
      requireHostHeader: true,
    },
    createRequestHandler()
  );

  server.requestTimeout = configuration.requestTimeout;
  server.headersTimeout = configuration.headersTimeout;
  server.keepAliveTimeout = configuration.keepAliveTimeout;

  server.maxRequestsPerSocket =
    configuration.maxRequestsPerSocket;

  server.on('clientError', (error, socket) => {
    logger.warn(
      'HTTP_CLIENT_ERROR',
      'Invalid HTTP client request.',
      {
        code: error.code,
      }
    );

    if (socket.writable) {
      socket.end(
        'HTTP/1.1 400 Bad Request\r\n' +
        'Connection: close\r\n' +
        'Content-Length: 0\r\n\r\n'
      );
    }
  });

  server.on('error', (error) => {
    logger.error(
      'HTTP_SERVER_ERROR',
      'HTTP server encountered an error.',
      {
        code: error.code,
      }
    );

    if (state.initialized && !state.shuttingDown) {
      shutdown(
        'server_error',
        EXIT_CODES.SERVER_ERROR
      ).catch(() => {
        process.exitCode = EXIT_CODES.SERVER_ERROR;
      });
    }
  });

  server.on('connection', (socket) => {
    socket.setNoDelay(true);
    socket.setKeepAlive(true, 1000);

    socket.on('error', (error) => {
      logger.debug(
        'SOCKET_ERROR',
        'Client socket error.',
        {
          code: error.code,
        }
      );
    });
  });

  return server;
}

// =============================================================================
// 22. HTTP SERVER STARTUP
// =============================================================================

async function startServer(configuration) {
  const server = createServer(configuration);

  state.server = server;

  await new Promise((resolve, reject) => {
    function onError(error) {
      server.removeListener('listening', onListening);
      reject(error);
    }

    function onListening() {
      server.removeListener('error', onError);
      resolve();
    }

    server.once('error', onError);
    server.once('listening', onListening);

    server.listen({
      host: configuration.host,
      port: configuration.port,
      exclusive: true,
    });
  });

  verifyPidFile();
  verifyLockOwnership();

  state.startedAt = new Date().toISOString();
  state.startedAtMs = Date.now();

  state.initialized = true;

  updateLockStatus('running');

  state.ready = true;

  logger.info(
    'HTTP_SERVER_STARTED',
    'Local HTTP server started.',
    {
      host: configuration.host,
      port: configuration.port,
    }
  );
}

// =============================================================================
// 23. GRACEFUL SHUTDOWN
// =============================================================================

async function closeHttpServer() {
  if (!state.server) return;

  const activeServer = state.server;

  await new Promise((resolve) => {
    let settled = false;

    function finish() {
      if (settled) return;

      settled = true;
      clearTimeout(timer);
      resolve();
    }

    const timer = setTimeout(() => {
      logger.warn(
        'SHUTDOWN_TIMEOUT',
        'Graceful shutdown timed out.'
      );

      if (
        typeof activeServer.closeAllConnections === 'function'
      ) {
        activeServer.closeAllConnections();
      }

      finish();
    }, state.configuration.shutdownTimeout);

    activeServer.close((error) => {
      if (error) {
        logger.error(
          'SERVER_CLOSE_ERROR',
          'HTTP server shutdown failed.',
          {
            code: error.code,
          }
        );
      }

      finish();
    });

    if (
      typeof activeServer.closeIdleConnections === 'function'
    ) {
      activeServer.closeIdleConnections();
    }
  });

  state.server = null;
}

async function shutdown(
  reason,
  exitCode = EXIT_CODES.SUCCESS
) {
  if (state.shutdownPromise) {
    return state.shutdownPromise;
  }

  state.shutdownPromise = (async () => {
    state.shuttingDown = true;
    state.ready = false;
    state.shutdownReason = reason;

    logger.info(
      'SHUTDOWN_STARTED',
      'Initiating graceful shutdown.',
      {
        reason,
        exitCode,
      }
    );

    if (state.lockOwned) {
      try {
        updateLockStatus('shutting_down');
      } catch (error) {
        logger.error(
          'LOCK_STATUS_UPDATE_FAILED',
          'Unable to update lock status.',
          {
            message: error.message,
          }
        );
      }
    }

    if (state.server && state.configuration.gracefulShutdown) {
      await closeHttpServer();
    } else if (state.server) {
      if (
        typeof state.server.closeAllConnections === 'function'
      ) {
        state.server.closeAllConnections();
      }

      state.server.close();
      state.server = null;
    }

    removePidFile();
    releaseLock();

    state.initialized = false;
    state.rateLimitBuckets.clear();

    logger.info(
      'SHUTDOWN_COMPLETED',
      'Agent shutdown completed.',
      {
        reason,
      }
    );

    process.exitCode = exitCode;
  })();

  return state.shutdownPromise;
}

// =============================================================================
// 24. SIGNAL HANDLERS
// =============================================================================

function registerSignalHandlers() {
  const handleSignal = (signal) => {
    shutdown(signal, EXIT_CODES.SUCCESS).catch((error) => {
      logger.fatal(
        'SIGNAL_SHUTDOWN_FAILURE',
        'Signal-triggered shutdown failed.',
        {
          signal,
          message: error.message,
        }
      );

      process.exitCode = EXIT_CODES.GENERAL_ERROR;
    });
  };

  process.once('SIGINT', () => handleSignal('SIGINT'));
  process.once('SIGTERM', () => handleSignal('SIGTERM'));
}

// =============================================================================
// 25. EXCEPTION HANDLERS
// =============================================================================

function registerExceptionHandlers() {
  process.on('uncaughtException', (error) => {
    state.fatalError = true;

    logger.fatal(
      'UNCAUGHT_EXCEPTION',
      'Uncaught application exception.',
      {
        message: error.message,
        code: error.code,
      }
    );

    shutdown(
      'uncaught_exception',
      EXIT_CODES.GENERAL_ERROR
    ).catch(() => {
      process.exitCode = EXIT_CODES.GENERAL_ERROR;
    });
  });

  process.on('unhandledRejection', (reason) => {
    state.fatalError = true;

    logger.fatal(
      'UNHANDLED_REJECTION',
      'Unhandled promise rejection.',
      {
        reason: reason instanceof Error
          ? sanitize(reason)
          : String(reason),
      }
    );

    shutdown(
      'unhandled_rejection',
      EXIT_CODES.GENERAL_ERROR
    ).catch(() => {
      process.exitCode = EXIT_CODES.GENERAL_ERROR;
    });
  });

  process.on('warning', (warning) => {
    logger.warn(
      'NODE_RUNTIME_WARNING',
      'Node.js runtime warning.',
      {
        name: warning.name,
        message: warning.message,
      }
    );
  });
}

// =============================================================================
// 26. STARTUP CLEANUP
// =============================================================================

function cleanupStartupFailure() {
  state.ready = false;
  state.initialized = false;

  if (state.server) {
    try {
      state.server.close();

      if (
        typeof state.server.closeAllConnections === 'function'
      ) {
        state.server.closeAllConnections();
      }
    } catch {
      // Preserve original startup failure.
    }

    state.server = null;
  }

  removePidFile();
  releaseLock();
}

// =============================================================================
// 27. STARTUP VALIDATION
// =============================================================================

function validateStartupConfiguration() {
  if (
    state.configuration.authenticationEnabled &&
    Buffer.byteLength(
      state.configuration.authToken,
      'utf8'
    ) < 32
  ) {
    throw new Error('Authentication token configuration is invalid.');
  }

  if (
    state.configuration.host !== '127.0.0.1' &&
    state.configuration.host !== '::1'
  ) {
    throw new Error('Loopback binding validation failed.');
  }
}

// =============================================================================
// 28. MAIN
// =============================================================================

async function main() {
  try {
    validateRuntime();

    initializeDirectories();

    state.configuration = loadConfiguration();

    validateStartupConfiguration();

    registerSignalHandlers();
    registerExceptionHandlers();

    logger.info(
      'AGENT_STARTING',
      'Initializing MedOrbits Local Agent.',
      {
        environment: state.configuration.environment,
        version: APP.version,
        projectVersion: APP.projectVersion,
      }
    );

    // Lock first.
    acquireLock();

    // PID registration second.
    createPidFile();

    // Verify ownership before starting the server.
    verifyPidFile();
    verifyLockOwnership();

    logger.info(
      'CONFIGURATION_LOADED',
      'Agent configuration loaded.',
      {
        host: state.configuration.host,
        port: state.configuration.port,
        requestTimeout: state.configuration.requestTimeout,
        rateLimitEnabled: state.configuration.rateLimitEnabled,
        authenticationEnabled:
          state.configuration.authenticationEnabled,
      }
    );

    await startServer(state.configuration);

    verifyPidFile();
    verifyLockOwnership();

    startupComplete = true;

    logger.info(
      'AGENT_READY',
      'MedOrbits Local Agent is ready.',
      {
        instanceId: state.instanceId,
        pid: process.pid,
        host: state.configuration.host,
        port: state.configuration.port,
      }
    );
  } catch (error) {
    const lockFailure =
      /lock|already running|ownership|PID file/i.test(error.message);

    const securityFailure =
      /symbolic link|root|remote|permission/i.test(error.message);

    logger.fatal(
      'STARTUP_FAILURE',
      'MedOrbits Local Agent failed to start.',
      {
        message: error.message,
        code: error.code,
      }
    );

    cleanupStartupFailure();

    if (error.code === 'EADDRINUSE') {
      process.exitCode = EXIT_CODES.SERVER_ERROR;
    } else if (lockFailure) {
      process.exitCode = EXIT_CODES.LOCK_ERROR;
    } else if (securityFailure) {
      process.exitCode = EXIT_CODES.SECURITY_ERROR;
    } else {
      process.exitCode = EXIT_CODES.CONFIGURATION_ERROR;
    }
  }
}

// =============================================================================
// 29. EXECUTION
// =============================================================================

main().catch((error) => {
  process.stderr.write(
    `[MEDORBITS_FATAL] ${redactString(error.message)}\n`
  );

  process.exitCode = EXIT_CODES.GENERAL_ERROR;
});
