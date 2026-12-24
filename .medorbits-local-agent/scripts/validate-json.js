// =============================================================================
// MEDORBITS GLOBAL
// File: /local-agent/scripts/validate-json.js
// Version: 1.4.0
//
// Purpose:
//   Recursively discover and validate strict JSON files without
//   modifying repository contents.
//
// Runtime:
//   Node.js 22+
//   ES Modules
//
// Usage:
//   node .medorbits-local-agent/scripts/validate-json.js
//
// Options:
//   --root PATH
//   --max-files N
//   --max-depth N
//   --max-file-bytes N
//   --max-total-bytes N
//   --include-hidden
//   --exclude-hidden
//   --json
//   --help
//
// Security:
//   - Does not execute discovered files.
//   - Does not modify repository contents.
//   - Rejects symbolic links.
//   - Validates resolved paths against repository root.
//   - Enforces individual and cumulative read limits.
//   - Rejects invalid UTF-8 input.
//   - Detects files changed during reading.
//   - Uses strict JSON.parse validation.
//   - Reports discovery failures and incomplete scans.
//
// Scope:
//   Validates .json files only.
//   JSONC files require a separate JSONC-aware validator.
// =============================================================================

import fs from 'node:fs';
import path from 'node:path';
import { TextDecoder } from 'node:util';
import { fileURLToPath } from 'node:url';

// MODULE CONFIGURATION

export const VERSION = '1.4.0';

const SCRIPT_PATH = fileURLToPath(import.meta.url);
const SCRIPT_DIR = path.dirname(SCRIPT_PATH);

const MIB = 1024 * 1024;
const GIB = 1024 * MIB;

export const DEFAULTS = Object.freeze({
  root: path.resolve(SCRIPT_DIR, '../..'),
  maxFiles: 10_000,
  maxDepth: 30,
  maxFileBytes: 5 * MIB,
  maxTotalBytes: 100 * MIB,
  includeHidden: true,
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

// ERRORS

export class JsonValidationError extends Error {
  constructor(message, code = 'JSON_VALIDATION_ERROR', options = {}) {
    super(message, options);

    this.name = 'JsonValidationError';
    this.code = code;
    this.bytesRead = options.bytesRead ?? 0;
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
    throw new JsonValidationError(
      `${name} must be a positive integer not exceeding ${maximum}.`,
      'INVALID_ARGUMENT',
    );
  }

  return value;
}

// ARGUMENT PARSING

export function parseArguments(argv = []) {
  const options = {
    ...DEFAULTS,
    json: false,
    help: false,
  };

  const numericOptions = {
    '--max-files': {
      key: 'maxFiles',
      maximum: 100_000,
    },
    '--max-depth': {
      key: 'maxDepth',
      maximum: 100,
    },
    '--max-file-bytes': {
      key: 'maxFileBytes',
      maximum: 100 * MIB,
    },
    '--max-total-bytes': {
      key: 'maxTotalBytes',
      maximum: GIB,
    },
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

    if (argument === '--include-hidden') {
      options.includeHidden = true;
      continue;
    }

    if (argument === '--exclude-hidden') {
      options.includeHidden = false;
      continue;
    }

    if (argument === '--root') {
      const value = argv[index + 1];

      if (!value || value.startsWith('--')) {
        throw new JsonValidationError(
          '--root requires a directory path.',
          'INVALID_ARGUMENT',
        );
      }

      options.root = path.resolve(value);
      index += 1;
      continue;
    }

    const definition = numericOptions[argument];

    if (!definition) {
      throw new JsonValidationError(
        `Unknown argument: ${argument}`,
        'INVALID_ARGUMENT',
      );
    }

    const value = argv[index + 1];

    if (!value || value.startsWith('--')) {
      throw new JsonValidationError(
        `Missing value for ${argument}.`,
        'INVALID_ARGUMENT',
      );
    }

    options[definition.key] = validatePositiveInteger(
      Number(value),
      argument,
      definition.maximum,
    );

    index += 1;
  }

  if (options.maxFileBytes > options.maxTotalBytes) {
    throw new JsonValidationError(
      'Maximum individual file size cannot exceed total read size.',
      'INVALID_ARGUMENT',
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
    throw new JsonValidationError(
      'Repository root must be a non-empty path.',
      'INVALID_ROOT',
    );
  }

  let root;

  try {
    root = fs.realpathSync(requestedRoot);
  } catch (error) {
    throw new JsonValidationError(
      'Repository root does not exist or cannot be accessed.',
      'INVALID_ROOT',
      { cause: error },
    );
  }

  try {
    if (!fs.statSync(root).isDirectory()) {
      throw new JsonValidationError(
        'Repository root must be a directory.',
        'INVALID_ROOT',
      );
    }
  } catch (error) {
    if (error instanceof JsonValidationError) {
      throw error;
    }

    throw new JsonValidationError(
      'Unable to inspect repository root.',
      'INVALID_ROOT',
      { cause: error },
    );
  }

  return root;
}

// DIRECTORY EXCLUSION

export function isExcludedDirectory(name, includeHidden = true) {
  return (
    EXCLUDED_DIRECTORIES.has(name) ||
    (!includeHidden && name.startsWith('.'))
  );
}

// DISCOVERY ERROR

function createDiscoveryError(root, target, code, message) {
  return {
    path: path.relative(root, target) || '.',
    code,
    message,
  };
}

// JSON DISCOVERY

export function discoverJsonFiles(options = {}) {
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

  const includeHidden =
    options.includeHidden ?? DEFAULTS.includeHidden;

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
        if (isExcludedDirectory(entry.name, includeHidden)) {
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
        path.extname(entry.name).toLowerCase() !== '.json'
      ) {
        continue;
      }

      if (!isInsideRoot(root, absolutePath)) {
        errors.push(
          createDiscoveryError(
            root,
            absolutePath,
            'PATH_OUTSIDE_ROOT',
            'Discovered file is outside the repository root.',
          ),
        );

        continue;
      }

      if (files.length >= maxFiles) {
        truncated = true;

        errors.push(
          createDiscoveryError(
            root,
            absolutePath,
            'MAX_FILES_REACHED',
            `Maximum JSON file count of ${maxFiles} reached.`,
          ),
        );

        break;
      }

      try {
        const realPath = fs.realpathSync(absolutePath);

        if (!isInsideRoot(root, realPath)) {
          errors.push(
            createDiscoveryError(
              root,
              absolutePath,
              'PATH_OUTSIDE_ROOT',
              'Resolved JSON file is outside the repository root.',
            ),
          );

          continue;
        }

        // Preserve the original path so the reader can reject
        // a symbolic link introduced after discovery.
        files.push(absolutePath);
      } catch (error) {
        errors.push(
          createDiscoveryError(
            root,
            absolutePath,
            error.code || 'FILE_RESOLUTION_ERROR',
            'Unable to resolve JSON file path.',
          ),
        );
      }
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

// STRICT UTF-8 DECODING

export function decodeUtf8(buffer) {
  try {
    const decoder = new TextDecoder('utf-8', {
      fatal: true,
    });

    return decoder.decode(buffer);
  } catch (error) {
    throw new JsonValidationError(
      'File contains invalid UTF-8 encoding.',
      'INVALID_UTF8',
      { cause: error },
    );
  }
}

// JSON FILE READING

export function readJsonFile(filePath, options = {}) {
  const maxFileBytes = validatePositiveInteger(
    options.maxFileBytes ?? DEFAULTS.maxFileBytes,
    'maxFileBytes',
    100 * MIB,
  );

  const maxReadBytes = validatePositiveInteger(
    options.maxReadBytes ?? maxFileBytes,
    'maxReadBytes',
    GIB,
  );

  if (maxFileBytes > maxReadBytes) {
    // A remaining read allowance may be smaller than the individual
    // file limit, so this is valid. The actual file size is checked below.
  }

  let descriptor;
  let totalBytes = 0;

  try {
    const realPath = fs.realpathSync(filePath);

    if (
      options.root &&
      !isInsideRoot(options.root, realPath)
    ) {
      throw new JsonValidationError(
        'Resolved file is outside the repository root.',
        'PATH_OUTSIDE_ROOT',
      );
    }

    const linkStat = fs.lstatSync(filePath);

    if (
      linkStat.isSymbolicLink() ||
      !linkStat.isFile()
    ) {
      throw new JsonValidationError(
        'Symbolic links and non-regular files are not permitted.',
        'UNSAFE_FILE',
      );
    }

    const flags =
      fs.constants.O_RDONLY |
      (fs.constants.O_NOFOLLOW || 0);

    descriptor = fs.openSync(filePath, flags);

    const stat = fs.fstatSync(descriptor);

    if (
      !stat.isFile() ||
      stat.dev !== linkStat.dev ||
      stat.ino !== linkStat.ino
    ) {
      throw new JsonValidationError(
        'File identity changed during opening.',
        'UNSAFE_FILE',
      );
    }

    if (stat.size > maxFileBytes) {
      throw new JsonValidationError(
        `File exceeds the ${maxFileBytes}-byte individual file limit.`,
        'FILE_TOO_LARGE',
      );
    }

    if (stat.size > maxReadBytes) {
      throw new JsonValidationError(
        'File exceeds the remaining cumulative read allowance.',
        'MAX_TOTAL_BYTES_REACHED',
      );
    }

    const chunks = [];
    const buffer = Buffer.alloc(64 * 1024);

    while (totalBytes < stat.size) {
      const bytesToRead = Math.min(
        buffer.length,
        stat.size - totalBytes,
      );

      const bytesRead = fs.readSync(
        descriptor,
        buffer,
        0,
        bytesToRead,
        null,
      );

      if (bytesRead === 0) {
        throw new JsonValidationError(
          'File changed or was truncated during reading.',
          'FILE_CHANGED',
          { bytesRead: totalBytes },
        );
      }

      totalBytes += bytesRead;

      chunks.push(
        Buffer.from(buffer.subarray(0, bytesRead)),
      );
    }

    const finalStat = fs.fstatSync(descriptor);

    if (
      finalStat.size !== stat.size ||
      finalStat.mtimeMs !== stat.mtimeMs
    ) {
      throw new JsonValidationError(
        'File changed during reading.',
        'FILE_CHANGED',
        { bytesRead: totalBytes },
      );
    }

    const content = decodeUtf8(Buffer.concat(chunks));

    let value;

    try {
      value = JSON.parse(content);
    } catch (error) {
      throw new JsonValidationError(
        error.message,
        'INVALID_JSON',
        {
          cause: error,
          bytesRead: totalBytes,
        },
      );
    }

    return {
      bytes: totalBytes,
      value,
    };
  } catch (error) {
    if (error instanceof JsonValidationError) {
      if (error.bytesRead === 0 && totalBytes > 0) {
        error.bytesRead = totalBytes;
      }

      throw error;
    }

    if (error.code === 'ELOOP') {
      throw new JsonValidationError(
        'Symbolic link access is not permitted.',
        'UNSAFE_FILE',
        {
          cause: error,
          bytesRead: totalBytes,
        },
      );
    }

    if (error.code === 'ENOENT') {
      throw new JsonValidationError(
        'JSON file no longer exists.',
        'FILE_NOT_FOUND',
        {
          cause: error,
          bytesRead: totalBytes,
        },
      );
    }

    throw new JsonValidationError(
      'Unable to safely read JSON file.',
      'FILE_READ_ERROR',
      {
        cause: error,
        bytesRead: totalBytes,
      },
    );
  } finally {
    if (descriptor !== undefined) {
      try {
        fs.closeSync(descriptor);
      } catch {
        // Preserve the original validation result.
      }
    }
  }
}

// JSON VALIDATION

export function validateJsonFiles(options = {}) {
  const maxFileBytes = validatePositiveInteger(
    options.maxFileBytes ?? DEFAULTS.maxFileBytes,
    'maxFileBytes',
    100 * MIB,
  );

  const maxTotalBytes = validatePositiveInteger(
    options.maxTotalBytes ?? DEFAULTS.maxTotalBytes,
    'maxTotalBytes',
    GIB,
  );

  if (maxFileBytes > maxTotalBytes) {
    throw new JsonValidationError(
      'Maximum individual file size cannot exceed total read size.',
      'INVALID_ARGUMENT',
    );
  }

  const discovery = discoverJsonFiles(options);

  const failures = [];
  const results = [];

  let checked = 0;
  let passed = 0;
  let totalBytes = 0;
  let budgetExceeded = false;

  for (const file of discovery.files) {
    const relativePath = path.relative(
      discovery.root,
      file,
    );

    if (budgetExceeded) {
      break;
    }

    const remainingBytes = maxTotalBytes - totalBytes;

    if (remainingBytes <= 0) {
      budgetExceeded = true;

      discovery.errors.push({
        path: relativePath,
        code: 'MAX_TOTAL_BYTES_REACHED',
        message: 'Maximum cumulative JSON read size reached.',
      });

      break;
    }

    try {
      const result = readJsonFile(file, {
        root: discovery.root,
        maxFileBytes,
        maxReadBytes: remainingBytes,
      });

      totalBytes += result.bytes;
      checked += 1;
      passed += 1;

      results.push({
        file: relativePath,
        valid: true,
        bytes: result.bytes,
      });
    } catch (error) {
      totalBytes += error.bytesRead || 0;
      checked += 1;

      if (error.code === 'MAX_TOTAL_BYTES_REACHED') {
        budgetExceeded = true;

        discovery.errors.push({
          path: relativePath,
          code: error.code,
          message: error.message,
        });

        break;
      }

      const failure = {
        file: relativePath,
        valid: false,
        code: error.code || 'JSON_VALIDATION_ERROR',
        message: error.message,
        bytes: error.bytesRead || 0,
      };

      failures.push(failure);
      results.push(failure);
    }
  }

  const skipped = discovery.files.length - checked;
  const failed = failures.length;

  const status =
    failed === 0 &&
    discovery.errors.length === 0 &&
    !discovery.truncated &&
    !budgetExceeded &&
    skipped === 0
      ? 'passed'
      : 'failed';

  return {
    version: VERSION,
    status,
    root: discovery.root,
    summary: {
      discovered: discovery.files.length,
      checked,
      passed,
      failed,
      skipped,
      discoveryErrors: discovery.errors.length,
      totalBytes,
      maxFileBytes,
      maxTotalBytes,
      truncated: discovery.truncated || budgetExceeded,
    },
    discoveryErrors: discovery.errors,
    failures,
    results,
  };
}

// HELP

export function printHelp() {
  process.stdout.write([
    'MedOrbits JSON Validator',
    `Version: ${VERSION}`,
    '',
    'Usage:',
    '  node local-agent/scripts/validate-json.js [options]',
    '',
    'Options:',
    '  --root PATH             Repository root',
    '  --max-files N           Maximum JSON files (default: 10000)',
    '  --max-depth N           Maximum directory depth (default: 30)',
    '  --max-file-bytes N      Maximum individual file size (default: 5 MiB)',
    '  --max-total-bytes N     Maximum cumulative read size (default: 100 MiB)',
    '  --include-hidden        Include hidden directories (default)',
    '  --exclude-hidden        Skip hidden directories',
    '  --json                  Print machine-readable JSON',
    '  --help, -h              Display this help',
    '',
    'Discovery:',
    '  Scans .json files recursively.',
    '  Includes hidden directories by default.',
    '  Excludes configured dependency, VCS, cache, and build directories.',
    '  Does not follow symbolic links.',
    '',
    'JSON format:',
    '  Strict JSON only. JSONC files are not validated.',
    '',
    'Exit codes:',
    '  0  All discovered JSON files passed validation',
    '  1  Validation, discovery, or resource-limit failure',
    '  2  Invalid arguments or execution error',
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

    const report = validateJsonFiles(options);

    if (options.json) {
      process.stdout.write(
        `${JSON.stringify(report, null, 2)}\n`,
      );
    } else {
      for (const failure of report.failures) {
        console.error(
          `Invalid JSON: ${failure.file}\n` +
          `${failure.code}: ${failure.message}\n`,
        );
      }

      for (const issue of report.discoveryErrors) {
        console.error(
          `Discovery issue: ${issue.path}\n` +
          `${issue.code}: ${issue.message}\n`,
        );
      }

      if (report.status === 'passed') {
        console.log(
          `JSON validation passed: ${report.summary.checked} files checked.`,
        );
      } else {
        console.error(
          [
            'JSON validation failed:',
            `${report.summary.failed} invalid files,`,
            `${report.summary.discoveryErrors} discovery issues,`,
            `${report.summary.skipped} skipped files.`,
          ].join(' '),
        );
      }

      console.log(
        `Total bytes read: ${report.summary.totalBytes}`,
      );

      console.log(
        `Files discovered: ${report.summary.discovered}`,
      );
    }

    return report.status === 'passed' ? 0 : 1;
  } catch (error) {
    const output = {
      version: VERSION,
      status: 'failed',
      error: {
        code: error.code || 'VALIDATOR_ERROR',
        message: error.message,
      },
    };

    if (options?.json) {
      process.stderr.write(
        `${JSON.stringify(output, null, 2)}\n`,
      );
    } else {
      console.error(
        `JSON validator failed: ${error.message}`,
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
    const invokedPath = fs.realpathSync(
      path.resolve(process.argv[1]),
    );

    const currentPath = fs.realpathSync(SCRIPT_PATH);

    return invokedPath === currentPath;
  } catch {
    return false;
  }
}

// EXECUTION

if (isMainModule()) {
  process.exitCode = main();
}