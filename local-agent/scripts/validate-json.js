
'use strict';

/**
 * MedOrbits Local Agent
 * File: /local-agent/scripts/validate-json.js
 * Version: 1.2.0
 *
 * Purpose:
 *   Recursively validate JSON files without modifying repository contents.
 *
 * Runtime: Node.js 20+
 *
 * Usage:
 *   node local-agent/scripts/validate-json.js
 *   node local-agent/scripts/validate-json.js --root .
 *   node local-agent/scripts/validate-json.js --max-files 5000
 *   node local-agent/scripts/validate-json.js --max-file-bytes 5242880
 *   node local-agent/scripts/validate-json.js --json
 */

const fs = require('node:fs');
const path = require('node:path');

const VERSION = '1.2.0';

const DEFAULTS = Object.freeze({
  root: path.resolve(__dirname, '..'),
  maxFiles: 10000,
  maxDepth: 30,
  maxFileBytes: 5 * 1024 * 1024,
  maxTotalBytes: 100 * 1024 * 1024
});

const EXCLUDED_DIRECTORIES = new Set([
  '.git',
  '.svn',
  '.hg',
  'node_modules',
  'coverage',
  'dist',
  'build',
  '.next',
  '.nuxt',
  '.cache',
  '.turbo',
  '.venv',
  'venv',
  '__pycache__'
]);

class JsonValidationError extends Error {
  constructor(message, code = 'JSON_VALIDATION_ERROR', options = {}) {
    super(message, options);
    this.name = 'JsonValidationError';
    this.code = code;
  }
}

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

function parseArguments(argv) {
  const options = {
    ...DEFAULTS,
    json: false,
    includeHidden: false
  };

  const numericOptions = {
    '--max-files': 'maxFiles',
    '--max-depth': 'maxDepth',
    '--max-file-bytes': 'maxFileBytes',
    '--max-total-bytes': 'maxTotalBytes'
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

    if (argument === '--root') {
      const value = argv[index + 1];

      if (!value || value.startsWith('--')) {
        throw new JsonValidationError(
          '--root requires a directory.',
          'INVALID_ARGUMENT'
        );
      }

      options.root = path.resolve(value);
      index += 1;
      continue;
    }

    const key = numericOptions[argument];

    if (!key) {
      throw new JsonValidationError(
        `Unknown argument: ${argument}`,
        'INVALID_ARGUMENT'
      );
    }

    const value = argv[index + 1];
    const number = Number(value);

    if (
      !value ||
      value.startsWith('--') ||
      !Number.isSafeInteger(number) ||
      number <= 0
    ) {
      throw new JsonValidationError(
        `Invalid value for ${argument}.`,
        'INVALID_ARGUMENT'
      );
    }

    options[key] = number;
    index += 1;
  }

  if (options.maxFiles > 100000) {
    throw new JsonValidationError(
      '--max-files cannot exceed 100000.',
      'INVALID_ARGUMENT'
    );
  }

  if (options.maxDepth > 100) {
    throw new JsonValidationError(
      '--max-depth cannot exceed 100.',
      'INVALID_ARGUMENT'
    );
  }

  if (options.maxFileBytes > 100 * 1024 * 1024) {
    throw new JsonValidationError(
      '--max-file-bytes cannot exceed 100 MiB.',
      'INVALID_ARGUMENT'
    );
  }

  if (options.maxTotalBytes > 1024 * 1024 * 1024) {
    throw new JsonValidationError(
      '--max-total-bytes cannot exceed 1 GiB.',
      'INVALID_ARGUMENT'
    );
  }

  if (options.maxFileBytes > options.maxTotalBytes) {
    throw new JsonValidationError(
      'Maximum individual file size cannot exceed total read size.',
      'INVALID_ARGUMENT'
    );
  }

  return options;
}

function validateRoot(requestedRoot) {
  let root;

  try {
    root = fs.realpathSync(requestedRoot);
  } catch (error) {
    throw new JsonValidationError(
      'Repository root does not exist or cannot be accessed.',
      'INVALID_ROOT',
      { cause: error }
    );
  }

  if (!fs.statSync(root).isDirectory()) {
    throw new JsonValidationError(
      'Repository root must be a directory.',
      'INVALID_ROOT'
    );
  }

  return root;
}

function isExcludedDirectory(name, includeHidden = false) {
  if (EXCLUDED_DIRECTORIES.has(name)) {
    return true;
  }

  return !includeHidden && name.startsWith('.');
}

function discoverJsonFiles(options = {}) {
  const root = validateRoot(options.root || DEFAULTS.root);
  const maxFiles = options.maxFiles || DEFAULTS.maxFiles;
  const maxDepth = options.maxDepth || DEFAULTS.maxDepth;

  const files = [];
  const errors = [];

  const pending = [{
    directory: root,
    depth: 0
  }];

  let truncated = false;

  while (pending.length > 0 && !truncated) {
    const current = pending.pop();

    let entries;

    try {
      entries = fs.readdirSync(current.directory, {
        withFileTypes: true
      });
    } catch (error) {
      errors.push({
        path: path.relative(root, current.directory),
        code: error.code || 'DIRECTORY_READ_ERROR',
        message: 'Unable to read directory.'
      });

      continue;
    }

    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      const absolutePath = path.join(
        current.directory,
        entry.name
      );

      if (entry.isSymbolicLink()) {
        continue;
      }

      if (entry.isDirectory()) {
        if (isExcludedDirectory(
          entry.name,
          options.includeHidden === true
        )) {
          continue;
        }

        if (current.depth >= maxDepth) {
          errors.push({
            path: path.relative(root, absolutePath),
            code: 'MAX_DEPTH_REACHED',
            message: 'Maximum directory depth reached.'
          });

          continue;
        }

        pending.push({
          directory: absolutePath,
          depth: current.depth + 1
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
        errors.push({
          path: entry.name,
          code: 'PATH_OUTSIDE_ROOT',
          message: 'Discovered file is outside the repository root.'
        });

        continue;
      }

      if (files.length >= maxFiles) {
        truncated = true;

        errors.push({
          path: path.relative(root, absolutePath),
          code: 'MAX_FILES_REACHED',
          message: `Maximum file count of ${maxFiles} reached.`
        });

        break;
      }

      files.push(absolutePath);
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

function readJsonFile(filePath, options = {}) {
  const maxFileBytes = options.maxFileBytes || DEFAULTS.maxFileBytes;

  let descriptor;

  try {
    descriptor = fs.openSync(
      filePath,
      fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0)
    );

    const stat = fs.fstatSync(descriptor);

    if (!stat.isFile()) {
      throw new JsonValidationError(
        'Target is not a regular file.',
        'UNSAFE_FILE'
      );
    }

    if (stat.size > maxFileBytes) {
      throw new JsonValidationError(
        `File exceeds the ${maxFileBytes}-byte limit.`,
        'FILE_TOO_LARGE'
      );
    }

    const chunks = [];
    const buffer = Buffer.alloc(64 * 1024);
    let totalBytes = 0;

    while (true) {
      const bytesRead = fs.readSync(
        descriptor,
        buffer,
        0,
        buffer.length,
        null
      );

      if (bytesRead === 0) {
        break;
      }

      totalBytes += bytesRead;

      if (totalBytes > maxFileBytes) {
        throw new JsonValidationError(
          'File exceeded the permitted read size.',
          'FILE_TOO_LARGE'
        );
      }

      chunks.push(Buffer.from(buffer.subarray(0, bytesRead)));
    }

    const content = Buffer.concat(chunks).toString('utf8');

    return {
      bytes: totalBytes,
      value: JSON.parse(content)
    };
  } catch (error) {
    if (error instanceof JsonValidationError) {
      throw error;
    }

    if (error instanceof SyntaxError) {
      throw new JsonValidationError(
        error.message,
        'INVALID_JSON',
        { cause: error }
      );
    }

    if (error.code === 'ELOOP') {
      throw new JsonValidationError(
        'Symbolic link access is not permitted.',
        'UNSAFE_FILE',
        { cause: error }
      );
    }

    throw new JsonValidationError(
      'Unable to safely read JSON file.',
      'FILE_READ_ERROR',
      { cause: error }
    );
  } finally {
    if (descriptor !== undefined) {
      fs.closeSync(descriptor);
    }
  }
}

function validateJsonFiles(options = {}) {
  const discovery = discoverJsonFiles(options);

  const failures = [];
  const results = [];

  let checked = 0;
  let passed = 0;
  let totalBytes = 0;
  let budgetExceeded = false;

  for (const file of discovery.files) {
    const relativePath = path.relative(discovery.root, file);

    if (budgetExceeded) {
      break;
    }

    try {
      const result = readJsonFile(file, {
        maxFileBytes: options.maxFileBytes
      });

      if (
        totalBytes + result.bytes >
        (options.maxTotalBytes || DEFAULTS.maxTotalBytes)
      ) {
        budgetExceeded = true;

        discovery.errors.push({
          path: relativePath,
          code: 'MAX_TOTAL_BYTES_REACHED',
          message: 'Maximum total JSON read size reached.'
        });

        break;
      }

      totalBytes += result.bytes;
      checked += 1;
      passed += 1;

      results.push({
        file: relativePath,
        valid: true,
        bytes: result.bytes
      });
    } catch (error) {
      checked += 1;

      const failure = {
        file: relativePath,
        valid: false,
        code: error.code || 'JSON_VALIDATION_ERROR',
        message: error.message
      };

      failures.push(failure);
      results.push(failure);
    }
  }

  return {
    version: VERSION,
    status:
      failures.length === 0 &&
      discovery.errors.length === 0
        ? 'passed'
        : 'failed',
    root: discovery.root,
    discovered: discovery.files.length,
    checked,
    passed,
    failed: failures.length,
    totalBytes,
    discoveryErrors: discovery.errors,
    failures,
    results,
    truncated: discovery.truncated || budgetExceeded
  };
}

function printHelp() {
  process.stdout.write([
    'MedOrbits JSON Validator',
    '',
    'Usage:',
    '  node local-agent/scripts/validate-json.js [options]',
    '',
    'Options:',
    '  --root PATH             Repository root',
    '  --max-files N           Maximum JSON files',
    '  --max-depth N           Maximum directory depth',
    '  --max-file-bytes N      Maximum individual file size',
    '  --max-total-bytes N     Maximum cumulative read size',
    '  --include-hidden        Include hidden directories',
    '  --json                  Machine-readable report',
    '  --help                  Display help',
    ''
  ].join('\n'));
}

function main(argv = process.argv.slice(2)) {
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
        `${JSON.stringify(report, null, 2)}\n`
      );
    } else {
      for (const failure of report.failures) {
        console.error(
          `Invalid JSON: ${failure.file}\n${failure.message}\n`
        );
      }

      for (const issue of report.discoveryErrors) {
        console.error(
          `Discovery issue: ${issue.path || '.'}\n${issue.message}\n`
        );
      }

      if (report.status === 'passed') {
        console.log(
          `JSON validation passed: ${report.checked} files checked.`
        );
      } else {
        console.error(
          `JSON validation failed: ${report.failed} invalid files, ${report.discoveryErrors.length} discovery issues.`
        );
      }

      console.log(`Total bytes read: ${report.totalBytes}`);
    }

    return report.status === 'passed' ? 0 : 1;
  } catch (error) {
    const output = {
      status: 'failed',
      error: {
        code: error.code || 'VALIDATOR_ERROR',
        message: error.message
      }
    };

    if (options?.json) {
      process.stderr.write(
        `${JSON.stringify(output, null, 2)}\n`
      );
    } else {
      console.error(`JSON validator failed: ${error.message}`);
    }

    return 2;
  }
}

if (require.main === module) {
  process.exitCode = main();
}

module.exports = {
  VERSION,
  DEFAULTS,
  EXCLUDED_DIRECTORIES,
  JsonValidationError,
  isInsideRoot,
  parseArguments,
  validateRoot,
  isExcludedDirectory,
  discoverJsonFiles,
  readJsonFile,
  validateJsonFiles,
  printHelp,
  main
};
