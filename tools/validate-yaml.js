
#!/usr/bin/env node

/**
 * =============================================================================
 * MEDORBITS -- YAML VALIDATOR
 *
 * File: tools/validate-yaml.js
 * Version: 3.1.0
 *
 * Requirements:
 *   Node.js >= 22
 *   yaml >= 2.0.0
 *
 * Install:
 *   npm install --save-dev yaml
 *
 * Usage:
 *   node tools/validate-yaml.js
 *   node tools/validate-yaml.js --strict
 *   node tools/validate-yaml.js .github/workflows
 *   node tools/validate-yaml.js .github/workflows/ci.yml
 *   node tools/validate-yaml.js tools .github/workflows
 *   node tools/validate-yaml.js --max-file-size 10
 *
 * Exit codes:
 *   0 = validation successful
 *   1 = validation failure, warning in strict mode, or skipped files
 *   2 = configuration or runtime failure
 *
 * Safety:
 *   - Read-only operation.
 *   - No shell execution.
 *   - No dependency installation.
 *   - No automatic formatting.
 *   - Rejects paths outside repository root.
 *   - Rejects explicitly supplied symbolic links.
 *   - Does not traverse discovered symbolic links.
 *   - Bounded file reads.
 * =============================================================================
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TextDecoder } from 'node:util';

// =============================================================================
// CONFIGURATION
// =============================================================================

const SCRIPT_FILE = fileURLToPath(import.meta.url);
const SCRIPT_DIR = path.dirname(SCRIPT_FILE);
const ROOT = path.resolve(SCRIPT_DIR, '..');

const SCRIPT_VERSION = '3.1.0';

const DEFAULT_MAX_FILE_SIZE = 5 * 1024 * 1024;
const MIN_FILE_SIZE = 1 * 1024 * 1024;
const MAX_FILE_SIZE = 100 * 1024 * 1024;
const READ_CHUNK_SIZE = 64 * 1024;

const EXCLUDED_DIRS = new Set([
  '.git',
  'node_modules',
  '.venv',
  'venv',
  'vendor',
  '__pycache__',
  'dist',
  'build',
  'coverage',
  '.next',
  '.cache',
  '.turbo',
  '.pytest_cache',
  '.mypy_cache',
  '.ruff_cache'
]);

const YAML_EXTENSIONS = new Set([
  '.yaml',
  '.yml'
]);

const UTF8_DECODER = new TextDecoder('utf-8', {
  fatal: true
});

// =============================================================================
// OUTPUT
// =============================================================================

function print(message = '') {
  process.stdout.write(`${message}\n`);
}

function info(message) {
  print(`[INFO] ${message}`);
}

function pass(message) {
  print(`[PASS] ${message}`);
}

function warn(message) {
  print(`[WARN] ${message}`);
}

function fail(message) {
  print(`[FAIL] ${message}`);
}

function fatal(message) {
  process.stderr.write(`[FATAL] ${message}\n`);
  process.exitCode = 2;
}

// =============================================================================
// CLI
// =============================================================================

function showHelp() {
  print(`
MedOrbits YAML Validator v${SCRIPT_VERSION}

Usage:
  node tools/validate-yaml.js [options] [paths...]

Examples:
  node tools/validate-yaml.js
  node tools/validate-yaml.js --strict
  node tools/validate-yaml.js .github/workflows
  node tools/validate-yaml.js .github/workflows/ci.yml
  node tools/validate-yaml.js tools .github/workflows
  node tools/validate-yaml.js --max-file-size 10

Options:
  --strict                 Treat parser warnings as failures.
  --max-file-size <mb>     Maximum YAML file size (1-100 MB).
  --help, -h               Display help.
  --version                Display version.

Validation:
  - YAML 1.2 syntax
  - Multiple YAML documents
  - Duplicate mapping keys
  - Parser errors and warnings
  - UTF-8 encoding
  - NUL-byte detection
  - File-size limits

Safety:
  - Read-only operation
  - No automatic formatting
  - No file modification
  - No symbolic-link traversal
  - No dependency installation

Exit codes:
  0 = validation successful
  1 = validation failure, warning in strict mode, or skipped files
  2 = configuration or runtime failure
`);
}

function parseArguments(argv) {
  const options = {
    strict: false,
    help: false,
    version: false,
    maxFileSize: DEFAULT_MAX_FILE_SIZE,
    targets: []
  };

  const seen = new Set();

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];

    if (argument === '--') {
      options.targets.push(...argv.slice(index + 1));
      break;
    }

    if (argument === '--strict') {
      if (seen.has(argument)) {
        throw new Error(`Duplicate option: ${argument}`);
      }

      seen.add(argument);
      options.strict = true;
      continue;
    }

    if (argument === '--help' || argument === '-h') {
      if (seen.has('--help')) {
        throw new Error('Duplicate help option.');
      }

      seen.add('--help');
      options.help = true;
      continue;
    }

    if (argument === '--version') {
      if (seen.has(argument)) {
        throw new Error('Duplicate version option.');
      }

      seen.add(argument);
      options.version = true;
      continue;
    }

    if (argument === '--max-file-size') {
      if (seen.has(argument)) {
        throw new Error('Duplicate --max-file-size option.');
      }

      seen.add(argument);

      const value = argv[++index];

      if (!value || !/^\d+$/.test(value)) {
        throw new Error(
          '--max-file-size requires a positive integer in megabytes.'
        );
      }

      const megabytes = Number(value);

      if (
        !Number.isSafeInteger(megabytes) ||
        megabytes < 1 ||
        megabytes > 100
      ) {
        throw new Error(
          '--max-file-size must be between 1 and 100 MB.'
        );
      }

      options.maxFileSize = megabytes * 1024 * 1024;
      continue;
    }

    if (argument.startsWith('-')) {
      throw new Error(`Unknown option: ${argument}`);
    }

    options.targets.push(argument);
  }

  if (options.help && options.version) {
    throw new Error('--help and --version cannot be combined.');
  }

  return options;
}

// =============================================================================
// PATH SECURITY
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

function getRelativePath(target) {
  return path.relative(ROOT, target)
    .split(path.sep)
    .join('/') || '.';
}

function isYamlFile(filePath) {
  return YAML_EXTENSIONS.has(
    path.extname(filePath).toLowerCase()
  );
}

function inspectPathWithoutSymlinks(target) {
  if (!isInsideRoot(target)) {
    return {
      ok: false,
      reason: `Path escapes repository root: ${target}`
    };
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
          ok: false,
          missing: true,
          reason: `Path does not exist: ${getRelativePath(current)}`
        };
      }

      return {
        ok: false,
        reason: `Cannot inspect ${getRelativePath(current)}: ${error.message}`
      };
    }

    if (stat.isSymbolicLink()) {
      return {
        ok: false,
        reason: `Symbolic links are not permitted: ${getRelativePath(current)}`
      };
    }
  }

  return { ok: true };
}

function validateRepositoryRoot() {
  let stat;

  try {
    stat = fs.lstatSync(ROOT);
  } catch (error) {
    return `Cannot inspect repository root: ${error.message}`;
  }

  if (!stat.isDirectory() || stat.isSymbolicLink()) {
    return 'Repository root must be a real directory.';
  }

  try {
    const realRoot = fs.realpathSync(ROOT);

    if (path.resolve(realRoot) !== path.resolve(ROOT)) {
      return 'Repository root resolves to an unexpected location.';
    }
  } catch (error) {
    return `Cannot resolve repository root: ${error.message}`;
  }

  return null;
}

// =============================================================================
// YAML DISCOVERY
// =============================================================================

function collectYamlFiles(target, state) {
  const inspection = inspectPathWithoutSymlinks(target);

  if (!inspection.ok) {
    throw new Error(inspection.reason);
  }

  const stat = fs.lstatSync(target);

  if (stat.isSymbolicLink()) {
    throw new Error(
      `Symbolic links are not accepted: ${target}`
    );
  }

  if (stat.isFile()) {
    if (!isYamlFile(target)) {
      throw new Error(`Not a YAML file: ${target}`);
    }

    state.files.push(path.resolve(target));
    return;
  }

  if (!stat.isDirectory()) {
    throw new Error(
      `Unsupported filesystem entry: ${target}`
    );
  }

  const entries = fs.readdirSync(target, {
    withFileTypes: true
  });

  entries.sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    const fullPath = path.join(target, entry.name);

    if (entry.isSymbolicLink()) {
      state.symlinksSkipped += 1;

      state.scanWarnings.push(
        `Symbolic link skipped: ${getRelativePath(fullPath)}`
      );

      continue;
    }

    if (entry.isDirectory()) {
      if (EXCLUDED_DIRS.has(entry.name)) {
        continue;
      }

      collectYamlFiles(fullPath, state);
      continue;
    }

    if (entry.isFile() && isYamlFile(entry.name)) {
      state.files.push(path.resolve(fullPath));
    }
  }
}

// =============================================================================
// BOUNDED FILE READING
// =============================================================================

function readBoundedFile(descriptor, maxFileSize) {
  const chunks = [];
  let totalBytes = 0;

  while (true) {
    const remaining = maxFileSize + 1 - totalBytes;

    if (remaining <= 0) {
      return {
        exceeded: true,
        buffer: null
      };
    }

    const chunkSize = Math.min(
      READ_CHUNK_SIZE,
      remaining
    );

    const buffer = Buffer.allocUnsafe(chunkSize);

    const bytesRead = fs.readSync(
      descriptor,
      buffer,
      0,
      chunkSize,
      null
    );

    if (bytesRead === 0) {
      break;
    }

    totalBytes += bytesRead;

    if (totalBytes > maxFileSize) {
      return {
        exceeded: true,
        buffer: null
      };
    }

    chunks.push(buffer.subarray(0, bytesRead));
  }

  return {
    exceeded: false,
    buffer: Buffer.concat(chunks, totalBytes)
  };
}

function readYamlSource(file, maxFileSize) {
  const noFollow = fs.constants.O_NOFOLLOW ?? 0;

  const flags = fs.constants.O_RDONLY | noFollow;

  let descriptor;

  try {
    descriptor = fs.openSync(file, flags);

    const before = fs.fstatSync(descriptor);

    if (!before.isFile()) {
      throw new Error('Not a regular file.');
    }

    if (before.size > maxFileSize) {
      return {
        skipped: true,
        reason: `File exceeds maximum size of ${maxFileSize} bytes.`
      };
    }

    const result = readBoundedFile(
      descriptor,
      maxFileSize
    );

    if (result.exceeded) {
      return {
        skipped: true,
        reason: `File exceeds maximum size of ${maxFileSize} bytes.`
      };
    }

    const after = fs.fstatSync(descriptor);

    if (
      before.dev !== after.dev ||
      before.ino !== after.ino ||
      before.size !== after.size ||
      before.mtimeMs !== after.mtimeMs
    ) {
      throw new Error('File changed while being read.');
    }

    const buffer = result.buffer;

    if (buffer.includes(0)) {
      throw new Error('File contains NUL bytes.');
    }

    let source;

    try {
      source = UTF8_DECODER.decode(buffer);
    } catch {
      throw new Error('File is not valid UTF-8.');
    }

    if (source.trim() === '') {
      throw new Error('YAML file is empty.');
    }

    return {
      skipped: false,
      source
    };

  } finally {
    if (descriptor !== undefined) {
      fs.closeSync(descriptor);
    }
  }
}

// =============================================================================
// YAML ERROR FORMATTING
// =============================================================================

function formatParserError(error) {
  const message = error?.message || String(error);
  const position = error?.linePos?.[0];

  if (position?.line && position?.col) {
    return `${message} (line ${position.line}, column ${position.col})`;
  }

  return message;
}

// =============================================================================
// YAML VALIDATION
// =============================================================================

function validateYamlFile(
  parseAllDocuments,
  file,
  options
) {
  const relativePath = getRelativePath(file);

  try {
    const readResult = readYamlSource(
      file,
      options.maxFileSize
    );

    if (readResult.skipped) {
      return {
        file: relativePath,
        status: 'skipped',
        errors: [],
        warnings: [readResult.reason],
        documents: 0
      };
    }

    const documents = parseAllDocuments(
      readResult.source,
      {
        version: '1.2',
        uniqueKeys: true,
        prettyErrors: true,
        strict: true,
        logLevel: 'warn'
      }
    );

    const errors = [];
    const warnings = [];

    for (let index = 0; index < documents.length; index += 1) {
      const document = documents[index];

      for (const error of document.errors) {
        errors.push(
          `Document ${index + 1}: ${formatParserError(error)}`
        );
      }

      for (const warning of document.warnings) {
        warnings.push(
          `Document ${index + 1}: ${formatParserError(warning)}`
        );
      }
    }

    let status = errors.length > 0 ? 'failed' : 'passed';

    if (options.strict && warnings.length > 0) {
      status = 'failed';
    }

    return {
      file: relativePath,
      status,
      errors,
      warnings,
      documents: documents.length
    };

  } catch (error) {
    return {
      file: relativePath,
      status: 'failed',
      errors: [formatParserError(error)],
      warnings: [],
      documents: 0
    };
  }
}

// =============================================================================
// SUMMARY
// =============================================================================

function printSummary(summary) {
  print('');
  print('============================================================');
  print(' MEDORBITS YAML VALIDATION SUMMARY');
  print('============================================================');

  print(`Files discovered: ${summary.discovered}`);
  print(`Files passed:     ${summary.passed}`);
  print(`Files failed:     ${summary.failed}`);
  print(`Files skipped:    ${summary.skipped}`);
  print(`Documents parsed: ${summary.documents}`);
  print(`Warnings:         ${summary.warnings}`);
  print(`Symlinks skipped: ${summary.symlinksSkipped}`);

  print('============================================================');

  if (summary.failed > 0) {
    fail('YAML validation failed.');
  } else if (summary.skipped > 0) {
    warn('Validation incomplete because files were skipped.');
  } else {
    pass('All discovered YAML files passed syntax validation.');
  }
}

// =============================================================================
// MAIN
// =============================================================================

async function main() {
  const options = parseArguments(
    process.argv.slice(2)
  );

  if (options.help) {
    showHelp();
    return 0;
  }

  if (options.version) {
    print(SCRIPT_VERSION);
    return 0;
  }

  const rootError = validateRepositoryRoot();

  if (rootError) {
    throw new Error(rootError);
  }

  let yamlModule;

  try {
    yamlModule = await import('yaml');
  } catch (error) {
    throw new Error(
      'Unable to load the YAML parser. Install it with ' +
      '`npm install --save-dev yaml`. ' +
      `Details: ${error.message}`
    );
  }

  const parseAllDocuments =
    yamlModule.parseAllDocuments ??
    yamlModule.default?.parseAllDocuments;

  if (typeof parseAllDocuments !== 'function') {
    throw new Error(
      'Installed yaml package does not provide parseAllDocuments(). ' +
      'Install a compatible yaml 2.x release.'
    );
  }

  const inputs = options.targets.length > 0
    ? options.targets
    : [ROOT];

  const state = {
    files: [],
    symlinksSkipped: 0,
    scanWarnings: []
  };

  for (const input of inputs) {
    const absolutePath = path.resolve(ROOT, input);

    if (!isInsideRoot(absolutePath)) {
      throw new Error(
        `Input path escapes repository root: ${input}`
      );
    }

    collectYamlFiles(absolutePath, state);
  }

  const uniqueFiles = [...new Set(state.files)].sort();

  if (uniqueFiles.length === 0) {
    warn('No YAML files found in the requested scan targets.');

    if (options.strict) {
      fail('Strict mode: no YAML files were available.');
      return 1;
    }

    return 0;
  }

  let passed = 0;
  let failed = 0;
  let skipped = 0;
  let warningCount = state.scanWarnings.length;
  let documentCount = 0;

  print('');
  info(`MedOrbits YAML Validator v${SCRIPT_VERSION}`);
  info(`Repository root: ${ROOT}`);
  info(`Files discovered: ${uniqueFiles.length}`);
  info(`Maximum file size: ${options.maxFileSize} bytes`);
  info(`Strict mode: ${options.strict ? 'enabled' : 'disabled'}`);
  print('');

  for (const message of state.scanWarnings) {
    warn(message);
  }

  for (const file of uniqueFiles) {
    const result = validateYamlFile(
      parseAllDocuments,
      file,
      options
    );

    documentCount += result.documents;
    warningCount += result.warnings.length;

    if (result.status === 'passed') {
      passed += 1;
      pass(result.file);

    } else if (result.status === 'skipped') {
      skipped += 1;
      warn(`${result.file}: skipped`);

    } else {
      failed += 1;
      fail(result.file);

      for (const message of result.errors) {
        print(`     ERROR: ${message}`);
      }
    }

    for (const message of result.warnings) {
      warn(`${result.file}: ${message}`);
    }
  }

  const summary = {
    discovered: uniqueFiles.length,
    passed,
    failed,
    skipped,
    documents: documentCount,
    warnings: warningCount,
    symlinksSkipped: state.symlinksSkipped
  };

  printSummary(summary);

  if (failed > 0) {
    return 1;
  }

  if (skipped > 0) {
    return 1;
  }

  return 0;
}

// =============================================================================
// RUNTIME ERROR HANDLING
// =============================================================================

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error) => {
    fatal(error.stack || error.message || String(error));
  });
