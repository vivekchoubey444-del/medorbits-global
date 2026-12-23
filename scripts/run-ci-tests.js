#!/usr/bin/env node

// =============================================================================
// MEDORBITS GLOBAL
// =============================================================================
//
// File: scripts/run-ci-tests.js
// Version: 2.0.0
// Policy: MO-CI-TEST-RUNNER-002
//
// PURPOSE
//   - Load and validate tests/ci-suite.json.
//   - Execute only explicitly approved test files.
//   - Validate Node.js and npm runtime requirements.
//   - Reject missing files, duplicate entries and unsafe paths.
//   - Reject symlink-based repository path escapes.
//   - Preload the dedicated test environment.
//   - Execute approved tests sequentially using node:test.
//   - Enforce per-test execution timeouts.
//   - Capture bounded and redacted process output.
//   - Generate structured JSON reports and execution logs.
//   - Return non-zero exit codes for unsuccessful execution.
//   - Handle SIGINT and SIGTERM gracefully.
//
// REQUIREMENTS
//   - Node.js >= 22.19.0
//   - npm >= 10.9.0
//   - ESM project configuration
//
// CONFIGURATION
//   tests/ci-suite.json
//
// TEST SETUP
//   tests/setup.js
//
// EXECUTION
//   npm test
//   npm run test:ci
//   node scripts/run-ci-tests.js
//
// SECURITY
//   - No shell command execution.
//   - No automatic test promotion.
//   - No automatic database creation or reset.
//   - Production execution is rejected.
//   - Test paths must remain inside the repository.
// =============================================================================

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';

// =============================================================================
// Paths and constants
// =============================================================================

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(SCRIPT_DIR, '..');

const CONFIG_PATH = path.join(
  PROJECT_ROOT,
  'tests',
  'ci-suite.json'
);

const PACKAGE_PATH = path.join(
  PROJECT_ROOT,
  'package.json'
);

const SCRIPT_NAME = 'MedOrbits CI Test Runner';
const SCRIPT_VERSION = '2.0.0';

const DEFAULT_TIMEOUT_MS = 120_000;
const DEFAULT_OUTPUT_LIMIT = 100_000;
const FORCE_KILL_DELAY_MS = 5_000;

const PRODUCTION_ENVIRONMENTS = new Set([
  'production',
  'prod'
]);

const APPROVED_EXTENSIONS = new Set([
  '.js',
  '.mjs',
  '.cjs'
]);

const state = {
  running: false,
  interrupted: false,
  activeChild: null,
  activeTimers: new Set(),
  results: [],
  logs: [],
  startedAt: null,
  finishedAt: null,
  config: null,
  approvedFiles: [],
  failure: null
};

// =============================================================================
// Logging
// =============================================================================

function log(level, message) {
  const timestamp = new Date().toISOString();

  const line =
    `[${timestamp}] [${level.toUpperCase()}] ${message}`;

  state.logs.push(line);

  process.stdout.write(`${line}\n`);
}

function info(message) {
  log('info', message);
}

function success(message) {
  log('success', message);
}

function warning(message) {
  log('warning', message);
}

function error(message) {
  log('error', message);
}

// =============================================================================
// General helpers
// =============================================================================

function isObject(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value)
  );
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function truncateOutput(value, limit = DEFAULT_OUTPUT_LIMIT) {
  if (value.length <= limit) {
    return value;
  }

  return (
    `${value.slice(0, limit)}\n` +
    '[Output truncated]'
  );
}

function redactOutput(value) {
  if (typeof value !== 'string') {
    return '';
  }

  return value
    .replace(
      /((?:password|passwd|secret|token|api[_-]?key|authorization)\s*[:=]\s*)[^\s,;]+/gi,
      '$1[REDACTED]'
    )
    .replace(
      /\b(Bearer)\s+[A-Za-z0-9._~+/=-]+/gi,
      '$1 [REDACTED]'
    )
    .replace(
      /\b(postgres(?:ql)?:\/\/)[^@\s]+@/gi,
      '$1[REDACTED]@'
    );
}

function createResult(
  name,
  status,
  durationMs,
  details = {}
) {
  return {
    name,
    status,
    durationMs: Number(durationMs.toFixed(2)),
    ...details
  };
}

function parseVersion(value, label) {
  assert(
    typeof value === 'string',
    `${label} version must be a string.`
  );

  const normalized = value.trim().replace(/^v/, '');

  const match = normalized.match(
    /^(\d+)\.(\d+)\.(\d+)(?:[-+][0-9A-Za-z.-]+)?$/
  );

  assert(
    match,
    `Unable to parse ${label} version: ${value}`
  );

  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3])
  };
}

function versionAtLeast(actual, required) {
  if (actual.major !== required.major) {
    return actual.major > required.major;
  }

  if (actual.minor !== required.minor) {
    return actual.minor > required.minor;
  }

  return actual.patch >= required.patch;
}

// =============================================================================
// Repository path security
// =============================================================================

function isInsideRepository(candidate) {
  const relative = path.relative(
    PROJECT_ROOT,
    candidate
  );

  return (
    relative === '' ||
    (
      relative !== '..' &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative)
    )
  );
}

function assertNoSymlinkComponents(candidate) {
  const absolute = path.resolve(candidate);

  assert(
    isInsideRepository(absolute),
    `Path escapes repository root: ${candidate}`
  );

  const relative = path.relative(
    PROJECT_ROOT,
    absolute
  );

  const rootStat = fs.lstatSync(PROJECT_ROOT);

  assert(
    !rootStat.isSymbolicLink(),
    'Repository root must not be a symlink.'
  );

  let current = PROJECT_ROOT;

  for (const segment of relative.split(path.sep)) {
    if (!segment) {
      continue;
    }

    current = path.join(current, segment);

    if (!fs.existsSync(current)) {
      break;
    }

    const metadata = fs.lstatSync(current);

    assert(
      !metadata.isSymbolicLink(),
      `Symlinks are not permitted: ${current}`
    );
  }
}

function resolveRepositoryPath(relativePath, label) {
  assert(
    typeof relativePath === 'string' &&
      relativePath.trim() !== '',
    `${label}: path must be a non-empty string.`
  );

  assert(
    !path.isAbsolute(relativePath),
    `${label}: absolute paths are forbidden.`
  );

  assert(
    !relativePath.includes('\\'),
    `${label}: use POSIX path separators.`
  );

  assert(
    !relativePath.startsWith('/'),
    `${label}: paths must be repository-relative.`
  );

  const segments = relativePath.split('/');

  assert(
    segments.every(
      (segment) =>
        segment !== '' &&
        segment !== '.' &&
        segment !== '..'
    ),
    `${label}: unsafe or non-canonical path: ${relativePath}`
  );

  assert(
    !segments[0].includes(':'),
    `${label}: drive-qualified paths are forbidden.`
  );

  const candidate = path.resolve(
    PROJECT_ROOT,
    ...segments
  );

  assert(
    isInsideRepository(candidate),
    `${label}: path escapes repository root.`
  );

  assertNoSymlinkComponents(candidate);

  return candidate;
}

function resolveExistingRegularFile(relativePath, label) {
  const candidate = resolveRepositoryPath(
    relativePath,
    label
  );

  assert(
    fs.existsSync(candidate),
    `${label}: file does not exist: ${relativePath}`
  );

  const metadata = fs.lstatSync(candidate);

  assert(
    metadata.isFile() && !metadata.isSymbolicLink(),
    `${label}: expected a regular file: ${relativePath}`
  );

  assert(
    fs.accessSync(candidate, fs.constants.R_OK) === undefined,
    `${label}: file is not readable: ${relativePath}`
  );

  const realPath = fs.realpathSync(candidate);

  assert(
    isInsideRepository(realPath),
    `${label}: resolved file escapes repository root.`
  );

  return candidate;
}

// =============================================================================
// Configuration loading
// =============================================================================

function loadJsonFile(filePath, label) {
  assert(
    fs.existsSync(filePath),
    `${label} does not exist: ${filePath}`
  );

  const metadata = fs.lstatSync(filePath);

  assert(
    metadata.isFile() && !metadata.isSymbolicLink(),
    `${label} must be a regular non-symlink file.`
  );

  let content;

  try {
    content = fs.readFileSync(filePath, 'utf8');
  } catch (cause) {
    throw new Error(
      `Unable to read ${label}: ${cause.message}`,
      { cause }
    );
  }

  try {
    return JSON.parse(content);
  } catch (cause) {
    throw new Error(
      `Invalid JSON in ${label}: ${cause.message}`,
      { cause }
    );
  }
}

function loadConfiguration() {
  const config = loadJsonFile(
    CONFIG_PATH,
    'CI test configuration'
  );

  assert(
    isObject(config),
    'CI test configuration must be a JSON object.'
  );

  assert(
    typeof config.schemaVersion === 'string',
    'Configuration schemaVersion is required.'
  );

  assert(
    typeof config.name === 'string' &&
      config.name.trim() !== '',
    'Configuration name is required.'
  );

  assert(
    isObject(config.project),
    'Configuration project object is required.'
  );

  assert(
    isObject(config.execution),
    'Configuration execution object is required.'
  );

  assert(
    isObject(config.verified),
    'Configuration verified object is required.'
  );

  assert(
    isObject(config.validation),
    'Configuration validation object is required.'
  );

  assert(
    isObject(config.reporting),
    'Configuration reporting object is required.'
  );

  assert(
    Array.isArray(config.verified.files),
    'verified.files must be an array.'
  );

  assert(
    config.verified.files.length > 0,
    'Approved test suite cannot be empty.'
  );

  state.config = config;

  return config;
}

// =============================================================================
// Runtime validation
// =============================================================================

function validateRuntime(config) {
  const minimumNode = parseVersion(
    config.project.minimumNodeVersion,
    'Node.js'
  );

  const actualNode = parseVersion(
    process.versions.node,
    'Node.js'
  );

  assert(
    versionAtLeast(actualNode, minimumNode),
    `Node.js ${process.versions.node} is below ` +
      `the required version ${config.project.minimumNodeVersion}.`
  );

  const npmMinimum = '10.9.0';

  let npmVersionOutput;

  try {
    npmVersionOutput = process.env.npm_config_user_agent
      ?.match(/npm\/([0-9]+\.[0-9]+\.[0-9]+)/)?.[1];
  } catch {
    npmVersionOutput = undefined;
  }

  if (!npmVersionOutput) {
    info(
      'npm version is not available from npm_config_user_agent; ' +
      'checking npm directly.'
    );

    npmVersionOutput = null;
  }

  return {
    nodeVersion: process.versions.node,
    npmMinimum,
    npmVersionFromAgent: npmVersionOutput
  };
}

async function checkNpmVersion(minimumVersion) {
  const result = await runProcess({
    name: 'npm version check',
    command: process.platform === 'win32' ? 'npm.cmd' : 'npm',
    args: ['--version'],
    timeoutMs: 15_000,
    optional: false
  });

  if (result.status !== 'passed') {
    throw new Error(
      `Unable to validate npm version: ${result.status}`
    );
  }

  const output = result.stdout.trim();

  const actual = parseVersion(output, 'npm');
  const minimum = parseVersion(minimumVersion, 'npm');

  assert(
    versionAtLeast(actual, minimum),
    `npm ${output} is below the required version ${minimumVersion}.`
  );

  success(`npm version ${output} meets requirements.`);

  return output;
}

// =============================================================================
// Approved test-file validation
// =============================================================================

function getApprovedFilePath(entry, index) {
  if (typeof entry === 'string') {
    return entry;
  }

  if (
    isObject(entry) &&
    typeof entry.path === 'string'
  ) {
    return entry.path;
  }

  throw new Error(
    `verified.files[${index}] must be a path string ` +
    'or an object containing a path property.'
  );
}

function validateApprovedFiles(config) {
  const files = config.verified.files;
  const seen = new Set();
  const validated = [];

  const extensions = Array.isArray(
    config.validation.requireApprovedExtensions
  )
    ? new Set(config.validation.requireApprovedExtensions)
    : APPROVED_EXTENSIONS;

  for (let index = 0; index < files.length; index += 1) {
    const relativePath = getApprovedFilePath(
      files[index],
      index
    );

    assert(
      !seen.has(relativePath),
      `Duplicate approved test entry: ${relativePath}`
    );

    seen.add(relativePath);

    const extension = path.posix.extname(relativePath);

    assert(
      extensions.has(extension),
      `Unsupported test file extension: ${relativePath}`
    );

    const candidate = resolveExistingRegularFile(
      relativePath,
      `Approved test ${index + 1}`
    );

    validated.push({
      path: relativePath,
      absolutePath: candidate
    });
  }

  assert(
    validated.length > 0,
    'No valid approved test files were found.'
  );

  state.approvedFiles = validated;

  success(
    `Validated ${validated.length} approved test files.`
  );

  return validated;
}

// =============================================================================
// Test setup validation
// =============================================================================

function validateSetupFile(config) {
  const setupFiles = config.execution.setupFiles ?? [];

  assert(
    Array.isArray(setupFiles),
    'execution.setupFiles must be an array.'
  );

  const setupPaths = setupFiles.map(
    (relativePath, index) =>
      resolveExistingRegularFile(
        relativePath,
        `Setup file ${index + 1}`
      )
  );

  return setupPaths;
}

// =============================================================================
// Process execution
// =============================================================================

function runProcess({
  name,
  command,
  args,
  cwd = PROJECT_ROOT,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  optional = false,
  env = {}
}) {
  return new Promise((resolve) => {
    const startedAt = performance.now();

    let stdout = '';
    let stderr = '';
    let settled = false;
    let timedOut = false;

    if (state.interrupted) {
      resolve(
        createResult(name, 'interrupted', 0)
      );
      return;
    }

    info(`Starting: ${name}`);

    let child;

    try {
      child = spawn(
        command,
        args,
        {
          cwd,
          env: {
            ...process.env,
            CI: 'true',
            FORCE_COLOR: '0',
            ...env
          },
          shell: false,
          windowsHide: true,
          stdio: ['ignore', 'pipe', 'pipe']
        }
      );
    } catch (cause) {
      resolve(
        createResult(name, 'failed', 0, {
          error: cause.message,
          optional
        })
      );
      return;
    }

    state.activeChild = child;

    const timer = setTimeout(() => {
      timedOut = true;

      error(`Timeout reached: ${name}`);

      child.kill('SIGTERM');

      const forceKill = setTimeout(() => {
        if (state.activeChild === child) {
          child.kill('SIGKILL');
        }
      }, FORCE_KILL_DELAY_MS);

      forceKill.unref();
      state.activeTimers.add(forceKill);
    }, timeoutMs);

    state.activeTimers.add(timer);

    function appendOutput(current, chunk) {
      return truncateOutput(
        current + chunk.toString('utf8')
      );
    }

    child.stdout.on('data', (chunk) => {
      stdout = appendOutput(stdout, chunk);
    });

    child.stderr.on('data', (chunk) => {
      stderr = appendOutput(stderr, chunk);
    });

    function finish(status, details = {}) {
      if (settled) {
        return;
      }

      settled = true;

      clearTimeout(timer);
      state.activeTimers.delete(timer);

      if (state.activeChild === child) {
        state.activeChild = null;
      }

      const durationMs =
        performance.now() - startedAt;

      const result = createResult(
        name,
        status,
        durationMs,
        {
          stdout: redactOutput(stdout),
          stderr: redactOutput(stderr),
          optional,
          ...details
        }
      );

      state.results.push(result);

      if (status === 'passed') {
        success(
          `${name}: passed (${durationMs.toFixed(0)} ms)`
        );
      } else {
        error(
          `${name}: ${status} (${durationMs.toFixed(0)} ms)`
        );
      }

      resolve(result);
    }

    child.on('error', (cause) => {
      finish('failed', {
        error: cause.message
      });
    });

    child.on('close', (code, signal) => {
      if (state.interrupted) {
        finish('interrupted', {
          exitCode: code,
          signal
        });
        return;
      }

      if (timedOut) {
        finish('timeout', {
          exitCode: code,
          signal
        });
        return;
      }

      finish(
        code === 0 ? 'passed' : 'failed',
        {
          exitCode: code,
          signal
        }
      );
    });
  });
}

// =============================================================================
// Test execution
// =============================================================================

async function executeApprovedTests(config, setupPaths) {
  const execution = config.execution;

  const timeoutMs =
    Number(execution.timeoutSeconds) * 1000 ||
    DEFAULT_TIMEOUT_MS;

  assert(
    Number.isFinite(timeoutMs) &&
      timeoutMs > 0 &&
      timeoutMs <= 3_600_000,
    'execution.timeoutSeconds must be between 1 and 3600.'
  );

  const nodeCommand = [
    ...setupPaths.flatMap((setupPath) => [
      '--import',
      path.relative(PROJECT_ROOT, setupPath)
    ]),
    '--test'
  ];

  const results = [];

  for (const testFile of state.approvedFiles) {
    if (state.interrupted) {
      break;
    }

    const args = [
      ...nodeCommand,
      testFile.path
    ];

    const result = await runProcess({
      name: `Approved test: ${testFile.path}`,
      command: process.execPath,
      args,
      timeoutMs,
      optional: false,
      env: {
        NODE_ENV: 'test',
        TZ: 'UTC'
      }
    });

    results.push(result);

    if (result.status !== 'passed') {
      const stopOnFailure =
        execution.stopOnFailure !== false;

      if (stopOnFailure) {
        warning(
          'Stopping approved test execution after the first failure.'
        );
        break;
      }
    }
  }

  return results;
}

// =============================================================================
// Report output security
// =============================================================================

function ensureSafeOutputDirectory(relativeFilePath) {
  const segments = relativeFilePath.split('/');

  assert(
    segments.length >= 2,
    `Output path must include a directory: ${relativeFilePath}`
  );

  const directorySegments = segments.slice(0, -1);

  let current = PROJECT_ROOT;

  for (const segment of directorySegments) {
    assert(
      segment &&
        segment !== '.' &&
        segment !== '..' &&
        !segment.includes('\\'),
      `Unsafe output directory segment: ${segment}`
    );

    current = path.join(current, segment);

    if (!fs.existsSync(current)) {
      fs.mkdirSync(current);
    }

    const metadata = fs.lstatSync(current);

    assert(
      metadata.isDirectory() &&
        !metadata.isSymbolicLink(),
      `Output directory must be a real directory: ${current}`
    );
  }

  return path.join(
    PROJECT_ROOT,
    ...segments
  );
}

function writeFileAtomically(filePath, content) {
  const temporaryPath =
    `${filePath}.${process.pid}.tmp`;

  try {
    fs.writeFileSync(
      temporaryPath,
      content,
      {
        encoding: 'utf8',
        flag: 'wx',
        mode: 0o600
      }
    );

    fs.renameSync(
      temporaryPath,
      filePath
    );
  } catch (cause) {
    try {
      if (fs.existsSync(temporaryPath)) {
        fs.unlinkSync(temporaryPath);
      }
    } catch {
      // Preserve the original write failure.
    }

    throw cause;
  }
}

function buildReport() {
  const counts = {
    total: state.results.length,
    passed: 0,
    failed: 0,
    timeout: 0,
    interrupted: 0,
    skipped: 0
  };

  for (const result of state.results) {
    if (Object.hasOwn(counts, result.status)) {
      counts[result.status] += 1;
    }
  }

  const approvedCount = state.approvedFiles.length;

  const executedCount = state.results.length;

  const pendingCount =
    state.config?.pending?.execution?.enabled === true
      ? null
      : 'not executed';

  const durationMs =
    state.startedAt && state.finishedAt
      ? Number(
          (state.finishedAt - state.startedAt).toFixed(2)
        )
      : 0;

  return {
    reportVersion: '1.0.0',
    runner: {
      name: SCRIPT_NAME,
      version: SCRIPT_VERSION,
      nodeVersion: process.versions.node,
      platform: process.platform,
      architecture: process.arch
    },
    suite: {
      name: state.config?.name ?? 'unknown',
      schemaVersion:
        state.config?.schemaVersion ?? 'unknown',
      approvedCount,
      executedCount,
      pendingCount
    },
    summary: {
      ...counts,
      durationMs,
      successful:
        counts.failed === 0 &&
        counts.timeout === 0 &&
        counts.interrupted === 0 &&
        executedCount === approvedCount &&
        !state.interrupted
    },
    approvedFiles: state.approvedFiles.map(
      (item) => item.path
    ),
    results: state.results,
    failure: state.failure,
    startedAt: state.startedAt
      ? new Date(
          Date.now() -
          (performance.now() - state.startedAt)
        ).toISOString()
      : null,
    finishedAt: new Date().toISOString()
  };
}

function writeReports(report) {
  const reporting = state.config.reporting;

  if (reporting.enabled === false) {
    warning('Report generation is disabled by configuration.');
    return;
  }

  const jsonOutput = reporting.jsonOutput;
  const logOutput = reporting.logOutput;

  if (
    Array.isArray(reporting.formats) &&
    reporting.formats.includes('json')
  ) {
    assert(
      typeof jsonOutput === 'string' &&
        jsonOutput.trim() !== '',
      'reporting.jsonOutput must be configured.'
    );

    const reportPath = ensureSafeOutputDirectory(
      jsonOutput
    );

    writeFileAtomically(
      reportPath,
      `${JSON.stringify(report, null, 2)}\n`
    );

    success(`JSON report written: ${jsonOutput}`);
  }

  if (
    typeof logOutput === 'string' &&
    logOutput.trim() !== ''
  ) {
    const logPath = ensureSafeOutputDirectory(
      logOutput
    );

    writeFileAtomically(
      logPath,
      `${state.logs.join('\n')}\n`
    );

    success(`Execution log written: ${logOutput}`);
  }
}

// =============================================================================
// Summary
// =============================================================================

function printSummary() {
  const counts = {
    passed: 0,
    failed: 0,
    timeout: 0,
    interrupted: 0
  };

  for (const result of state.results) {
    if (Object.hasOwn(counts, result.status)) {
      counts[result.status] += 1;
    }
  }

  info('========================================');
  info('MEDORBITS CI TEST SUMMARY');
  info('========================================');
  info(`Runner version: ${SCRIPT_VERSION}`);
  info(`Approved files: ${state.approvedFiles.length}`);
  info(`Executed:       ${state.results.length}`);
  info(`Passed:         ${counts.passed}`);
  info(`Failed:         ${counts.failed}`);
  info(`Timed out:      ${counts.timeout}`);
  info(`Interrupted:    ${counts.interrupted}`);

  for (const result of state.results) {
    info(
      `${result.status.toUpperCase()} - ${result.name}`
    );
  }

  info('========================================');
}

// =============================================================================
// Interruption handling
// =============================================================================

function handleInterruption(signal) {
  if (state.interrupted) {
    return;
  }

  state.interrupted = true;

  warning(
    `Received ${signal}. Stopping CI test execution.`
  );

  if (state.activeChild) {
    state.activeChild.kill('SIGTERM');
  }
}

// =============================================================================
// Main orchestration
// =============================================================================

async function main() {
  if (state.running) {
    throw new Error('CI runner is already running.');
  }

  state.running = true;
  state.startedAt = performance.now();

  info(`${SCRIPT_NAME} started.`);
  info(`Version: ${SCRIPT_VERSION}`);
  info(`Project root: ${PROJECT_ROOT}`);

  assert(
    !PRODUCTION_ENVIRONMENTS.has(
      (process.env.NODE_ENV ?? '').trim().toLowerCase()
    ),
    'Refusing to execute the CI test runner in a production environment.'
  );

  assert(
    fs.existsSync(PROJECT_ROOT),
    'Repository root does not exist.'
  );

  const config = loadConfiguration();

  info(`Suite: ${config.name}`);

  const runtime = validateRuntime(config);

  success(
    `Node.js ${runtime.nodeVersion} meets requirements.`
  );

  await checkNpmVersion(runtime.npmMinimum);

  const packageJson = loadJsonFile(
    PACKAGE_PATH,
    'Root package.json'
  );

  assert(
    isObject(packageJson.scripts),
    'Root package.json scripts object is required.'
  );

  assert(
    typeof packageJson.scripts.test === 'string' &&
      packageJson.scripts.test.trim() !== '',
    'Root package.json must define scripts.test.'
  );

  success('Root package.json validated.');

  validateApprovedFiles(config);

  const setupPaths = validateSetupFile(config);

  success(
    `Validated ${setupPaths.length} test setup files.`
  );

  if (
    config.execution.allowlistOnly !== true
  ) {
    throw new Error(
      'This runner requires execution.allowlistOnly to be true.'
    );
  }

  if (
    config.execution.shellExecution !== false
  ) {
    throw new Error(
      'This runner requires shellExecution to be false.'
    );
  }

  if (
    config.pending?.execution?.enabled === true
  ) {
    warning(
      'Pending test execution is enabled in configuration, ' +
      'but this runner deliberately does not execute pending tests.'
    );
  }

  await executeApprovedTests(
    config,
    setupPaths
  );

  state.finishedAt = performance.now();

  printSummary();

  const executedAllApproved =
    state.results.length === state.approvedFiles.length;

  const hasFailure = state.results.some(
    (result) =>
      result.status !== 'passed'
  );

  const successful =
    !state.interrupted &&
    executedAllApproved &&
    !hasFailure;

  const report = buildReport();

  try {
    writeReports(report);
  } catch (cause) {
    state.failure = {
      stage: 'report generation',
      message: cause.message
    };

    error(`Report generation failed: ${cause.message}`);
    process.exitCode = 1;
    return;
  }

  if (state.interrupted) {
    process.exitCode = 130;
    warning('CI runner interrupted.');
  } else if (!successful) {
    process.exitCode = 1;
    error('CI runner completed with failures.');
  } else {
    process.exitCode = 0;
    success('All approved CI tests passed.');
  }
}

// =============================================================================
// Process event handlers
// =============================================================================

process.on('SIGINT', () => {
  handleInterruption('SIGINT');
});

process.on('SIGTERM', () => {
  handleInterruption('SIGTERM');
});

process.on('uncaughtException', (cause) => {
  error(
    `Uncaught exception: ${cause.stack || cause.message}`
  );

  state.failure = {
    stage: 'uncaught exception',
    message: cause.message
  };

  process.exitCode = 1;

  if (state.activeChild) {
    state.activeChild.kill('SIGTERM');
  }
});

process.on('unhandledRejection', (reason) => {
  const message =
    reason instanceof Error
      ? reason.stack || reason.message
      : String(reason);

  error(`Unhandled rejection: ${message}`);

  state.failure = {
    stage: 'unhandled rejection',
    message
  };

  process.exitCode = 1;

  if (state.activeChild) {
    state.activeChild.kill('SIGTERM');
  }
});

// =============================================================================
// Start
// =============================================================================

main().catch((cause) => {
  state.finishedAt = performance.now();

  state.failure = {
    stage: 'runner initialization or execution',
    message: cause.message
  };

  error(cause.stack || cause.message);

  printSummary();

  try {
    if (state.config?.reporting) {
      writeReports(buildReport());
    }
  } catch (reportError) {
    error(
      `Unable to write failure report: ${reportError.message}`
    );
  }

  process.exitCode = state.interrupted ? 130 : 1;
});
