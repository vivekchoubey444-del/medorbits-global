/**
 * MedOrbits Local Agent
 * File: /local-agent/scripts/check-javascript.js
 * Version: 1.3.0
 *
 * Purpose:
 *   Recursively discover JavaScript files and validate their syntax
 *   using the current Node.js executable.
 *
 * Runtime:
 *   Node.js 22+
 *   ES Modules
 *
 * Usage:
 *   node local-agent/scripts/check-javascript.js
 *
 * Options:
 *   --root PATH
 *   --max-files N
 *   --max-depth N
 *   --timeout N
 *   --json
 *   --help
 *
 * Security:
 *   - Does not execute discovered JavaScript files.
 *   - Uses Node.js --check for syntax validation.
 *   - Does not follow symbolic links during discovery.
 *   - Rejects discovered paths outside the configured root.
 *   - Excludes dependency, VCS, cache, and generated directories.
 *   - Does not pass NODE_OPTIONS or NODE_PATH to child processes.
 *   - Applies per-file timeout and output limits.
 *   - Does not modify project files.
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';

// -----------------------------------------------------------------------------
// Module metadata
// -----------------------------------------------------------------------------

const VERSION = '1.3.0';

const SCRIPT_PATH = fileURLToPath(import.meta.url);

const SCRIPT_DIR = path.dirname(SCRIPT_PATH);

const DEFAULTS = Object.freeze({
  root: path.resolve(SCRIPT_DIR, '..'),
  maxFiles: 10000,
  maxDepth: 30,
  timeoutMs: 15000,
  maxOutputBytes: 1024 * 1024,
  maxBufferBytes: 2 * 1024 * 1024
});

// -----------------------------------------------------------------------------
// Discovery configuration
// -----------------------------------------------------------------------------

const EXCLUDED_DIRECTORIES = new Set([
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
  '.serverless'
]);

const EXTENSIONS = new Set([
  '.js',
  '.cjs',
  '.mjs'
]);

// -----------------------------------------------------------------------------
// Error handling
// -----------------------------------------------------------------------------

class SyntaxCheckError extends Error {
  constructor(message, code = 'SYNTAX_CHECK_ERROR', options = {}) {
    super(message, options);

    this.name = 'SyntaxCheckError';
    this.code = code;
  }
}

// -----------------------------------------------------------------------------
// Validation helpers
// -----------------------------------------------------------------------------

function isInsideRoot(root, candidate) {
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

function validatePositiveInteger(value, name, maximum) {
  if (
    !Number.isSafeInteger(value) ||
    value <= 0 ||
    value > maximum
  ) {
    throw new SyntaxCheckError(
      `${name} must be a positive integer not exceeding ${maximum}.`,
      'INVALID_ARGUMENT'
    );
  }

  return value;
}

function truncateOutput(value, maximumBytes) {
  const output = String(value || '');
  const buffer = Buffer.from(output, 'utf8');

  if (buffer.length <= maximumBytes) {
    return output;
  }

  const truncated = buffer.subarray(0, maximumBytes).toString('utf8');

  return `${truncated}\n[Output truncated at ${maximumBytes} bytes.]`;
}

// -----------------------------------------------------------------------------
// Argument parsing
// -----------------------------------------------------------------------------

function parseArguments(argv = []) {
  const options = {
    ...DEFAULTS,
    json: false,
    help: false
  };

  const optionMap = {
    '--root': 'root',
    '--max-files': 'maxFiles',
    '--max-depth': 'maxDepth',
    '--timeout': 'timeoutMs'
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
        'INVALID_ARGUMENT'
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
        'INVALID_ARGUMENT'
      );
    }

    index += 1;

    if (key === 'root') {
      options.root = path.resolve(value);
      continue;
    }

    const number = Number(value);

    const limits = {
      maxFiles: 100000,
      maxDepth: 100,
      timeoutMs: 300000
    };

    options[key] = validatePositiveInteger(
      number,
      argument,
      limits[key]
    );
  }

  return options;
}

// -----------------------------------------------------------------------------
// Root validation
// -----------------------------------------------------------------------------

function validateRoot(requestedRoot) {
  if (
    typeof requestedRoot !== 'string' ||
    requestedRoot.trim().length === 0
  ) {
    throw new SyntaxCheckError(
      'Repository root must be a non-empty path.',
      'INVALID_ROOT'
    );
  }

  let realRoot;

  try {
    realRoot = fs.realpathSync(requestedRoot);
  } catch (error) {
    throw new SyntaxCheckError(
      'Repository root does not exist or cannot be accessed.',
      'INVALID_ROOT',
      { cause: error }
    );
  }

  let stat;

  try {
    stat = fs.statSync(realRoot);
  } catch (error) {
    throw new SyntaxCheckError(
      'Unable to inspect repository root.',
      'INVALID_ROOT',
      { cause: error }
    );
  }

  if (!stat.isDirectory()) {
    throw new SyntaxCheckError(
      'Repository root must be a directory.',
      'INVALID_ROOT'
    );
  }

  return realRoot;
}

// -----------------------------------------------------------------------------
// Directory exclusion
// -----------------------------------------------------------------------------

function isExcluded(entryName) {
  return EXCLUDED_DIRECTORIES.has(entryName);
}

// -----------------------------------------------------------------------------
// Discovery error helper
// -----------------------------------------------------------------------------

function createDiscoveryError(root, target, code, message) {
  return {
    path: path.relative(root, target) || '.',
    code,
    message
  };
}

// -----------------------------------------------------------------------------
// JavaScript file discovery
// -----------------------------------------------------------------------------

function discoverJavaScriptFiles(options = {}) {
  const root = validateRoot(options.root || DEFAULTS.root);

  const maxFiles = options.maxFiles ?? DEFAULTS.maxFiles;
  const maxDepth = options.maxDepth ?? DEFAULTS.maxDepth;

  validatePositiveInteger(maxFiles, 'maxFiles', 100000);
  validatePositiveInteger(maxDepth, 'maxDepth', 100);

  const files = [];
  const errors = [];

  const pending = [{
    directory: root,
    depth: 0
  }];

  let truncated = false;

  while (pending.length > 0) {
    const current = pending.pop();

    let entries;

    try {
      entries = fs.readdirSync(current.directory, {
        withFileTypes: true
      });
    } catch (error) {
      errors.push(
        createDiscoveryError(
          root,
          current.directory,
          error.code || 'DIRECTORY_READ_ERROR',
          'Unable to read directory.'
        )
      );

      continue;
    }

    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      const absolutePath = path.join(
        current.directory,
        entry.name
      );

      // Do not follow symbolic links.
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
              `Maximum directory depth of ${maxDepth} reached.`
            )
          );

          continue;
        }

        pending.push({
          directory: absolutePath,
          depth: current.depth + 1
        });

        continue;
      }

      if (!entry.isFile()) {
        continue;
      }

      if (!EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
        continue;
      }

      if (!isInsideRoot(root, absolutePath)) {
        errors.push(
          createDiscoveryError(
            root,
            absolutePath,
            'PATH_OUTSIDE_ROOT',
            'Discovered path is outside the repository root.'
          )
        );

        continue;
      }

      // Resolve the actual file path again before accepting it.
      // This also detects a path that has become a symlink since
      // the directory entry was originally read.
      let realFilePath;
      let fileStat;

      try {
        realFilePath = fs.realpathSync(absolutePath);
        fileStat = fs.statSync(realFilePath);
      } catch (error) {
        errors.push(
          createDiscoveryError(
            root,
            absolutePath,
            error.code || 'FILE_ACCESS_ERROR',
            'Unable to resolve or inspect JavaScript file.'
          )
        );

        continue;
      }

      if (!isInsideRoot(root, realFilePath)) {
        errors.push(
          createDiscoveryError(
            root,
            absolutePath,
            'PATH_OUTSIDE_ROOT',
            'Resolved file is outside the repository root.'
          )
        );

        continue;
      }

      if (!fileStat.isFile()) {
        continue;
      }

      if (files.length >= maxFiles) {
        errors.push(
          createDiscoveryError(
            root,
            absolutePath,
            'MAX_FILES_REACHED',
            `Maximum JavaScript file count of ${maxFiles} reached.`
          )
        );

        truncated = true;
        return {
          root,
          files,
          errors,
          truncated
        };
      }

      files.push(realFilePath);
    }
  }

  files.sort((a, b) => {
    return path.relative(root, a).localeCompare(
      path.relative(root, b)
    );
  });

  return {
    root,
    files,
    errors,
    truncated
  };
}

// -----------------------------------------------------------------------------
// Syntax validation
// -----------------------------------------------------------------------------

function checkFileSyntax(filePath, options = {}) {
  const timeoutMs = options.timeoutMs ?? DEFAULTS.timeoutMs;

  validatePositiveInteger(
    timeoutMs,
    'timeoutMs',
    300000
  );

  const root = options.root || path.dirname(filePath);

  const result = spawnSync(
    process.execPath,
    ['--check', filePath],
    {
      cwd: root,
      encoding: 'utf8',
      timeout: timeoutMs,
      maxBuffer: DEFAULTS.maxBufferBytes,
      windowsHide: true,
      shell: false,

      // Deliberately do not forward NODE_OPTIONS, NODE_PATH,
      // or the full parent environment to the child process.
      env: {
        PATH: process.env.PATH || '',
        SYSTEMROOT: process.env.SYSTEMROOT || '',
        WINDIR: process.env.WINDIR || '',
        TEMP: process.env.TEMP || '',
        TMP: process.env.TMP || ''
      }
    }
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
          : result.error.message
    };
  }

  if (result.status !== 0) {
    const output = [
      result.stderr,
      result.stdout
    ]
      .filter(Boolean)
      .join('\n')
      .trim();

    return {
      valid: false,
      code: 'SYNTAX_ERROR',
      message: truncateOutput(
        output || `Node.js exited with status ${result.status}.`,
        DEFAULTS.maxOutputBytes
      )
    };
  }

  return {
    valid: true,
    code: null,
    message: null
  };
}

// -----------------------------------------------------------------------------
// Complete syntax check
// -----------------------------------------------------------------------------

function runSyntaxCheck(options = {}) {
  const startedAt = performance.now();

  const discovery = discoverJavaScriptFiles(options);

  const failures = [];
  const checked = [];

  for (const file of discovery.files) {
    const result = checkFileSyntax(file, {
      root: discovery.root,
      timeoutMs: options.timeoutMs
    });

    const relativePath = path.relative(discovery.root, file);

    const record = {
      file: relativePath,
      valid: result.valid,
      code: result.code
    };

    checked.push(record);

    if (!result.valid) {
      failures.push({
        ...record,
        message: result.message
      });
    }
  }

  const durationMs = Math.round(
    performance.now() - startedAt
  );

  const passed =
    failures.length === 0 &&
    discovery.errors.length === 0 &&
    discovery.truncated === false;

  return {
    version: VERSION,
    status: passed ? 'passed' : 'failed',

    runtime: {
      node: process.version,
      executable: process.execPath
    },

    root: discovery.root,

    summary: {
      totalFiles: discovery.files.length,
      checkedFiles: checked.length,
      passedFiles: checked.length - failures.length,
      failedFiles: failures.length,
      discoveryErrors: discovery.errors.length,
      truncated: discovery.truncated,
      durationMs
    },

    checked,
    discoveryErrors: discovery.errors,
    failures
  };
}

// -----------------------------------------------------------------------------
// Help
// -----------------------------------------------------------------------------

function printHelp() {
  process.stdout.write([
    'MedOrbits JavaScript Syntax Checker',
    `Version: ${VERSION}`,
    '',
    'Usage:',
    '  node local-agent/scripts/check-javascript.js [options]',
    '',
    'Options:',
    '  --root PATH       Repository root',
    '  --max-files N     Maximum files to inspect (default: 10000)',
    '  --max-depth N     Maximum directory depth (default: 30)',
    '  --timeout N       Per-file timeout in milliseconds (default: 15000)',
    '  --json            Print machine-readable JSON',
    '  --help, -h        Display this help',
    '',
    'Discovery:',
    '  Includes hidden directories unless explicitly excluded.',
    '  Skips symbolic links and configured dependency/cache directories.',
    '',
    'Exit codes:',
    '  0  All discovered files passed syntax validation',
    '  1  Syntax or discovery validation failed',
    '  2  Invalid arguments or checker execution error',
    ''
  ].join('\n'));
}

// -----------------------------------------------------------------------------
// Main
// -----------------------------------------------------------------------------

function main(argv = process.argv.slice(2)) {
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
        `${JSON.stringify(report, null, 2)}\n`
      );
    } else {
      if (report.failures.length > 0) {
        console.error(
          `JavaScript syntax failures (${report.summary.failedFiles}/${report.summary.totalFiles} files):`
        );

        for (const failure of report.failures) {
          console.error(
            `\n${failure.file}\n${failure.message}`
          );
        }
      }

      for (const error of report.discoveryErrors) {
        console.error(
          `\nDiscovery issue: ${error.path}\n${error.message}`
        );
      }

      if (report.status === 'passed') {
        console.log(
          `JavaScript syntax passed: ${report.summary.checkedFiles} files checked in ${report.summary.durationMs} ms.`
        );
      } else {
        console.error(
          `JavaScript syntax check failed: ${report.summary.failedFiles} syntax failures, ${report.summary.discoveryErrors} discovery issues.`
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
        message: error.message
      }
    };

    if (options?.json) {
      process.stderr.write(
        `${JSON.stringify(output, null, 2)}\n`
      );
    } else {
      console.error(
        `JavaScript checker failed: ${error.message}`
      );
    }

    return 2;
  }
}

// -----------------------------------------------------------------------------
// ESM entry-point detection
// -----------------------------------------------------------------------------

function isMainModule() {
  if (!process.argv[1]) {
    return false;
  }

  try {
    const invokedPath = fs.realpathSync(
      path.resolve(process.argv[1])
    );

    const currentPath = fs.realpathSync(SCRIPT_PATH);

    return invokedPath === currentPath;
  } catch {
    return false;
  }
}

if (isMainModule()) {
  process.exitCode = main();
}

// -----------------------------------------------------------------------------
// Public API
// -----------------------------------------------------------------------------

export {
  VERSION,
  DEFAULTS,
  EXCLUDED_DIRECTORIES,
  EXTENSIONS,
  SyntaxCheckError,
  isInsideRoot,
  validatePositiveInteger,
  truncateOutput,
  parseArguments,
  validateRoot,
  isExcluded,
  discoverJavaScriptFiles,
  checkFileSyntax,
  runSyntaxCheck,
  printHelp,
  main,
  isMainModule
};
