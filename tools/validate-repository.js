#!/usr/bin/env node

// =============================================================================
// MEDORBITS | REPOSITORY VALIDATION RUNNER
//
// File: tools/validate-repository.js
// Version: 4.1.0
//
// Runtime: Node.js >= 22
//
// PURPOSE
//   Execute explicitly approved repository validators sequentially.
//
// EXECUTION POLICY
//   - Run every configured validator after individual failures.
//   - Record PASS, FAIL and SKIP.
//   - Preserve useful stdout and stderr diagnostics.
//   - Enforce validator time and output limits.
//   - Never invoke a shell.
//   - Never install dependencies.
//   - Never execute application entry points.
//   - Never modify repository source files.
//
// USAGE
//   node tools/validate-repository.js
//   node tools/validate-repository.js --strict
//   node tools/validate-repository.js --json
//   node tools/validate-repository.js --timeout 120000
//   node tools/validate-repository.js --max-buffer 20
//   node tools/validate-repository.js --max-output 50000
//
// EXIT CODES
//   0  All executed checks passed.
//   1  Validation failure or strict-mode skipped check.
//   2  Configuration, runtime or runner failure.
//
// =============================================================================

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// =============================================================================
// 01 | IDENTITY AND CONFIGURATION
// =============================================================================

const VERSION = '4.1.0';
const TOOL_NAME = 'MedOrbits Repository Validation Runner';

const SCRIPT_FILE = fileURLToPath(import.meta.url);
const SCRIPT_DIR = path.dirname(SCRIPT_FILE);

const ROOT = path.resolve(SCRIPT_DIR, '..');
const NODE = process.execPath;

const MIN_NODE_MAJOR = 22;

const DEFAULT_TIMEOUT_MS = 180000;
const MIN_TIMEOUT_MS = 1000;
const MAX_TIMEOUT_MS = 3600000;

const DEFAULT_MAX_BUFFER_MB = 20;
const MIN_MAX_BUFFER_MB = 1;
const MAX_MAX_BUFFER_MB = 256;

const DEFAULT_MAX_OUTPUT_CHARS = 50000;
const MIN_MAX_OUTPUT_CHARS = 1000;
const MAX_MAX_OUTPUT_CHARS = 500000;

const MAX_VALIDATOR_SIZE = 2 * 1024 * 1024;

const VALID_STATUSES = new Set([
  'PASS',
  'FAIL',
  'SKIP'
]);

// =============================================================================
// 02 | EXPLICIT VALIDATOR REGISTRY
// =============================================================================

const CHECKS = Object.freeze([
  Object.freeze({
    id: 'javascript',
    name: 'JavaScript Syntax',
    file: 'tools/validate-javascript.js',
    args: []
  }),

  Object.freeze({
    id: 'json',
    name: 'JSON Syntax',
    file: 'tools/validate-json.js',
    args: []
  }),

  Object.freeze({
    id: 'json-schema',
    name: 'JSON Schema',
    file: 'tools/validate-json-schema.js',
    args: []
  }),

  Object.freeze({
    id: 'yaml',
    name: 'YAML Syntax',
    file: 'tools/validate-yaml.js',
    args: []
  }),

  Object.freeze({
    id: 'html',
    name: 'HTML Structure',
    file: 'tools/validate-html.js',
    args: []
  })
]);

// =============================================================================
// 03 | OUTPUT
// =============================================================================

let JSON_MODE = false;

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

// =============================================================================
// 04 | COMMAND-LINE ARGUMENTS
// =============================================================================

function parsePositiveInteger(value, option, minimum, maximum) {
  if (
    typeof value !== 'string' ||
    !/^\d+$/.test(value)
  ) {
    throw new Error(`${option} requires a positive integer.`);
  }

  const parsed = Number(value);

  if (
    !Number.isSafeInteger(parsed) ||
    parsed < minimum ||
    parsed > maximum
  ) {
    throw new Error(
      `${option} must be between ${minimum} and ${maximum}.`
    );
  }

  return parsed;
}

function parseArguments(argv) {
  const options = {
    strict: false,
    json: false,
    help: false,
    version: false,
    timeout: DEFAULT_TIMEOUT_MS,
    maxBuffer: DEFAULT_MAX_BUFFER_MB * 1024 * 1024,
    maxOutput: DEFAULT_MAX_OUTPUT_CHARS
  };

  const seen = new Set();

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];

    if (argument === '--') {
      throw new Error('Positional arguments are not supported.');
    }

    const flags = [
      '--strict',
      '--json',
      '--help',
      '-h',
      '--version'
    ];

    if (flags.includes(argument)) {
      const normalized = argument === '-h'
        ? '--help'
        : argument;

      if (seen.has(normalized)) {
        throw new Error(`Duplicate option: ${normalized}`);
      }

      seen.add(normalized);

      if (normalized === '--strict') options.strict = true;
      if (normalized === '--json') options.json = true;
      if (normalized === '--help') options.help = true;
      if (normalized === '--version') options.version = true;

      continue;
    }

    if ([
      '--timeout',
      '--max-buffer',
      '--max-output'
    ].includes(argument)) {
      if (seen.has(argument)) {
        throw new Error(`Duplicate option: ${argument}`);
      }

      seen.add(argument);

      const value = argv[index + 1];

      if (!value || value.startsWith('-')) {
        throw new Error(`${argument} requires a value.`);
      }

      if (argument === '--timeout') {
        options.timeout = parsePositiveInteger(
          value,
          argument,
          MIN_TIMEOUT_MS,
          MAX_TIMEOUT_MS
        );
      } else if (argument === '--max-buffer') {
        options.maxBuffer =
          parsePositiveInteger(
            value,
            argument,
            MIN_MAX_BUFFER_MB,
            MAX_MAX_BUFFER_MB
          ) * 1024 * 1024;
      } else {
        options.maxOutput = parsePositiveInteger(
          value,
          argument,
          MIN_MAX_OUTPUT_CHARS,
          MAX_MAX_OUTPUT_CHARS
        );
      }

      index += 1;
      continue;
    }

    throw new Error(`Unknown option: ${argument}`);
  }

  if (options.help && options.version) {
    throw new Error('--help and --version cannot be combined.');
  }

  return options;
}

function printHelp() {
  stdout(`
${TOOL_NAME} v${VERSION}

USAGE
  node tools/validate-repository.js [options]

OPTIONS
  --strict              Treat skipped checks as failures.
  --json                Output a machine-readable JSON report.
  --timeout <ms>        Per-validator timeout (1000-3600000).
  --max-buffer <mb>     Maximum output buffer (1-256 MB).
  --max-output <chars>  Maximum reported output (1000-500000).
  --help, -h            Display help.
  --version             Display version.

CONFIGURED VALIDATORS
  tools/validate-javascript.js
  tools/validate-json.js
  tools/validate-json-schema.js
  tools/validate-yaml.js
  tools/validate-html.js

EXECUTION
  - Sequential execution.
  - Continues after individual validator failures.
  - Uses the current Node.js executable.
  - Does not invoke a shell.
  - Does not install dependencies.
  - Does not execute application entry points.
  - Does not modify repository source files.

EXIT CODES
  0  All executed checks passed.
  1  Validation failure or strict-mode skipped check.
  2  Runner configuration or runtime failure.
`);
}

// =============================================================================
// 05 | REPOSITORY AND RUNTIME SECURITY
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
  try {
    const stat = fs.lstatSync(ROOT);

    if (stat.isSymbolicLink() || !stat.isDirectory()) {
      return 'Repository root must be a real directory.';
    }

    const realRoot = fs.realpathSync(ROOT);

    if (path.resolve(realRoot) !== path.resolve(ROOT)) {
      return 'Repository root resolves to an unexpected location.';
    }

    return null;
  } catch (error) {
    return `Repository root validation failed: ${error.message}`;
  }
}

function validateNodeRuntime() {
  const major = Number(process.versions.node.split('.')[0]);

  if (
    !Number.isSafeInteger(major) ||
    major < MIN_NODE_MAJOR
  ) {
    return (
      `Node.js >= ${MIN_NODE_MAJOR} is required. ` +
      `Current version: ${process.version}.`
    );
  }

  return null;
}

function inspectPathWithoutSymlinks(target) {
  if (!isInsideRoot(target)) {
    return {
      ok: false,
      reason: 'Path escapes repository root.'
    };
  }

  const relative = path.relative(ROOT, target);
  const components = relative.split(path.sep).filter(Boolean);

  let current = ROOT;

  for (const component of components) {
    current = path.join(current, component);

    let stat;

    try {
      stat = fs.lstatSync(current);
    } catch (error) {
      if (error.code === 'ENOENT') {
        return {
          ok: false,
          missing: true,
          reason: `Path does not exist: ${relativePath(current)}`
        };
      }

      return {
        ok: false,
        reason: `Cannot inspect ${relativePath(current)}: ${error.message}`
      };
    }

    if (stat.isSymbolicLink()) {
      return {
        ok: false,
        reason: `Symbolic link rejected: ${relativePath(current)}`
      };
    }
  }

  try {
    const realPath = fs.realpathSync(target);

    if (
      !isInsideRoot(realPath) ||
      path.resolve(realPath) !== path.resolve(target)
    ) {
      return {
        ok: false,
        reason: 'Resolved path differs from the expected repository path.'
      };
    }
  } catch (error) {
    return {
      ok: false,
      reason: `Cannot resolve path: ${error.message}`
    };
  }

  return { ok: true };
}

// =============================================================================
// 06 | VALIDATOR REGISTRY INTEGRITY
// =============================================================================

function validateConfiguration() {
  if (!Array.isArray(CHECKS) || CHECKS.length === 0) {
    return 'No validators are configured.';
  }

  const ids = new Set();
  const names = new Set();
  const files = new Set();

  for (const check of CHECKS) {
    if (
      !check ||
      typeof check.id !== 'string' ||
      typeof check.name !== 'string' ||
      typeof check.file !== 'string' ||
      !check.id.trim() ||
      !check.name.trim() ||
      !check.file.trim() ||
      !Array.isArray(check.args)
    ) {
      return 'Invalid validator configuration.';
    }

    if (check.args.some(argument => typeof argument !== 'string')) {
      return `Invalid arguments configured for validator: ${check.name}`;
    }

    if (
      path.isAbsolute(check.file) ||
      check.file.includes('\0')
    ) {
      return `Invalid validator path: ${check.file}`;
    }

    const resolved = path.resolve(ROOT, check.file);

    if (!isInsideRoot(resolved)) {
      return `Validator path escapes repository root: ${check.file}`;
    }

    if (ids.has(check.id)) {
      return `Duplicate validator ID: ${check.id}`;
    }

    if (names.has(check.name)) {
      return `Duplicate validator name: ${check.name}`;
    }

    if (files.has(resolved)) {
      return `Duplicate validator file: ${check.file}`;
    }

    ids.add(check.id);
    names.add(check.name);
    files.add(resolved);
  }

  return null;
}

// =============================================================================
// 07 | RESULT MODEL
// =============================================================================

function createResult(
  check,
  status,
  detail = '',
  durationMs = 0,
  diagnostics = {}
) {
  return {
    id: check.id,
    name: check.name,
    file: check.file,
    status,
    detail,
    stdout: diagnostics.stdout || '',
    stderr: diagnostics.stderr || '',
    exitCode: diagnostics.exitCode ?? null,
    signal: diagnostics.signal ?? null,
    durationMs: Number(durationMs.toFixed(2))
  };
}

function elapsedMilliseconds(started) {
  return Number(process.hrtime.bigint() - started) / 1e6;
}

// =============================================================================
// 08 | OUTPUT REDACTION AND LIMITING
// =============================================================================

function bufferToString(value) {
  if (Buffer.isBuffer(value)) {
    return value.toString('utf8');
  }

  return typeof value === 'string' ? value : '';
}

function redactSensitiveOutput(value) {
  return value
    .replace(
      /\b(password|passwd|secret|token|api[_-]?key|private[_-]?key|database_url)\b(\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s,;]+)/gi,
      '$1$2[REDACTED]'
    )
    .replace(
      /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi,
      'Bearer [REDACTED]'
    );
}

function limitOutput(value, maximum) {
  const safe = redactSensitiveOutput(value);

  if (safe.length <= maximum) {
    return {
      text: safe,
      truncated: false
    };
  }

  const marker = '\n[OUTPUT TRUNCATED BY VALIDATION RUNNER]';
  const available = Math.max(0, maximum - marker.length);

  return {
    text: safe.slice(0, available) + marker,
    truncated: true
  };
}

function collectOutput(execution, options) {
  const rawStdout = bufferToString(execution.stdout);
  const rawStderr = bufferToString(execution.stderr);

  const stdoutResult = limitOutput(
    rawStdout,
    options.maxOutput
  );

  const stderrResult = limitOutput(
    rawStderr,
    options.maxOutput
  );

  return {
    stdout: stdoutResult.text,
    stderr: stderrResult.text,
    truncated: stdoutResult.truncated || stderrResult.truncated
  };
}

function combineDiagnostics(output) {
  return [
    output.stdout ? `STDOUT:\n${output.stdout}` : '',
    output.stderr ? `STDERR:\n${output.stderr}` : ''
  ].filter(Boolean).join('\n\n');
}

// =============================================================================
// 09 | VALIDATOR PREFLIGHT
// =============================================================================

function inspectValidator(check) {
  const script = path.resolve(ROOT, check.file);

  if (!isInsideRoot(script)) {
    return {
      ok: false,
      status: 'FAIL',
      reason: 'Validator path escapes repository root.'
    };
  }

  const inspection = inspectPathWithoutSymlinks(script);

  if (!inspection.ok) {
    return {
      ok: false,
      status: inspection.missing ? 'SKIP' : 'FAIL',
      reason: inspection.reason
    };
  }

  let stat;

  try {
    stat = fs.lstatSync(script);
  } catch (error) {
    return {
      ok: false,
      status: 'FAIL',
      reason: `Cannot inspect validator: ${error.message}`
    };
  }

  if (stat.isSymbolicLink() || !stat.isFile()) {
    return {
      ok: false,
      status: 'FAIL',
      reason: 'Validator must be a regular non-symbolic-link file.'
    };
  }

  if (stat.size === 0) {
    return {
      ok: false,
      status: 'FAIL',
      reason: 'Validator file is empty.'
    };
  }

  if (stat.size > MAX_VALIDATOR_SIZE) {
    return {
      ok: false,
      status: 'FAIL',
      reason: `Validator exceeds ${MAX_VALIDATOR_SIZE} bytes.`
    };
  }

  return { ok: true, script, stat };
}

// =============================================================================
// 10 | VALIDATOR EXECUTION
// =============================================================================

function runCheck(check, options) {
  const started = process.hrtime.bigint();

  const preflight = inspectValidator(check);

  if (!preflight.ok) {
    const status = (
      preflight.status === 'SKIP' && options.strict
    ) ? 'FAIL' : preflight.status;

    return createResult(
      check,
      status,
      preflight.reason,
      elapsedMilliseconds(started)
    );
  }

  const { script, stat } = preflight;

  const execution = spawnSync(
    NODE,
    [script, ...check.args],
    {
      cwd: ROOT,
      encoding: 'buffer',
      timeout: options.timeout,
      maxBuffer: options.maxBuffer,
      windowsHide: true,
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        MEDORBITS_VALIDATION_RUNNER: '1',
        MEDORBITS_REPOSITORY_ROOT: ROOT,
        MEDORBITS_VALIDATOR_ID: check.id
      }
    }
  );

  const durationMs = elapsedMilliseconds(started);
  const output = collectOutput(execution, options);
  const diagnostics = combineDiagnostics(output);

  if (execution.error) {
    let message;

    if (execution.error.code === 'ETIMEDOUT') {
      message = `Validator exceeded its ${options.timeout} ms timeout.`;
    } else if (
      execution.error.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER'
    ) {
      message = 'Validator exceeded the configured output buffer.';
    } else {
      message = `Validator execution error: ${execution.error.message}`;
    }

    return createResult(
      check,
      'FAIL',
      [message, diagnostics].filter(Boolean).join('\n\n'),
      durationMs,
      {
        stdout: output.stdout,
        stderr: output.stderr,
        exitCode: execution.status,
        signal: execution.signal
      }
    );
  }

  if (execution.signal) {
    return createResult(
      check,
      'FAIL',
      [
        `Validator terminated by signal: ${execution.signal}.`,
        diagnostics
      ].filter(Boolean).join('\n\n'),
      durationMs,
      {
        stdout: output.stdout,
        stderr: output.stderr,
        exitCode: execution.status,
        signal: execution.signal
      }
    );
  }

  if (
    execution.status === null ||
    execution.status === undefined
  ) {
    return createResult(
      check,
      'FAIL',
      ['Validator returned no exit status.', diagnostics]
        .filter(Boolean).join('\n\n'),
      durationMs,
      {
        stdout: output.stdout,
        stderr: output.stderr
      }
    );
  }

  if (execution.status !== 0) {
    return createResult(
      check,
      'FAIL',
      [
        `Validator exited with code ${execution.status}.`,
        diagnostics
      ].filter(Boolean).join('\n\n'),
      durationMs,
      {
        stdout: output.stdout,
        stderr: output.stderr,
        exitCode: execution.status,
        signal: execution.signal
      }
    );
  }

  // Verify that the validator file was not replaced during execution.
  try {
    const after = fs.lstatSync(script);

    if (
      after.isSymbolicLink() ||
      !after.isFile() ||
      after.dev !== stat.dev ||
      after.ino !== stat.ino
    ) {
      return createResult(
        check,
        'FAIL',
        'Validator file identity changed during execution.',
        durationMs,
        {
          stdout: output.stdout,
          stderr: output.stderr,
          exitCode: execution.status
        }
      );
    }
  } catch (error) {
    return createResult(
      check,
      'FAIL',
      `Could not verify validator after execution: ${error.message}`,
      durationMs,
      {
        stdout: output.stdout,
        stderr: output.stderr,
        exitCode: execution.status
      }
    );
  }

  return createResult(
    check,
    'PASS',
    diagnostics,
    durationMs,
    {
      stdout: output.stdout,
      stderr: output.stderr,
      exitCode: execution.status
    }
  );
}

// =============================================================================
// 11 | SUMMARY AND REPORTING
// =============================================================================

function buildSummary(results, durationMs, options) {
  const passed = results.filter(
    result => result.status === 'PASS'
  ).length;

  const failed = results.filter(
    result => result.status === 'FAIL'
  ).length;

  const skipped = results.filter(
    result => result.status === 'SKIP'
  ).length;

  const exitCode = (
    failed > 0 ||
    (options.strict && skipped > 0)
  ) ? 1 : 0;

  return {
    tool: TOOL_NAME,
    version: VERSION,
    status: exitCode === 0 ? 'passed' : 'failed',
    repository: ROOT,
    node: process.version,
    mode: options.strict ? 'strict' : 'standard',

    configuration: {
      timeoutMs: options.timeout,
      maxBufferBytes: options.maxBuffer,
      maxReportedOutputCharsPerStream: options.maxOutput
    },

    summary: {
      passed,
      failed,
      skipped,
      total: results.length,
      durationMs: Number(durationMs.toFixed(2))
    },

    results,
    exitCode,

    note: (
      'Passing these checks does not guarantee application runtime, ' +
      'security, business logic or deployment success.'
    )
  };
}

function printResult(result) {
  console.log(`\n[${result.status}] ${result.name}`);

  if (result.detail) {
    for (const line of result.detail.split(/\r?\n/)) {
      console.log(`  ${line}`);
    }
  }

  console.log(`  Duration: ${result.durationMs.toFixed(2)} ms`);
}

function printTextSummary(report) {
  const summary = report.summary;

  console.log('\n============================================================');
  console.log(' MEDORBITS REPOSITORY VALIDATION SUMMARY');
  console.log('============================================================');

  console.log(`Repository: ${report.repository}`);
  console.log(`Version:    ${report.version}`);
  console.log(`Node:       ${report.node}`);
  console.log(`Mode:       ${report.mode}`);
  console.log(`Passed:     ${summary.passed}`);
  console.log(`Failed:     ${summary.failed}`);
  console.log(`Skipped:    ${summary.skipped}`);
  console.log(`Total:      ${summary.total}`);
  console.log(`Duration:   ${(summary.durationMs / 1000).toFixed(2)} seconds`);

  console.log('============================================================');

  if (report.exitCode !== 0) {
    console.error('\n[RESULT] REPOSITORY VALIDATION FAILED');

    for (const result of report.results) {
      if (result.status !== 'FAIL') continue;

      console.error(`\n[FAIL] ${result.name}`);
      console.error(`File: ${result.file}`);

      if (result.detail) {
        console.error(result.detail);
      }
    }

    if (report.mode === 'strict' && summary.skipped > 0) {
      console.error('\n[FAIL] Strict mode does not permit skipped validators.');
    }
  } else if (summary.skipped > 0) {
    console.log('\n[RESULT] COMPLETED WITH SKIPPED VALIDATORS.');
    console.log('[NOTE] Skipped checks are not counted as passed.');
  } else {
    console.log('\n[RESULT] ALL CONFIGURED VALIDATORS PASSED.');
  }

  console.log(`\n${report.note}`);
}

function printReport(report) {
  if (JSON_MODE) {
    stdout(JSON.stringify(report, null, 2));
    return;
  }

  printTextSummary(report);
}

// =============================================================================
// 12 | MAIN EXECUTION
// =============================================================================

function main() {
  const options = parseArguments(process.argv.slice(2));

  JSON_MODE = options.json;

  if (options.help) {
    printHelp();
    return 0;
  }

  if (options.version) {
    stdout(`${TOOL_NAME} v${VERSION}`);
    return 0;
  }

  const rootError = validateRoot();

  if (rootError) {
    throw new Error(rootError);
  }

  const runtimeError = validateNodeRuntime();

  if (runtimeError) {
    throw new Error(runtimeError);
  }

  const configurationError = validateConfiguration();

  if (configurationError) {
    throw new Error(configurationError);
  }

  const started = process.hrtime.bigint();
  const results = [];

  if (!JSON_MODE) {
    console.log('============================================================');
    console.log(' MEDORBITS REPOSITORY VALIDATION');
    console.log('============================================================');

    console.log(`Root:       ${ROOT}`);
    console.log(`Version:    ${VERSION}`);
    console.log(`Node:       ${process.version}`);
    console.log(`Mode:       ${options.strict ? 'strict' : 'standard'}`);
    console.log(`Validators: ${CHECKS.length}`);
    console.log(`Timeout:    ${options.timeout} ms`);
    console.log(`Max buffer: ${(options.maxBuffer / 1024 / 1024).toFixed(0)} MB`);
    console.log(`Max output: ${options.maxOutput} characters per stream`);

    console.log('============================================================');
  } else {
    info(`Starting ${CHECKS.length} configured validators.`);
  }

  for (let index = 0; index < CHECKS.length; index += 1) {
    const check = CHECKS[index];

    if (!JSON_MODE) {
      console.log(`\n[${index + 1}/${CHECKS.length}] ${check.name}`);
    } else {
      info(`Running ${index + 1}/${CHECKS.length}: ${check.name}`);
    }

    let result;

    try {
      result = runCheck(check, options);
    } catch (error) {
      result = createResult(
        check,
        'FAIL',
        `Unexpected validator runner error: ${error.message}`
      );
    }

    if (!VALID_STATUSES.has(result.status)) {
      result = createResult(
        check,
        'FAIL',
        'Runner received an invalid validator status.'
      );
    }

    results.push(result);

    if (JSON_MODE) {
      log(
        result.status,
        `${result.name} (${result.durationMs.toFixed(2)} ms)`
      );
    } else {
      printResult(result);
    }
  }

  const report = buildSummary(
    results,
    elapsedMilliseconds(started),
    options
  );

  printReport(report);

  return report.exitCode;
}

// =============================================================================
// 13 | TOP-LEVEL ERROR HANDLING
// =============================================================================

try {
  process.exitCode = main();
} catch (error) {
  const message = error.stack || error.message || String(error);
  const jsonRequested = process.argv.includes('--json');

  if (jsonRequested) {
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
    process.stderr.write(`[FATAL] ${message}\n`);
  }

  process.exitCode = 2;
}
