// =============================================================================
// MEDORBITS GLOBAL
// File: /.medorbits-local-agent/scripts/check-javascript.js
// Version: 1.4.0
//
// Purpose:
//   Recursively discover JavaScript files and validate syntax using Node.js.
//
// Runtime:
//   Node.js 22+
//   ES Modules
//
// Usage:
//   node local-agent/scripts/check-javascript.js
//
// Options:
//   --root PATH
//   --max-files N
//   --max-depth N
//   --timeout N
//   --json
//   --help
//
// Security:
//   - Does not execute discovered JavaScript files.
//   - Uses Node.js --check for syntax validation.
//   - Rejects symbolic links during discovery and opening.
//   - Validates resolved paths against the configured root.
//   - Excludes dependency, VCS, cache, and generated directories.
//   - Does not forward NODE_OPTIONS or NODE_PATH.
//   - Applies per-file timeout and output limits.
//   - Does not modify project files.
// =============================================================================

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';

// CONFIGURATION

export const VERSION = '1.4.0';

const SCRIPT_PATH = fileURLToPath(import.meta.url);
const SCRIPT_DIR = path.dirname(SCRIPT_PATH);

export const DEFAULTS = Object.freeze({
  root: path.resolve(SCRIPT_DIR, '../..'),
  maxFiles: 10_000,
  maxDepth: 30,
  timeoutMs: 15_000,
  maxOutputBytes: 1024 * 1024,
  maxBufferBytes: 2 * 1024 * 1024,
});

// EXCLUDED DIRECTORIES

export const EXCLUDED_DIRECTORIES = new Set([
  '.git',
  '.svn',
  '.hg',
  'node_modules',
  '.pnpm-store',
  '.yarn',
  'coverage',
  '.nyc_output',
  'dist',
  'build',
  'out',
  '.next',
  '.nuxt',
  '.output',
  '.svelte-kit',
  '.angular',
  '.cache',
  '.turbo',
  '.parcel-cache',
  '.vite',
  '.venv',
  'venv',
  'ENV',
  '__pycache__',
  '.pytest_cache',
  '.mypy_cache',
  '.ruff_cache',
  '.tox',
  '.nox',
  '.terraform',
  '.serverless',
]);

export const EXTENSIONS = new Set([
  '.js',
  '.cjs',
  '.mjs',
]);

// ERRORS

export class SyntaxCheckError extends Error {
  constructor(message, code = 'SYNTAX_CHECK_ERROR', options = {}) {
    super(message, options);

    this.name = 'SyntaxCheckError';
    this.code = code;
  }
}

// PATH VALIDATION

export function isInsideRoot(root, candidate) {
  const relative = path.relative(root, candidate);

  return (
    relative === '' ||
    (
      relative !== '..' &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative)
    )
  );
}

// NUMERIC VALIDATION

export function validatePositiveInteger(value, name, maximum) {
  if (
    !Number.isSafeInteger(value) ||
    value <= 0 ||
    value > maximum
  ) {
    throw new SyntaxCheckError(
      `${name} must be a positive integer not exceeding ${maximum}.`,
      'INVALID_ARGUMENT',
    );
  }

  return value;
}

// OUTPUT LIMITING

export function truncateOutput(value, maximumBytes) {
  const output = String(value || '');
  const buffer = Buffer.from(output, 'utf8');

  if (buffer.length <= maximumBytes) {
    return output;
  }

  const truncated = buffer
    .subarray(0, maximumBytes)
    .toString('utf8');

  return `${truncated}\n[Output truncated at ${maximumBytes} bytes.]`;
}

// ARGUMENT PARSING

export function parseArguments(argv = []) {
  const options = {
    ...DEFAULTS,
    json: false,
    help: false,
  };

  const optionMap = {
    '--root': 'root',
    '--max-files': 'maxFiles',
    '--max-depth': 'maxDepth',
    '--timeout': 'timeoutMs',
  };

  const limits = {
    maxFiles: 100_000,
    maxDepth: 100,
    timeoutMs: 300_000,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];

    if (argument === '--help' || argument === '-h') {
      options.help = true;
      continue;
    }

    if (argument === '--json') {
      options.json = true;
      continue;
    }

    const key = optionMap[argument];

    if (!key) {
      throw new SyntaxCheckError(
        `Unknown argument: ${argument}`,
        'INVALID_ARGUMENT',
      );
    }

    const value = argv[index + 1];

    if (
      value === undefined ||
      value.length === 0 ||
      value.startsWith('--')
    ) {
      throw new SyntaxCheckError(
        `Missing or invalid value for ${argument}.`,
        'INVALID_ARGUMENT',
      );
    }

    index += 1;

    if (key === 'root') {
      options.root = path.resolve(value);
      continue;
    }

    options[key] = validatePositiveInteger(
      Number(value),
      argument,
      limits[key],
    );
  }

  return options;
}

// ROOT VALIDATION

export function validateRoot(requestedRoot) {
  if (
    typeof requestedRoot !== 'string' ||
    requestedRoot.trim().length === 0
  ) {
    throw new SyntaxCheckError(
      'Repository root must be a non-empty path.',
      'INVALID_ROOT',
    );
  }

  let root;

  try {
    root = fs.realpathSync(requestedRoot);
  } catch (error) {
    throw new SyntaxCheckError(
      'Repository root does not exist or cannot be accessed.',
      'INVALID_ROOT',
      { cause: error },
    );
  }

  try {
    if (!fs.statSync(root).isDirectory()) {
      throw new SyntaxCheckError(
        'Repository root must be a directory.',
        'INVALID_ROOT',
      );
    }
  } catch (error) {
    if (error instanceof SyntaxCheckError) {
      throw error;
    }

    throw new SyntaxCheckError(
      'Unable to inspect repository root.',
      'INVALID_ROOT',
      { cause: error },
    );
  }

  return root;
}

// DIRECTORY EXCLUSION

export function isExcluded(entryName) {
  return EXCLUDED_DIRECTORIES.has(entryName);
}

// DISCOVERY ERROR

function createDiscoveryError(root, target, code, message) {
  return {
    path: path.relative(root, target) || '.',
    code,
    message,
  };
}

// JAVASCRIPT DISCOVERY

export function discoverJavaScriptFiles(options = {}) {
  const root = validateRoot(options.root ?? DEFAULTS.root);

  const maxFiles = validatePositiveInteger(
    options.maxFiles ?? DEFAULTS.maxFiles,
    'maxFiles',
    100_000,
  );

  const maxDepth = validatePositiveInteger(
    options.maxDepth ?? DEFAULTS.maxDepth,
    'maxDepth',
    100,
  );

  const files = [];
  const errors = [];

  const pending = [{
    directory: root,
    depth: 0,
  }];

  let truncated = false;

  while (pending.length > 0 && !truncated) {
    const current = pending.pop();

    let entries;

    try {
      entries = fs.readdirSync(current.directory, {
        withFileTypes: true,
      });
    } catch (error) {
      errors.push(
        createDiscoveryError(
          root,
          current.directory,
          error.code || 'DIRECTORY_READ_ERROR',
          'Unable to read directory.',
        ),
      );

      continue;
    }

    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      const absolutePath = path.join(
        current.directory,
        entry.name,
      );

      if (entry.isSymbolicLink()) {
        continue;
      }

      if (entry.isDirectory()) {
        if (isExcluded(entry.name)) {
          continue;
        }

        if (current.depth >= maxDepth) {
          errors.push(
            createDiscoveryError(
              root,
              absolutePath,
              'MAX_DEPTH_REACHED',
              `Maximum directory depth of ${maxDepth} reached.`,
            ),
          );

          continue;
        }

        pending.push({
          directory: absolutePath,
          depth: current.depth + 1,
        });

        continue;
      }

      if (
        !entry.isFile() ||
        !EXTENSIONS.has(path.extname(entry.name).toLowerCase())
      ) {
        continue;
      }

      if (!isInsideRoot(root, absolutePath)) {
        errors.push(
          createDiscoveryError(
            root,
            absolutePath,
            'PATH_OUTSIDE_ROOT',
            'Discovered path is outside the repository root.',
          ),
        );

        continue;
      }

      let realPath;
      let fileStat;

      try {
        realPath = fs.realpathSync(absolutePath);
        fileStat = fs.statSync(realPath);
      } catch (error) {
        errors.push(
          createDiscoveryError(
            root,
            absolutePath,
            error.code || 'FILE_ACCESS_ERROR',
            'Unable to resolve or inspect JavaScript file.',
          ),
        );

        continue;
      }

      if (!isInsideRoot(root, realPath)) {
        errors.push(
          createDiscoveryError(
            root,
            absolutePath,
            'PATH_OUTSIDE_ROOT',
            'Resolved file is outside the repository root.',
          ),
        );

        continue;
      }

      if (!fileStat.isFile()) {
        continue;
      }

      if (files.length >= maxFiles) {
        truncated = true;

        errors.push(
          createDiscoveryError(
            root,
            absolutePath,
            'MAX_FILES_REACHED',
            `Maximum JavaScript file count of ${maxFiles} reached.`,
          ),
        );

        break;
      }

      files.push(realPath);
    }
  }

  files.sort((a, b) =>
    path.relative(root, a).localeCompare(
      path.relative(root, b),
    ),
  );

  return {
    root,
    files,
    errors,
    truncated,
  };
}

// CHILD PROCESS ENVIRONMENT

function getChildEnvironment() {
  const environment = {};

  for (const key of [
    'PATH',
    'SYSTEMROOT',
    'WINDIR',
    'TEMP',
    'TMP',
    'TMPDIR',
    'PATHEXT',
  ]) {
    if (process.env[key] !== undefined) {
      environment[key] = process.env[key];
    }
  }

  return environment;
}

// JAVASCRIPT SYNTAX VALIDATION

export function checkFileSyntax(filePath, options = {}) {
  const timeoutMs = validatePositiveInteger(
    options.timeoutMs ?? DEFAULTS.timeoutMs,
    'timeoutMs',
    300_000,
  );

  const root = options.root ?? path.dirname(filePath);

  let realPath;
  let descriptor;

  try {
    realPath = fs.realpathSync(filePath);

    if (!isInsideRoot(root, realPath)) {
      throw new SyntaxCheckError(
        'Resolved file is outside the repository root.',
        'PATH_OUTSIDE_ROOT',
      );
    }

    const linkStat = fs.lstatSync(filePath);

    if (linkStat.isSymbolicLink() || !linkStat.isFile()) {
      throw new SyntaxCheckError(
        'Symbolic links and non-regular files are not permitted.',
        'UNSAFE_FILE',
      );
    }

    const flags =
      fs.constants.O_RDONLY |
      (fs.constants.O_NOFOLLOW || 0);

    descriptor = fs.openSync(filePath, flags);

    const openedStat = fs.fstatSync(descriptor);

    if (
      !openedStat.isFile() ||
      openedStat.dev !== linkStat.dev ||
      openedStat.ino !== linkStat.ino
    ) {
      throw new SyntaxCheckError(
        'File identity changed during opening.',
        'UNSAFE_FILE',
      );
    }
  } catch (error) {
    return {
      valid: false,
      code: error.code || 'FILE_ACCESS_ERROR',
      message: error.message,
    };
  } finally {
    if (descriptor !== undefined) {
      try {
        fs.closeSync(descriptor);
      } catch {
        // Preserve the original validation result.
      }
    }
  }

  const result = spawnSync(
    process.execPath,
    ['--check', realPath],
    {
      cwd: root,
      encoding: 'utf8',
      timeout: timeoutMs,
      maxBuffer: DEFAULTS.maxBufferBytes,
      windowsHide: true,
      shell: false,
      env: getChildEnvironment(),
    },
  );

  if (result.error) {
    const timedOut = result.error.code === 'ETIMEDOUT';
    const outputLimitExceeded = result.error.code === 'ENOBUFS';

    return {
      valid: false,
      code: timedOut
        ? 'SYNTAX_CHECK_TIMEOUT'
        : outputLimitExceeded
          ? 'SYNTAX_CHECK_OUTPUT_LIMIT'
          : 'SYNTAX_CHECK_ERROR',
      message: timedOut
        ? `Syntax check exceeded ${timeoutMs} milliseconds.`
        : outputLimitExceeded
          ? 'Syntax checker exceeded its maximum output buffer.'
          : result.error.message,
    };
  }

  if (result.status !== 0) {
    const output = [
      result.stderr,
      result.stdout,
    ]
      .filter(Boolean)
      .join('\n')
      .trim();

    return {
      valid: false,
      code: 'SYNTAX_ERROR',
      message: truncateOutput(
        output || `Node.js exited with status ${result.status}.`,
        DEFAULTS.maxOutputBytes,
      ),
    };
  }

  return {
    valid: true,
    code: null,
    message: null,
  };
}

// COMPLETE SYNTAX VALIDATION

export function runSyntaxCheck(options = {}) {
  const startedAt = performance.now();

  const discovery = discoverJavaScriptFiles(options);

  const failures = [];
  const checked = [];

  for (const file of discovery.files) {
    const result = checkFileSyntax(file, {
      root: discovery.root,
      timeoutMs: options.timeoutMs,
    });

    const record = {
      file: path.relative(discovery.root, file),
      valid: result.valid,
      code: result.code,
    };

    checked.push(record);

    if (!result.valid) {
      failures.push({
        ...record,
        message: result.message,
      });
    }
  }

  const durationMs = Math.round(
    performance.now() - startedAt,
  );

  const passed =
    failures.length === 0 &&
    discovery.errors.length === 0 &&
    !discovery.truncated;

  return {
    version: VERSION,
    status: passed ? 'passed' : 'failed',
    runtime: {
      node: process.version,
      executable: process.execPath,
    },
    root: discovery.root,
    summary: {
      totalFiles: discovery.files.length,
      checkedFiles: checked.length,
      passedFiles: checked.length - failures.length,
      failedFiles: failures.length,
      discoveryErrors: discovery.errors.length,
      truncated: discovery.truncated,
      durationMs,
    },
    checked,
    discoveryErrors: discovery.errors,
    failures,
  };
}

// HELP

export function printHelp() {
  process.stdout.write([
    'MedOrbits JavaScript Syntax Checker',
    `Version: ${VERSION}`,
    '',
    'Usage:',
    '  node local-agent/scripts/check-javascript.js [options]',
    '',
    'Options:',
    '  --root PATH       Repository root',
    '  --max-files N     Maximum files (default: 10000)',
    '  --max-depth N     Maximum directory depth (default: 30)',
    '  --timeout N       Per-file timeout in milliseconds (default: 15000)',
    '  --json            Print machine-readable JSON',
    '  --help, -h        Display this help',
    '',
    'Discovery:',
    '  Scans .js, .cjs, and .mjs files.',
    '  Skips symbolic links and configured excluded directories.',
    '  Does not execute discovered JavaScript files.',
    '',
    'Exit codes:',
    '  0  All discovered files passed syntax validation',
    '  1  Syntax or discovery validation failed',
    '  2  Invalid arguments or checker execution error',
    '',
  ].join('\n'));
}

// MAIN

export function main(argv = process.argv.slice(2)) {
  let options;

  try {
    options = parseArguments(argv);

    if (options.help) {
      printHelp();
      return 0;
    }

    const report = runSyntaxCheck(options);

    if (options.json) {
      process.stdout.write(
        `${JSON.stringify(report, null, 2)}\n`,
      );
    } else {
      for (const failure of report.failures) {
        console.error(
          `Syntax failure: ${failure.file}\n${failure.code}: ${failure.message}\n`,
        );
      }

      for (const issue of report.discoveryErrors) {
        console.error(
          `Discovery issue: ${issue.path}\n${issue.code}: ${issue.message}\n`,
        );
      }

      if (report.status === 'passed') {
        console.log(
          `JavaScript syntax passed: ${report.summary.checkedFiles} files checked in ${report.summary.durationMs} ms.`,
        );
      } else {
        console.error(
          `JavaScript syntax failed: ${report.summary.failedFiles} syntax failures, ${report.summary.discoveryErrors} discovery issues.`,
        );

        if (report.summary.truncated) {
          console.error('Discovery was truncated by a configured limit.');
        }
      }
    }

    return report.status === 'passed' ? 0 : 1;
  } catch (error) {
    const output = {
      version: VERSION,
      status: 'failed',
      error: {
        code: error.code || 'CHECKER_ERROR',
        message: error.message,
      },
    };

    if (options?.json) {
      process.stderr.write(
        `${JSON.stringify(output, null, 2)}\n`,
      );
    } else {
      console.error(
        `JavaScript checker failed: ${error.message}`,
      );
    }

    return 2;
  }
}

// ESM ENTRY-POINT DETECTION

export function isMainModule() {
  if (!process.argv[1]) {
    return false;
  }

  try {
    return (
      fs.realpathSync(path.resolve(process.argv[1])) ===
      fs.realpathSync(SCRIPT_PATH)
    );
  } catch {
    return false;
  }
}

// EXECUTION

if (isMainModule()) {
  process.exitCode = main();
}