/**
 * ============================================================
 * MEDORBITS -- LOCAL AGENT HTTP SERVER
 * File: /local-agent/server.js
 * Version: 2.1.0
 *
 * Runtime:
 *   Node.js >= 22
 *   npm >= 10.8
 *
 * Dependencies:
 *   Node.js built-in modules only.
 *
 * API:
 *   GET  /api/agent/status
 *   GET  /api/agent/tasks
 *   GET  /api/agent/tasks/:id
 *   GET  /api/agent/config
 *   POST /api/agent/tasks
 *   POST /api/agent/tasks/:id/cancel
 *   POST /api/agent/audit
 *   POST /api/agent/check
 *   POST /api/agent/cancel
 *
 * Security:
 *   - Loopback-only binding by default.
 *   - Bearer-token authentication.
 *   - Strong token required for network binding.
 *   - Strict CORS origin allowlist.
 *   - Fixed Python utility-script allowlist.
 *   - No shell execution or arbitrary commands.
 *   - Bounded request bodies and response output.
 *   - Bounded task history, queue and concurrency.
 *   - Task timeouts and cancellation.
 *   - Static files restricted to the public directory.
 *   - Symlink escape protection.
 *   - Sensitive output redaction.
 *   - No trust in forwarded proxy headers.
 *
 * Module:
 *   Native ES module.
 * ============================================================
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';


/* ============================================================
   01. APPLICATION CONSTANTS
   ============================================================ */

const VERSION = '2.1.0';
const APP_NAME = 'MedOrbits Local Agent';

const MODULE_FILE = fileURLToPath(import.meta.url);
const AGENT_DIR = path.dirname(MODULE_FILE);

const PUBLIC_DIR = path.join(AGENT_DIR, 'public');

const REPOSITORY_ROOT = path.resolve(
  process.env.MEDORBITS_REPO_ROOT || path.join(AGENT_DIR, '..')
);

const DEFAULT_HOST = '127.0.0.1';
const DEFAULT_PORT = 4173;

const MAX_BODY_DEFAULT = 1024 * 1024;
const MAX_BODY_LIMIT = 5 * 1024 * 1024;

const MAX_TASKS_DEFAULT = 500;
const MAX_TASKS_LIMIT = 5000;

const MAX_QUEUE_DEFAULT = 100;
const MAX_QUEUE_LIMIT = 1000;

const MAX_CONCURRENT_DEFAULT = 2;
const MAX_CONCURRENT_LIMIT = 4;

const TASK_TIMEOUT_DEFAULT = 120000;
const TASK_TIMEOUT_LIMIT = 600000;

const REQUEST_TIMEOUT_DEFAULT = 30000;
const REQUEST_TIMEOUT_LIMIT = 120000;

const SHUTDOWN_GRACE_DEFAULT = 5000;
const SHUTDOWN_GRACE_LIMIT = 30000;

const MAX_TASK_OUTPUT_BYTES = 12000;
const MAX_TASK_OUTPUT_BUFFER = 16000;

const CHILD_TERMINATION_GRACE_MS = 1500;

const ALLOWED_METHODS = new Set([
  'GET',
  'HEAD',
  'POST',
  'OPTIONS',
]);

const TERMINAL_TASK_STATUSES = new Set([
  'completed',
  'failed',
  'cancelled',
]);

const LOCAL_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  '::1',
  '::ffff:127.0.0.1',
]);


/* ============================================================
   02. CONFIGURATION HELPERS
   ============================================================ */

function parseInteger(
  value,
  fallback,
  minimum,
  maximum,
  name = 'Configuration value'
) {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  const parsed = Number(value);

  if (
    !Number.isSafeInteger(parsed) ||
    parsed < minimum ||
    parsed > maximum
  ) {
    throw new Error(
      `${name} must be an integer between ${minimum} and ${maximum}.`
    );
  }

  return parsed;
}


function parseBoolean(value, fallback, name = 'Configuration value') {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  const normalized = String(value).trim().toLowerCase();

  if (['1', 'true', 'yes', 'on'].includes(normalized)) {
    return true;
  }

  if (['0', 'false', 'no', 'off'].includes(normalized)) {
    return false;
  }

  throw new Error(
    `${name} must be true, false, 1, 0, yes, no, on or off.`
  );
}


function parseHost(value) {
  const host = String(value || DEFAULT_HOST).trim();

  if (
    !host ||
    /[\s/\\?#@]/.test(host) ||
    host.includes('\0')
  ) {
    throw new Error('Invalid API_HOST configuration.');
  }

  return host;
}


function parseLogLevel(value) {
  const normalized = String(value || 'info').trim().toLowerCase();

  const allowed = new Set([
    'error',
    'warn',
    'info',
    'debug',
  ]);

  if (!allowed.has(normalized)) {
    throw new Error(
      'LOG_LEVEL must be error, warn, info or debug.'
    );
  }

  return normalized;
}


function parseCorsOrigins(value) {
  const origins = new Set();

  for (const entry of String(value || '').split(',')) {
    const candidate = entry.trim();

    if (!candidate) {
      continue;
    }

    let parsed;

    try {
      parsed = new URL(candidate);
    } catch {
      throw new Error('CORS_ORIGINS contains an invalid origin.');
    }

    if (
      !['http:', 'https:'].includes(parsed.protocol) ||
      parsed.username ||
      parsed.password ||
      parsed.pathname !== '/' ||
      parsed.search ||
      parsed.hash ||
      parsed.origin !== candidate
    ) {
      throw new Error(
        'CORS_ORIGINS must contain exact HTTP or HTTPS origins.'
      );
    }

    if (
      parsed.protocol === 'http:' &&
      !LOCAL_HOSTS.has(parsed.hostname.toLowerCase())
    ) {
      throw new Error(
        'Non-loopback CORS origins must use HTTPS.'
      );
    }

    origins.add(candidate);
  }

  return origins;
}


/* ============================================================
   03. RUNTIME CONFIGURATION
   ============================================================ */

const HOST = parseHost(
  process.env.API_HOST || process.env.HOST || DEFAULT_HOST
);

const PORT = parseInteger(
  process.env.API_PORT || process.env.PORT,
  DEFAULT_PORT,
  1,
  65535,
  'API_PORT'
);

const MAX_BODY_BYTES = parseInteger(
  process.env.MAX_REQUEST_BODY_BYTES,
  MAX_BODY_DEFAULT,
  1024,
  MAX_BODY_LIMIT,
  'MAX_REQUEST_BODY_BYTES'
);

const MAX_TASKS = parseInteger(
  process.env.TASK_MAX_HISTORY,
  MAX_TASKS_DEFAULT,
  20,
  MAX_TASKS_LIMIT,
  'TASK_MAX_HISTORY'
);

const MAX_QUEUE = parseInteger(
  process.env.TASK_MAX_QUEUE,
  MAX_QUEUE_DEFAULT,
  1,
  MAX_QUEUE_LIMIT,
  'TASK_MAX_QUEUE'
);

const MAX_CONCURRENT_TASKS = parseInteger(
  process.env.MAX_CONCURRENT_TASKS,
  MAX_CONCURRENT_DEFAULT,
  1,
  MAX_CONCURRENT_LIMIT,
  'MAX_CONCURRENT_TASKS'
);

const TASK_TIMEOUT_MS = parseInteger(
  process.env.TASK_TIMEOUT_MS,
  TASK_TIMEOUT_DEFAULT,
  1000,
  TASK_TIMEOUT_LIMIT,
  'TASK_TIMEOUT_MS'
);

const REQUEST_TIMEOUT_MS = parseInteger(
  process.env.REQUEST_TIMEOUT_MS,
  REQUEST_TIMEOUT_DEFAULT,
  1000,
  REQUEST_TIMEOUT_LIMIT,
  'REQUEST_TIMEOUT_MS'
);

const SHUTDOWN_GRACE_MS = parseInteger(
  process.env.SHUTDOWN_GRACE_MS,
  SHUTDOWN_GRACE_DEFAULT,
  1000,
  SHUTDOWN_GRACE_LIMIT,
  'SHUTDOWN_GRACE_MS'
);

const READ_ONLY = parseBoolean(
  process.env.MEDORBITS_READ_ONLY,
  true,
  'MEDORBITS_READ_ONLY'
);

const LOG_LEVEL = parseLogLevel(
  process.env.LOG_LEVEL
);

const PYTHON = String(
  process.env.PYTHON_EXECUTABLE ||
  (process.platform === 'win32' ? 'python' : 'python3')
).trim();

const API_TOKEN = String(
  process.env.API_TOKEN || ''
).trim();

const CORS_ORIGINS = parseCorsOrigins(
  process.env.CORS_ORIGINS
);


/* ============================================================
   04. TASK ALLOWLIST
   Preserve existing script paths and arguments.
   ============================================================ */

const ALLOWED_TASKS = Object.freeze({
  validate: Object.freeze({
    label: 'Repository validation',
    script: 'tools/validate_repository.py',
    args: [],
  }),

  audit: Object.freeze({
    label: 'Security audit',
    script: 'tools/security_audit.py',
    args: [],
  }),

  check: Object.freeze({
    label: 'Syntax check',
    script: 'tools/syntax_check.py',
    args: [],
  }),

  catalog: Object.freeze({
    label: 'File catalog',
    script: 'tools/file_catalog.py',
    args: [],
  }),
});


/* ============================================================
   05. STATIC MIME TYPES
   ============================================================ */

const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
});


/* ============================================================
   06. APPLICATION STATE
   ============================================================ */

const tasks = new Map();
const runningChildren = new Map();
const taskQueue = [];

let activeTasks = 0;
let stopping = false;
let server = null;
let shutdownPromise = null;


/* ============================================================
   07. LOGGING
   ============================================================ */

const LOG_PRIORITIES = Object.freeze({
  error: 0,
  warn: 1,
  info: 2,
  debug: 3,
});


function now() {
  return new Date().toISOString();
}


function log(level, message, details = undefined) {
  const priority = LOG_PRIORITIES[level] ?? LOG_PRIORITIES.info;
  const configured = LOG_PRIORITIES[LOG_LEVEL];

  if (priority > configured) {
    return;
  }

  let suffix = '';

  if (details !== undefined) {
    try {
      suffix = ` ${JSON.stringify(details)}`;
    } catch {
      suffix = ' [unserializable log details]';
    }
  }

  const line =
    `[${now()}] [${level.toUpperCase()}] ${message}${suffix}`;

  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
}


/* ============================================================
   08. GENERAL SECURITY HELPERS
   ============================================================ */

function isLoopback(host) {
  return LOCAL_HOSTS.has(
    String(host).toLowerCase().replace(/^\[|\]$/g, '')
  );
}


function safeEqual(firstValue, secondValue) {
  const first = Buffer.from(String(firstValue), 'utf8');
  const second = Buffer.from(String(secondValue), 'utf8');

  if (first.length !== second.length) {
    return false;
  }

  return crypto.timingSafeEqual(first, second);
}


function isInsideDirectory(parent, target) {
  const relative = path.relative(parent, target);

  return (
    relative !== '' &&
    relative !== '..' &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative)
  );
}


function getUrl(req) {
  try {
    if (
      typeof req.url !== 'string' ||
      !req.url.startsWith('/') ||
      req.url.startsWith('//') ||
      /[\r\n\0]/.test(req.url)
    ) {
      return null;
    }

    return new URL(req.url, 'http://127.0.0.1');
  } catch {
    return null;
  }
}


/* ============================================================
   09. OUTPUT REDACTION
   ============================================================ */

const OUTPUT_REDACTION_PATTERNS = Object.freeze([
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/gi,

  /\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g,

  /\bAKIA[0-9A-Z]{16}\b/g,

  /\bBearer\s+[A-Za-z0-9._~+/=-]{12,}/gi,

  /\b(password|passwd|secret|api[_-]?key|access[_-]?token|refresh[_-]?token)\s*[:=]\s*["']?[^"' \r\n,;]{4,}/gi,

  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
]);


function redactOutput(value) {
  let result = String(value ?? '');

  for (const pattern of OUTPUT_REDACTION_PATTERNS) {
    result = result.replace(pattern, '[REDACTED]');
  }

  return result;
}


/* ============================================================
   10. HTTP RESPONSE HELPERS
   ============================================================ */

function securityHeaders() {
  return {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Permissions-Policy':
      'camera=(), microphone=(), geolocation=()',
  };
}


function jsonResponse(
  res,
  status,
  data,
  extraHeaders = {}
) {
  if (res.headersSent || res.destroyed) {
    return;
  }

  const body = JSON.stringify(data);

  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    ...securityHeaders(),
    ...extraHeaders,
  });

  res.end(body);
}


function errorResponse(res, status, message) {
  return jsonResponse(res, status, {
    error: message,
    version: VERSION,
    timestamp: now(),
  });
}


/* ============================================================
   11. TASK SERIALIZATION AND HISTORY
   ============================================================ */

function serializeTask(task) {
  return {
    id: task.id,
    type: task.type,
    label: task.label,
    description: task.description,
    status: task.status,
    createdAt: task.createdAt,
    startedAt: task.startedAt,
    completedAt: task.completedAt,
    durationMs: task.durationMs,
    exitCode: task.exitCode,
    message: task.message,
    output: redactOutput(task.output),
  };
}


function trimTaskHistory() {
  if (tasks.size <= MAX_TASKS) {
    return;
  }

  const removable = [...tasks.values()]
    .filter(task => TERMINAL_TASK_STATUSES.has(task.status))
    .sort((first, second) =>
      first.createdAt.localeCompare(second.createdAt)
    );

  while (tasks.size > MAX_TASKS && removable.length > 0) {
    const task = removable.shift();

    if (task) {
      tasks.delete(task.id);
    }
  }
}


function listTasks() {
  return [...tasks.values()]
    .sort((first, second) =>
      second.createdAt.localeCompare(first.createdAt)
    )
    .map(serializeTask);
}


function countStatuses() {
  const counts = {
    queued: 0,
    running: 0,
    completed: 0,
    failed: 0,
    cancelled: 0,
  };

  for (const task of tasks.values()) {
    if (Object.hasOwn(counts, task.status)) {
      counts[task.status] += 1;
    }
  }

  return counts;
}


/* ============================================================
   12. TASK VALIDATION
   ============================================================ */

function normalizeTaskType(value) {
  if (typeof value !== 'string') {
    return null;
  }

  const normalized = value.trim().toLowerCase();

  const aliases = {
    validate: 'validate',
    validation: 'validate',
    'validate repository': 'validate',
    'repository validation': 'validate',

    audit: 'audit',
    security: 'audit',
    'security audit': 'audit',

    check: 'check',
    syntax: 'check',
    'syntax check': 'check',

    catalog: 'catalog',
    catalogue: 'catalog',
    inventory: 'catalog',
    'file catalog': 'catalog',
  };

  return aliases[normalized] || null;
}


function normalizeDescription(value) {
  if (typeof value !== 'string') {
    throw new Error('Task description must be a string.');
  }

  const description = value.trim().replace(/\s+/g, ' ');

  if (
    !description ||
    description.length > 2000
  ) {
    throw new Error(
      'Task description must contain 1–2000 characters.'
    );
  }

  return description;
}


function createTask(type, description) {
  const definition = ALLOWED_TASKS[type];

  if (!definition) {
    throw new Error('Unsupported task type.');
  }

  if (stopping) {
    throw new Error('The server is shutting down.');
  }

  trimTaskHistory();

  if (tasks.size >= MAX_TASKS) {
    throw Object.assign(
      new Error(
        'Task history capacity reached. Wait for existing tasks or remove completed history.'
      ),
      { statusCode: 429 }
    );
  }

  if (taskQueue.length >= MAX_QUEUE) {
    throw Object.assign(
      new Error(
        'Task queue is full. Try again when queued tasks have started.'
      ),
      { statusCode: 429 }
    );
  }

  const task = {
    id: crypto.randomUUID(),
    type,
    label: definition.label,
    description,
    status: 'queued',
    createdAt: now(),
    startedAt: null,
    completedAt: null,
    durationMs: null,
    exitCode: null,
    message: 'Task queued.',
    output: '',
    internalStartedAt: null,
  };

  tasks.set(task.id, task);
  taskQueue.push(task.id);

  log('info', 'Task accepted', {
    id: task.id,
    type: task.type,
  });

  scheduleQueue();

  return task;
}


/* ============================================================
   13. AUTHENTICATION
   ============================================================ */

function authorized(req) {
  if (isLoopback(HOST) && !API_TOKEN) {
    return true;
  }

  if (!API_TOKEN) {
    return false;
  }

  const authorization = req.headers.authorization || '';
  const match = authorization.match(/^Bearer\s+(.+)$/i);

  return Boolean(
    match &&
    safeEqual(match[1].trim(), API_TOKEN)
  );
}


/* ============================================================
   14. CORS
   ============================================================ */

function applyCors(req, res) {
  const origin = req.headers.origin;

  if (!origin) {
    return true;
  }

  if (!CORS_ORIGINS.has(origin)) {
    return false;
  }

  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');

  res.setHeader(
    'Access-Control-Allow-Methods',
    'GET, HEAD, POST, OPTIONS'
  );

  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization'
  );

  res.setHeader('Access-Control-Max-Age', '600');

  return true;
}


/* ============================================================
   15. JSON REQUEST PARSING
   ============================================================ */

async function readJsonBody(req) {
  const contentType = String(
    req.headers['content-type'] || ''
  )
    .split(';')[0]
    .trim()
    .toLowerCase();

  if (contentType !== 'application/json') {
    throw Object.assign(
      new Error('Content-Type must be application/json.'),
      { statusCode: 415 }
    );
  }

  const contentLengthHeader = req.headers['content-length'];

  if (contentLengthHeader !== undefined) {
    const contentLength = Number(contentLengthHeader);

    if (
      !Number.isSafeInteger(contentLength) ||
      contentLength < 0
    ) {
      throw Object.assign(
        new Error('Invalid Content-Length header.'),
        { statusCode: 400 }
      );
    }

    if (contentLength > MAX_BODY_BYTES) {
      throw Object.assign(
        new Error('Request body is too large.'),
        { statusCode: 413 }
      );
    }
  }

  const chunks = [];
  let totalBytes = 0;

  for await (const chunk of req) {
    totalBytes += chunk.length;

    if (totalBytes > MAX_BODY_BYTES) {
      throw Object.assign(
        new Error('Request body is too large.'),
        { statusCode: 413 }
      );
    }

    chunks.push(chunk);
  }

  if (totalBytes === 0) {
    return {};
  }

  let text;

  try {
    const decoder = new TextDecoder('utf-8', {
      fatal: true,
    });

    text = decoder.decode(Buffer.concat(chunks));
  } catch {
    throw Object.assign(
      new Error('Request body must contain valid UTF-8.'),
      { statusCode: 400 }
    );
  }

  let value;

  try {
    value = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    throw Object.assign(
      new Error('Invalid JSON request body.'),
      { statusCode: 400 }
    );
  }

  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value)
  ) {
    throw Object.assign(
      new Error('Request body must be a JSON object.'),
      { statusCode: 400 }
    );
  }

  return value;
}


/* ============================================================
   16. ALLOWLISTED PYTHON SCRIPT RESOLUTION
   ============================================================ */

function getAllowedScriptPath(definition) {
  const scriptPath = path.resolve(
    AGENT_DIR,
    definition.script
  );

  if (!isInsideDirectory(AGENT_DIR, scriptPath)) {
    return null;
  }

  let realScriptPath;
  let realAgentDir;

  try {
    realScriptPath = fs.realpathSync(scriptPath);
    realAgentDir = fs.realpathSync(AGENT_DIR);
  } catch {
    return null;
  }

  if (!isInsideDirectory(realAgentDir, realScriptPath)) {
    return null;
  }

  try {
    const stat = fs.statSync(realScriptPath);

    if (!stat.isFile()) {
      return null;
    }
  } catch {
    return null;
  }

  return realScriptPath;
}


/* ============================================================
   17. TASK OUTPUT BUFFER
   ============================================================ */

function createOutputBuffer() {
  let output = Buffer.alloc(0);

  return {
    append(chunk) {
      const incoming = Buffer.isBuffer(chunk)
        ? chunk
        : Buffer.from(String(chunk));

      output = Buffer.concat([
        output,
        incoming,
      ]);

      if (output.length > MAX_TASK_OUTPUT_BUFFER) {
        output = output.subarray(
          output.length - MAX_TASK_OUTPUT_BYTES
        );
      }
    },

    read() {
      return redactOutput(
        output
          .subarray(-MAX_TASK_OUTPUT_BYTES)
          .toString('utf8')
      );
    },
  };
}


/* ============================================================
   18. TASK FINALIZATION
   ============================================================ */

function finishTask(
  task,
  status,
  message,
  exitCode = null,
  output = ''
) {
  if (!task) {
    return;
  }

  const finalStatus = task.status === 'cancelled'
    ? 'cancelled'
    : status;

  task.status = finalStatus;
  task.completedAt = task.completedAt || now();

  task.durationMs = task.internalStartedAt
    ? Date.now() - task.internalStartedAt
    : 0;

  task.exitCode = exitCode;

  task.message = finalStatus === 'cancelled'
    ? 'Task cancelled.'
    : redactOutput(message);

  task.output = redactOutput(output)
    .slice(-MAX_TASK_OUTPUT_BYTES);

  runningChildren.delete(task.id);

  log(
    finalStatus === 'failed' ? 'warn' : 'info',
    'Task finished',
    {
      id: task.id,
      type: task.type,
      status: finalStatus,
      exitCode,
    }
  );

  trimTaskHistory();
}


/* ============================================================
   19. CHILD PROCESS TERMINATION
   ============================================================ */

function terminateChild(child, graceMs = CHILD_TERMINATION_GRACE_MS) {
  if (
    !child ||
    child.exitCode !== null ||
    child.signalCode !== null
  ) {
    return;
  }

  try {
    child.kill('SIGTERM');
  } catch {
    return;
  }

  const forceKillTimer = setTimeout(() => {
    if (
      child.exitCode === null &&
      child.signalCode === null
    ) {
      try {
        child.kill('SIGKILL');
      } catch {
        // Best-effort force termination.
      }
    }
  }, graceMs);

  forceKillTimer.unref();
}


/* ============================================================
   20. TASK EXECUTION
   Preserve positional REPOSITORY_ROOT argument.
   ============================================================ */

function executeTask(task) {
  return new Promise(resolve => {
    if (
      !task ||
      task.status !== 'queued' ||
      stopping
    ) {
      resolve();
      return;
    }

    const definition = ALLOWED_TASKS[task.type];

    if (!definition) {
      finishTask(
        task,
        'failed',
        'Task type is not allowlisted.'
      );

      resolve();
      return;
    }

    const scriptPath = getAllowedScriptPath(definition);

    if (!scriptPath) {
      finishTask(
        task,
        'failed',
        'Required utility script is unavailable or outside the agent directory.'
      );

      resolve();
      return;
    }

    task.status = 'running';
    task.startedAt = now();
    task.internalStartedAt = Date.now();
    task.message = 'Task started.';

    const output = createOutputBuffer();

    let child = null;
    let settled = false;
    let timedOut = false;

    let timeoutTimer = null;
    let forceKillTimer = null;

    function clearTimers() {
      if (timeoutTimer) {
        clearTimeout(timeoutTimer);
        timeoutTimer = null;
      }

      if (forceKillTimer) {
        clearTimeout(forceKillTimer);
        forceKillTimer = null;
      }
    }

    function settle(status, message, exitCode = null) {
      if (settled) {
        return;
      }

      settled = true;

      clearTimers();

      finishTask(
        task,
        status,
        message,
        exitCode,
        output.read()
      );

      resolve();
    }

    function terminateCurrentChild(reason) {
      if (
        !child ||
        settled ||
        child.exitCode !== null ||
        child.signalCode !== null
      ) {
        return;
      }

      task.message = reason;

      try {
        child.kill('SIGTERM');
      } catch {
        return;
      }

      if (!forceKillTimer) {
        forceKillTimer = setTimeout(() => {
          if (
            child &&
            child.exitCode === null &&
            child.signalCode === null
          ) {
            try {
              child.kill('SIGKILL');
            } catch {
              // Best-effort force termination.
            }
          }
        }, CHILD_TERMINATION_GRACE_MS);

        forceKillTimer.unref();
      }
    }

    try {
      const childEnvironment = {
        PATH: process.env.PATH || '',
        SYSTEMROOT: process.env.SYSTEMROOT || '',
        WINDIR: process.env.WINDIR || '',
        SYSTEMDRIVE: process.env.SYSTEMDRIVE || '',
        PATHEXT: process.env.PATHEXT || '',
        COMSPEC: process.env.COMSPEC || '',

        HOME: process.env.HOME || '',
        USERPROFILE: process.env.USERPROFILE || '',
        TMP: process.env.TMP || '',
        TEMP: process.env.TEMP || '',
        TMPDIR: process.env.TMPDIR || '',

        LANG: process.env.LANG || 'C.UTF-8',
        PYTHONIOENCODING: 'utf-8',
        PYTHONDONTWRITEBYTECODE: '1',

        MEDORBITS_REPO_ROOT: REPOSITORY_ROOT,
      };

      // Preserve the exact existing script invocation:
      // python <scriptPath> <REPOSITORY_ROOT> <fixed arguments>
      child = spawn(
        PYTHON,
        [
          scriptPath,
          REPOSITORY_ROOT,
          ...definition.args,
        ],
        {
          cwd: REPOSITORY_ROOT,
          shell: false,
          windowsHide: true,
          stdio: [
            'ignore',
            'pipe',
            'pipe',
          ],
          env: childEnvironment,
        }
      );

      runningChildren.set(task.id, child);

      child.stdout.on('data', chunk => {
        output.append(chunk);
      });

      child.stderr.on('data', chunk => {
        output.append(chunk);
      });

      child.on('error', error => {
        settle(
          'failed',
          `Could not start utility: ${error.message}`
        );
      });

      child.on('close', (code, signal) => {
        if (task.status === 'cancelled') {
          settle(
            'cancelled',
            'Task cancelled.',
            code
          );

          return;
        }

        if (timedOut) {
          settle(
            'failed',
            'Task timed out.',
            code
          );

          return;
        }

        if (code === 0) {
          settle(
            'completed',
            'Task completed successfully.',
            code
          );

          return;
        }

        settle(
          'failed',
          signal
            ? `Utility terminated by ${signal}.`
            : 'Task failed.',
          code
        );
      });

      timeoutTimer = setTimeout(() => {
        if (task.status === 'running') {
          timedOut = true;

          terminateCurrentChild(
            'Task timed out; terminating utility process.'
          );
        }
      }, TASK_TIMEOUT_MS);

      timeoutTimer.unref();

    } catch (error) {
      settle(
        'failed',
        `Task execution failed: ${error.message}`
      );
    }
  });
}


/* ============================================================
   21. TASK QUEUE SCHEDULER
   ============================================================ */

function scheduleQueue() {
  if (stopping) {
    return;
  }

  while (
    activeTasks < MAX_CONCURRENT_TASKS &&
    taskQueue.length > 0
  ) {
    const id = taskQueue.shift();
    const task = tasks.get(id);

    if (
      !task ||
      task.status !== 'queued'
    ) {
      continue;
    }

    activeTasks += 1;

    executeTask(task)
      .catch(error => {
        log('error', 'Task executor error', {
          id: task.id,
          message: redactOutput(error.message),
        });

        if (!TERMINAL_TASK_STATUSES.has(task.status)) {
          finishTask(
            task,
            'failed',
            'Unexpected task executor error.'
          );
        }
      })
      .finally(() => {
        activeTasks = Math.max(0, activeTasks - 1);
        scheduleQueue();
      });
  }
}


/* ============================================================
   22. TASK CANCELLATION
   ============================================================ */

function cancelTask(task) {
  if (!task) {
    return false;
  }

  if (task.status === 'queued') {
    task.status = 'cancelled';
    task.completedAt = now();
    task.durationMs = 0;
    task.message = 'Task cancelled before execution.';

    return true;
  }

  if (task.status === 'running') {
    const child = runningChildren.get(task.id);

    if (!child) {
      return false;
    }

    task.status = 'cancelled';
    task.completedAt = now();
    task.message = 'Cancellation requested.';

    terminateChild(child);

    return true;
  }

  return false;
}


/* ============================================================
   23. STATUS AND PUBLIC CONFIGURATION
   ============================================================ */

function getStatus() {
  const counts = countStatuses();

  return {
    name: APP_NAME,
    version: VERSION,
    status: stopping ? 'stopping' : 'online',

    mode: 'read-only',
    readOnly: true,

    repository: path.basename(REPOSITORY_ROOT),
    repositoryConfigured: fs.existsSync(REPOSITORY_ROOT),

    activeTasks: counts.running,
    queuedTasks: counts.queued,
    completedTasks: counts.completed,
    failedTasks: counts.failed,
    cancelledTasks: counts.cancelled,

    totalTasks: tasks.size,

    maxConcurrentTasks: MAX_CONCURRENT_TASKS,
    maxQueuedTasks: MAX_QUEUE,

    lastUpdated: now(),

    platform: process.platform,
    nodeVersion: process.version,
  };
}


function getPublicConfig() {
  return {
    name: APP_NAME,
    version: VERSION,

    mode: 'read-only',
    readOnly: true,

    features: {
      repositoryValidation: true,
      securityAudit: true,
      syntaxCheck: true,
      fileCatalog: true,

      taskDetails: true,
      individualCancellation: true,
      bulkCancellation: true,

      arbitraryShellExecution: false,
      arbitraryCodeExecution: false,
      automaticDeployment: false,
      automaticGitPush: false,
      fileMutationAPI: false,
    },

    allowedTasks: Object.keys(ALLOWED_TASKS),

    limits: {
      maxRequestBodyBytes: MAX_BODY_BYTES,
      maxConcurrentTasks: MAX_CONCURRENT_TASKS,
      maxQueuedTasks: MAX_QUEUE,
      taskTimeoutMs: TASK_TIMEOUT_MS,
      maxTaskHistory: MAX_TASKS,
    },
  };
}


/* ============================================================
   24. TASK ROUTE HELPERS
   ============================================================ */

function getTaskIdFromPath(pathname, suffix = '') {
  const prefix = '/api/agent/tasks/';

  if (!pathname.startsWith(prefix)) {
    return null;
  }

  let value = pathname.slice(prefix.length);

  if (suffix) {
    if (!value.endsWith(suffix)) {
      return null;
    }

    value = value.slice(0, -suffix.length);
  }

  if (
    !value ||
    value.includes('/') ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  ) {
    return null;
  }

  return value;
}


/* ============================================================
   25. API ROUTES
   ============================================================ */

async function handleApi(req, res, url) {
  const pathname = url.pathname;

  // ----------------------------------------------------------
  // GET: Agent status
  // ----------------------------------------------------------

  if (
    req.method === 'GET' &&
    pathname === '/api/agent/status'
  ) {
    jsonResponse(res, 200, getStatus());
    return;
  }

  // ----------------------------------------------------------
  // GET: Public agent configuration
  // ----------------------------------------------------------

  if (
    req.method === 'GET' &&
    pathname === '/api/agent/config'
  ) {
    jsonResponse(res, 200, getPublicConfig());
    return;
  }

  // ----------------------------------------------------------
  // GET: Task history
  // ----------------------------------------------------------

  if (
    req.method === 'GET' &&
    pathname === '/api/agent/tasks'
  ) {
    jsonResponse(res, 200, {
      tasks: listTasks(),
      counts: countStatuses(),
    });

    return;
  }

  // ----------------------------------------------------------
  // GET: Individual task details
  // ----------------------------------------------------------

  if (
    req.method === 'GET' &&
    pathname.startsWith('/api/agent/tasks/')
  ) {
    const taskId = getTaskIdFromPath(pathname);

    if (!taskId) {
      errorResponse(res, 400, 'Invalid task identifier.');
      return;
    }

    const task = tasks.get(taskId);

    if (!task) {
      errorResponse(res, 404, 'Task not found.');
      return;
    }

    jsonResponse(res, 200, {
      task: serializeTask(task),
    });

    return;
  }

  // ----------------------------------------------------------
  // POST: Individual task cancellation
  // ----------------------------------------------------------

  if (
    req.method === 'POST' &&
    pathname.startsWith('/api/agent/tasks/') &&
    pathname.endsWith('/cancel')
  ) {
    const taskId = getTaskIdFromPath(pathname, '/cancel');

    if (!taskId) {
      errorResponse(res, 400, 'Invalid task identifier.');
      return;
    }

    const task = tasks.get(taskId);

    if (!task) {
      errorResponse(res, 404, 'Task not found.');
      return;
    }

    const cancelled = cancelTask(task);

    jsonResponse(res, cancelled ? 200 : 409, {
      message: cancelled
        ? 'Task cancellation requested.'
        : 'Task is not cancellable.',

      task: serializeTask(task),
    });

    return;
  }

  // ----------------------------------------------------------
  // POST: Task submission
  // ----------------------------------------------------------

  if (
    req.method === 'POST' &&
    pathname === '/api/agent/tasks'
  ) {
    const body = await readJsonBody(req);

    if (body.readOnly === false) {
      errorResponse(
        res,
        403,
        'Write-enabled tasks are not supported.'
      );

      return;
    }

    const type = normalizeTaskType(
      body.type ||
      body.taskType ||
      body.task
    );

    if (!type) {
      errorResponse(
        res,
        400,
        'Choose a supported task: validate, audit, check, or catalog.'
      );

      return;
    }

    let description;

    try {
      description = normalizeDescription(
        body.description ||
        (typeof body.task === 'string' ? body.task : type)
      );
    } catch (error) {
      errorResponse(res, 400, error.message);
      return;
    }

    let task;

    try {
      task = createTask(type, description);
    } catch (error) {
      errorResponse(
        res,
        error.statusCode || (stopping ? 503 : 429),
        error.message
      );

      return;
    }

    jsonResponse(res, 202, {
      message: 'Task accepted.',
      task: serializeTask(task),
    });

    return;
  }

  // ----------------------------------------------------------
  // POST: Security audit
  // ----------------------------------------------------------

  if (
    req.method === 'POST' &&
    pathname === '/api/agent/audit'
  ) {
    await readJsonBody(req);

    let task;

    try {
      task = createTask('audit', 'Security audit');
    } catch (error) {
      errorResponse(
        res,
        error.statusCode || (stopping ? 503 : 429),
        error.message
      );

      return;
    }

    jsonResponse(res, 202, {
      message: 'Security audit queued.',
      task: serializeTask(task),
    });

    return;
  }

  // ----------------------------------------------------------
  // POST: Syntax check
  // ----------------------------------------------------------

  if (
    req.method === 'POST' &&
    pathname === '/api/agent/check'
  ) {
    await readJsonBody(req);

    let task;

    try {
      task = createTask('check', 'Syntax check');
    } catch (error) {
      errorResponse(
        res,
        error.statusCode || (stopping ? 503 : 429),
        error.message
      );

      return;
    }

    jsonResponse(res, 202, {
      message: 'Syntax check queued.',
      task: serializeTask(task),
    });

    return;
  }

  // ----------------------------------------------------------
  // POST: Existing cancellation endpoint
  // ----------------------------------------------------------

  if (
    req.method === 'POST' &&
    pathname === '/api/agent/cancel'
  ) {
    const body = await readJsonBody(req);

    const requestedId =
      typeof body.taskId === 'string'
        ? body.taskId.trim()
        : null;

    if (
      requestedId &&
      !tasks.has(requestedId)
    ) {
      errorResponse(res, 404, 'Task not found.');
      return;
    }

    let cancelled = 0;

    for (const task of tasks.values()) {
      if (
        requestedId &&
        task.id !== requestedId
      ) {
        continue;
      }

      if (cancelTask(task)) {
        cancelled += 1;
      }
    }

    jsonResponse(res, 200, {
      message: cancelled
        ? 'Cancellation requested.'
        : 'No cancellable tasks found.',

      cancelled,
      counts: countStatuses(),
    });

    return;
  }

  errorResponse(res, 404, 'API endpoint not found.');
}


/* ============================================================
   26. STATIC FILE PATH VALIDATION
   ============================================================ */

function resolvePublicFile(urlPath) {
  let decoded;

  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null;
  }

  if (
    decoded.includes('\0') ||
    decoded.includes('\\') ||
    decoded.includes(':') ||
    /[\r\n]/.test(decoded)
  ) {
    return null;
  }

  const segments = decoded.split('/');

  if (
    segments.some(segment =>
      segment === '..' ||
      segment.startsWith('.')
    )
  ) {
    return null;
  }

  const relative = decoded === '/'
    ? 'index.html'
    : decoded.replace(/^\/+/, '');

  const publicRoot = path.resolve(PUBLIC_DIR);
  const target = path.resolve(publicRoot, relative);

  if (
    target !== publicRoot &&
    !isInsideDirectory(publicRoot, target)
  ) {
    return null;
  }

  return target;
}


/* ============================================================
   27. STATIC FILE RESPONSE
   ============================================================ */

async function serveStatic(req, res, url) {
  if (
    req.method !== 'GET' &&
    req.method !== 'HEAD'
  ) {
    errorResponse(res, 405, 'Method not allowed.');
    return;
  }

  const target = resolvePublicFile(url.pathname);

  if (!target) {
    errorResponse(res, 400, 'Invalid file path.');
    return;
  }

  let realFile;
  let realPublicRoot;

  try {
    [realFile, realPublicRoot] = await Promise.all([
      fs.promises.realpath(target),
      fs.promises.realpath(PUBLIC_DIR),
    ]);
  } catch {
    errorResponse(res, 404, 'Resource not found.');
    return;
  }

  if (!isInsideDirectory(realPublicRoot, realFile)) {
    errorResponse(
      res,
      403,
      'File is outside the public directory.'
    );

    return;
  }

  let fileHandle;

  try {
    const noFollow = fs.constants.O_NOFOLLOW || 0;

    fileHandle = await fs.promises.open(
      realFile,
      fs.constants.O_RDONLY | noFollow
    );

    const stat = await fileHandle.stat();

    if (!stat.isFile()) {
      await fileHandle.close();
      errorResponse(res, 404, 'Resource not found.');
      return;
    }

    const extension = path.extname(realFile).toLowerCase();
    const mime = MIME_TYPES[extension];

    if (!mime) {
      await fileHandle.close();
      errorResponse(res, 403, 'File type is not served.');
      return;
    }

    const headers = {
      'Content-Type': mime,
      'Content-Length': stat.size,

      'Cache-Control':
        extension === '.html'
          ? 'no-store'
          : 'public, max-age=300',

      ...securityHeaders(),

      'Content-Security-Policy':
        "default-src 'self'; " +
        "script-src 'self' 'unsafe-inline'; " +
        "style-src 'self' 'unsafe-inline'; " +
        "img-src 'self' data:; " +
        "font-src 'self'; " +
        "connect-src 'self'; " +
        "object-src 'none'; " +
        "base-uri 'self'; " +
        "frame-ancestors 'none'; " +
        "form-action 'self'",
    };

    res.writeHead(200, headers);

    if (req.method === 'HEAD') {
      await fileHandle.close();
      res.end();
      return;
    }

    const stream = fileHandle.createReadStream({
      autoClose: true,
    });

    stream.on('error', error => {
      log('warn', 'Static file stream failed', {
        message: redactOutput(error.message),
      });

      if (!res.headersSent) {
        errorResponse(
          res,
          500,
          'Unable to read resource.'
        );
      } else if (!res.destroyed) {
        res.destroy();
      }
    });

    stream.pipe(res);

  } catch (error) {
    if (fileHandle) {
      await fileHandle.close().catch(() => {});
    }

    log('warn', 'Static file access failed', {
      message: redactOutput(error.message),
    });

    if (!res.headersSent && !res.destroyed) {
      errorResponse(res, 404, 'Resource not found.');
    }
  }
}


/* ============================================================
   28. REQUEST HANDLER
   ============================================================ */

async function handleRequest(req, res) {
  const url = getUrl(req);

  if (!url) {
    errorResponse(res, 400, 'Invalid request URL.');
    return;
  }

  if (!applyCors(req, res)) {
    errorResponse(res, 403, 'Origin is not allowed.');
    return;
  }

  if (!ALLOWED_METHODS.has(req.method)) {
    errorResponse(res, 405, 'Method not allowed.');
    return;
  }

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Cache-Control': 'no-store',
      'Content-Length': '0',
      ...securityHeaders(),
    });

    res.end();
    return;
  }

  if (stopping) {
    errorResponse(res, 503, 'Server is shutting down.');
    return;
  }

  if (url.pathname.startsWith('/api/')) {
    if (!authorized(req)) {
      errorResponse(
        res,
        401,
        'Authentication required.'
      );

      return;
    }

    await handleApi(req, res, url);
    return;
  }

  await serveStatic(req, res, url);
}


/* ============================================================
   29. HTTP SERVER FACTORY
   ============================================================ */

function createServer() {
  const httpServer = http.createServer(
    (req, res) => {
      handleRequest(req, res).catch(error => {
        log('error', 'Request handler failed', {
          message: redactOutput(error.message),
          method: req.method,
          pathname: getUrl(req)?.pathname || 'unknown',
        });

        if (!res.headersSent && !res.destroyed) {
          errorResponse(
            res,
            error.statusCode || 500,
            error.statusCode
              ? error.message
              : 'Request failed.'
          );
        } else if (!res.destroyed) {
          res.destroy();
        }
      });
    }
  );

  httpServer.requestTimeout = REQUEST_TIMEOUT_MS;

  httpServer.headersTimeout = Math.min(
    REQUEST_TIMEOUT_MS,
    15000
  );

  httpServer.keepAliveTimeout = 5000;
  httpServer.maxRequestsPerSocket = 100;

  httpServer.on('clientError', (_error, socket) => {
    if (socket.writable) {
      socket.end(
        'HTTP/1.1 400 Bad Request\r\n' +
        'Connection: close\r\n\r\n'
      );
    }
  });

  httpServer.on('error', error => {
    log('error', 'HTTP server error', {
      message: redactOutput(error.message),
    });

    process.exitCode = 1;
  });

  return httpServer;
}


/* ============================================================
   30. STARTUP VALIDATION
   ============================================================ */

function validateStartupConfiguration() {
  if (!PYTHON) {
    throw new Error(
      'PYTHON_EXECUTABLE cannot be empty.'
    );
  }

  let repositoryStat;
  let publicStat;

  try {
    repositoryStat = fs.statSync(REPOSITORY_ROOT);
  } catch {
    throw new Error(
      'Configured repository root does not exist.'
    );
  }

  if (!repositoryStat.isDirectory()) {
    throw new Error(
      'Configured repository root is not a directory.'
    );
  }

  try {
    publicStat = fs.statSync(PUBLIC_DIR);
  } catch {
    throw new Error(
      `Dashboard public directory not found: ${PUBLIC_DIR}`
    );
  }

  if (!publicStat.isDirectory()) {
    throw new Error(
      'Dashboard public path is not a directory.'
    );
  }

  if (!isLoopback(HOST) && !API_TOKEN) {
    throw new Error(
      'Non-loopback binding requires API_TOKEN. ' +
      'Refusing unsafe network exposure.'
    );
  }

  if (
    !isLoopback(HOST) &&
    Buffer.byteLength(API_TOKEN, 'utf8') < 32
  ) {
    throw new Error(
      'For non-loopback binding, API_TOKEN must contain at least 32 bytes.'
    );
  }

  if (
    API_TOKEN &&
    Buffer.byteLength(API_TOKEN, 'utf8') < 16
  ) {
    throw new Error(
      'API_TOKEN must contain at least 16 bytes when configured.'
    );
  }

  if (!READ_ONLY) {
    throw new Error(
      'This release supports read-only operation only. ' +
      'Set MEDORBITS_READ_ONLY=true.'
    );
  }

  if (
    !isLoopback(HOST) &&
    CORS_ORIGINS.size === 0
  ) {
    log(
      'warn',
      'Network binding enabled without CORS origins. Browser cross-origin access is disabled.'
    );
  }
}


/* ============================================================
   31. GRACEFUL SHUTDOWN
   ============================================================ */

function shutdown(signal = 'MANUAL') {
  if (shutdownPromise) {
    return shutdownPromise;
  }

  shutdownPromise = new Promise(resolve => {
    stopping = true;

    log('info', 'Shutdown requested', {
      signal,
    });

    for (const task of tasks.values()) {
      if (task.status === 'queued') {
        task.status = 'cancelled';
        task.completedAt = now();
        task.durationMs = 0;
        task.message = 'Cancelled during server shutdown.';
      }
    }

    for (const [id, child] of runningChildren.entries()) {
      const task = tasks.get(id);

      if (task && task.status === 'running') {
        task.status = 'cancelled';
        task.completedAt = now();
        task.message = 'Cancelled during server shutdown.';
      }

      terminateChild(child);
    }

    if (!server) {
      resolve();
      return;
    }

    const shutdownTimer = setTimeout(() => {
      log('warn', 'Forcing shutdown after grace period.');

      server.closeAllConnections?.();

      resolve();
    }, SHUTDOWN_GRACE_MS);

    shutdownTimer.unref();

    server.close(() => {
      clearTimeout(shutdownTimer);

      log('info', 'HTTP server closed.');

      resolve();
    });

    server.closeIdleConnections?.();
  });

  return shutdownPromise;
}


/* ============================================================
   32. SERVER STARTUP
   ============================================================ */

function start() {
  if (server) {
    throw new Error(
      'Server has already been started.'
    );
  }

  validateStartupConfiguration();

  const httpServer = createServer();

  server = httpServer;

  httpServer.listen(PORT, HOST, () => {
    const address = httpServer.address();

    log('info', `${APP_NAME} ${VERSION} started`, {
      address: typeof address === 'object' && address
        ? address.address
        : HOST,

      port: typeof address === 'object' && address
        ? address.port
        : PORT,

      repository: REPOSITORY_ROOT,
      readOnly: true,
      platform: os.platform(),
      nodeVersion: process.version,
      authentication: Boolean(API_TOKEN),
    });
  });

  process.once('SIGINT', () => {
    shutdown('SIGINT')
      .then(() => {
        process.exitCode = 0;
      })
      .catch(error => {
        log('error', 'Shutdown failed', {
          message: redactOutput(error.message),
        });

        process.exitCode = 1;
      });
  });

  process.once('SIGTERM', () => {
    shutdown('SIGTERM')
      .then(() => {
        process.exitCode = 0;
      })
      .catch(error => {
        log('error', 'Shutdown failed', {
          message: redactOutput(error.message),
        });

        process.exitCode = 1;
      });
  });

  return httpServer;
}


/* ============================================================
   33. MODULE EXPORTS
   ============================================================ */

export {
  VERSION,
  APP_NAME,
  ALLOWED_TASKS,

  normalizeTaskType,
  normalizeDescription,

  getStatus,
  getPublicConfig,

  createServer,
  start,
  shutdown,
};


/* ============================================================
   34. DIRECT EXECUTION
   ============================================================ */

const isDirectExecution =
  process.argv[1] &&
  path.resolve(process.argv[1]) === MODULE_FILE;

if (isDirectExecution) {
  try {
    start();
  } catch (error) {
    console.error(
      `[FATAL] ${redactOutput(error.message)}`
    );

    process.exitCode = 1;
  }
}
