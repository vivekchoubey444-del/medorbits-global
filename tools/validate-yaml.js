#!/usr/bin/env node

/**
 * =============================================================================
 * MEDORBITS | YAML VALIDATOR
 * File: tools/validate-yaml.js
 * Version: 4.0.0
 *
 * Runtime: Node.js >= 22
 * Dependency: yaml >= 2.0.0
 *
 * USAGE
 *   node tools/validate-yaml.js
 *   node tools/validate-yaml.js --strict
 *   node tools/validate-yaml.js --json
 *   node tools/validate-yaml.js --max-file-size 10
 *   node tools/validate-yaml.js --max-files 20000
 *   node tools/validate-yaml.js .github/workflows
 *   node tools/validate-yaml.js .github/workflows/ci.yml
 *   node tools/validate-yaml.js tools .github/workflows
 *
 * EXIT CODES
 *   0  Validation successful
 *   1  Validation errors, skipped files, or strict-mode warnings
 *   2  Configuration, dependency, or runtime failure
 *
 * SAFETY
 *   - Read-only; never modifies source files.
 *   - Does not execute shell commands.
 *   - Does not install dependencies.
 *   - Rejects paths outside the repository.
 *   - Rejects explicitly supplied symbolic links.
 *   - Does not traverse discovered symbolic links.
 *   - Uses bounded file reads and bounded discovery.
 *   - JSON mode writes machine-readable JSON to stdout.
 * =============================================================================
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TextDecoder } from 'node:util';

// =============================================================================
// 01 | CONFIGURATION
// =============================================================================

const VERSION = '4.0.0';

const SCRIPT_FILE = fileURLToPath(import.meta.url);
const SCRIPT_DIR = path.dirname(SCRIPT_FILE);
const ROOT = path.resolve(SCRIPT_DIR, '..');

const DEFAULT_MAX_FILE_SIZE = 5 * 1024 * 1024;
const MIN_MAX_FILE_SIZE = 1;
const MAX_MAX_FILE_SIZE = 100;

const DEFAULT_MAX_FILES = 10000;
const MIN_MAX_FILES = 1;
const MAX_MAX_FILES = 100000;

const READ_CHUNK_SIZE = 64 * 1024;

const YAML_EXTENSIONS = new Set(['.yaml', '.yml']);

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

const UTF8_DECODER = new TextDecoder('utf-8', {
  fatal: true
});

let jsonMode = false;

// =============================================================================
// 02 | OUTPUT
// =============================================================================

function writeStdout(message = '') {
  process.stdout.write(`${message}\n`);
}

function writeStderr(message = '') {
  process.stderr.write(`${message}\n`);
}

function log(level, message) {
  const line = `[${level}] ${message}`;

  if (jsonMode) {
    writeStderr(line);
  } else {
    writeStdout(line);
  }
}

const info = (message) => log('INFO', message);
const pass = (message) => log('PASS', message);
const warn = (message) => log('WARN', message);
const fail = (message) => log('FAIL', message);

function fatal(message) {
  if (jsonMode) {
    writeStdout(JSON.stringify({
      validator: 'MedOrbits YAML Validator',
      version: VERSION,
      status: 'error',
      exitCode: 2,
      error: message
    }, null, 2));
  } else {
    writeStderr(`[FATAL] ${message}`);
  }

  process.exitCode = 2;
}

// =============================================================================
// 03 | CLI
// =============================================================================

function showHelp() {
  writeStdout(`
MedOrbits YAML Validator v${VERSION}

USAGE
  node tools/validate-yaml.js [options] [paths...]

OPTIONS
  --strict                  Treat all warnings as failures.
  --json                    Write machine-readable JSON to stdout.
  --max-file-size <MB>      Maximum YAML file size: 1-100 MB.
  --max-files <NUMBER>      Maximum discovered YAML files.
  --help, -h                Display this help.
  --version                 Display version.

EXAMPLES
  node tools/validate-yaml.js
  node tools/validate-yaml.js --strict
  node tools/validate-yaml.js --json
  node tools/validate-yaml.js .github/workflows
  node tools/validate-yaml.js tools .github/workflows
  node tools/validate-yaml.js --max-file-size 10
  node tools/validate-yaml.js --max-files 20000

VALIDATION
  - YAML 1.2 parsing.
  - Multiple YAML documents.
  - Duplicate mapping keys.
  - Parser errors and warnings.
  - UTF-8 encoding and NUL-byte detection.
  - File-size and discovery limits.
  - Symbolic-link and repository-boundary checks.

EXIT CODES
  0  Successful validation.
  1  Validation errors, skipped files, or strict warnings.
  2  Configuration or runtime failure.

SAFETY
  Read-only operation. No automatic formatting, dependency installation,
  shell execution, or source-file modification.
`);
}

function parsePositiveInteger(value, optionName, minimum, maximum) {
  if (!/^\d+$/.test(value ?? '')) {
    throw new Error(`${optionName} requires a positive integer.`);
  }

  const number = Number(value);

  if (
    !Number.isSafeInteger(number) ||
    number < minimum ||
    number > maximum
  ) {
    throw new Error(
      `${optionName} must be between ${minimum} and ${maximum}.`
    );
  }

  return number;
}

function parseArguments(argv) {
  const options = {
    strict: false,
    json: false,
    help: false,
    version: false,
    maxFileSize: DEFAULT_MAX_FILE_SIZE,
    maxFiles: DEFAULT_MAX_FILES,
    targets: []
  };

  const seen = new Set();

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];

    if (argument === '--') {
      options.targets.push(...argv.slice(index + 1));
      break;
    }

    if ([
      '--strict',
      '--json',
      '--help',
      '-h',
      '--version'
    ].includes(argument)) {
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

    if (
      argument === '--max-file-size' ||
      argument === '--max-files'
    ) {
      if (seen.has(argument)) {
        throw new Error(`Duplicate option: ${argument}`);
      }

      seen.add(argument);

      const value = argv[++index];

      if (argument === '--max-file-size') {
        const megabytes = parsePositiveInteger(
          value,
          argument,
          MIN_MAX_FILE_SIZE,
          MAX_MAX_FILE_SIZE
        );

        options.maxFileSize = megabytes * 1024 * 1024;
      } else {
        options.maxFiles = parsePositiveInteger(
          value,
          argument,
          MIN_MAX_FILES,
          MAX_MAX_FILES
        );
      }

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
// 04 | PATH SECURITY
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
        reason: `Symbolic link not permitted: ${relativePath(current)}`
      };
    }
  }

  return { ok: true };
}

function validateRepositoryRoot() {
  try {
    const stat = fs.lstatSync(ROOT);

    if (!stat.isDirectory() || stat.isSymbolicLink()) {
      return 'Repository root must be a real directory.';
    }

    const realRoot = fs.realpathSync(ROOT);

    if (path.resolve(realRoot) !== path.resolve(ROOT)) {
      return 'Repository root resolves to an unexpected location.';
    }

    return null;
  } catch (error) {
    return `Cannot validate repository root: ${error.message}`;
  }
}

// =============================================================================
// 05 | YAML DISCOVERY
// =============================================================================

function collectYamlFiles(target, state, depth = 0) {
  if (depth > 100) {
    throw new Error(
      `Maximum directory depth exceeded at ${relativePath(target)}.`
    );
  }

  const inspection = inspectPathWithoutSymlinks(target);

  if (!inspection.ok) {
    throw new Error(inspection.reason);
  }

  const stat = fs.lstatSync(target);

  if (stat.isSymbolicLink()) {
    throw new Error(
      `Symbolic links are not accepted: ${relativePath(target)}`
    );
  }

  if (stat.isFile()) {
    if (!isYamlFile(target)) {
      throw new Error(`Not a YAML file: ${relativePath(target)}`);
    }

    state.files.push(path.resolve(target));
    enforceFileLimit(state);
    return;
  }

  if (!stat.isDirectory()) {
    throw new Error(
      `Unsupported filesystem entry: ${relativePath(target)}`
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
        `Symbolic link skipped: ${relativePath(fullPath)}`
      );
      continue;
    }

    if (entry.isDirectory()) {
      if (EXCLUDED_DIRS.has(entry.name)) {
        continue;
      }

      collectYamlFiles(fullPath, state, depth + 1);
      continue;
    }

    if (entry.isFile() && isYamlFile(entry.name)) {
      state.files.push(path.resolve(fullPath));
      enforceFileLimit(state);
    }
  }
}

function enforceFileLimit(state) {
  if (state.files.length > state.maxFiles) {
    throw new Error(
      `Discovery limit exceeded: more than ${state.maxFiles} YAML files. ` +
      'Increase the limit with --max-files.'
    );
  }
}

// =============================================================================
// 06 | BOUNDED FILE READING
// =============================================================================

function readBoundedFile(descriptor, maxFileSize) {
  const chunks = [];
  let totalBytes = 0;

  while (true) {
    const remaining = maxFileSize + 1 - totalBytes;

    if (remaining <= 0) {
      return { exceeded: true, buffer: null };
    }

    const buffer = Buffer.allocUnsafe(
      Math.min(READ_CHUNK_SIZE, remaining)
    );

    const bytesRead = fs.readSync(
      descriptor,
      buffer,
      0,
      buffer.length,
      null
    );

    if (bytesRead === 0) break;

    totalBytes += bytesRead;

    if (totalBytes > maxFileSize) {
      return { exceeded: true, buffer: null };
    }

    chunks.push(buffer.subarray(0, bytesRead));
  }

  return {
    exceeded: false,
    buffer: Buffer.concat(chunks, totalBytes)
  };
}

function readYamlSource(file, maxFileSize) {
  const initialStat = fs.lstatSync(file);

  if (initialStat.isSymbolicLink()) {
    throw new Error('Symbolic links are not permitted.');
  }

  if (!initialStat.isFile()) {
    throw new Error('Not a regular file.');
  }

  const noFollow = fs.constants.O_NOFOLLOW ?? 0;
  const flags = fs.constants.O_RDONLY | noFollow;

  let descriptor;

  try {
    descriptor = fs.openSync(file, flags);

    const before = fs.fstatSync(descriptor);

    if (!before.isFile()) {
      throw new Error('Opened entry is not a regular file.');
    }

    if (
      before.dev !== initialStat.dev ||
      before.ino !== initialStat.ino
    ) {
      throw new Error('File identity changed before reading.');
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
// 07 | YAML PARSER
// =============================================================================

function formatParserMessage(error) {
  const message = error?.message || String(error);
  const position = error?.linePos?.[0];

  if (position?.line && position?.col) {
    return `${message} (line ${position.line}, column ${position.col})`;
  }

  return message;
}

function validateYamlFile(parseAllDocuments, file, options) {
  const name = relativePath(file);

  try {
    const readResult = readYamlSource(
      file,
      options.maxFileSize
    );

    if (readResult.skipped) {
      return {
        file: name,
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
          `Document ${index + 1}: ${formatParserMessage(error)}`
        );
      }

      for (const warning of document.warnings) {
        warnings.push(
          `Document ${index + 1}: ${formatParserMessage(warning)}`
        );
      }
    }

    const status = errors.length > 0
      ? 'failed'
      : options.strict && warnings.length > 0
        ? 'failed'
        : 'passed';

    return {
      file: name,
      status,
      errors,
      warnings,
      documents: documents.length
    };
  } catch (error) {
    return {
      file: name,
      status: 'failed',
      errors: [formatParserMessage(error)],
      warnings: [],
      documents: 0
    };
  }
}

// =============================================================================
// 08 | RESULTS AND REPORTING
// =============================================================================

function buildSummary(results, state) {
  const summary = {
    discovered: results.length,
    passed: 0,
    failed: 0,
    skipped: 0,
    documents: 0,
    warnings: state.scanWarnings.length,
    symlinksSkipped: state.symlinksSkipped
  };

  for (const result of results) {
    summary[result.status] += 1;
    summary.documents += result.documents;
    summary.warnings += result.warnings.length;
  }

  return summary;
}

function printSummary(summary) {
  writeStdout('');

  writeStdout('============================================================');
  writeStdout(' MEDORBITS YAML VALIDATION SUMMARY');
  writeStdout('============================================================');

  writeStdout(`Files discovered: ${summary.discovered}`);
  writeStdout(`Files passed:     ${summary.passed}`);
  writeStdout(`Files failed:     ${summary.failed}`);
  writeStdout(`Files skipped:    ${summary.skipped}`);
  writeStdout(`Documents parsed: ${summary.documents}`);
  writeStdout(`Warnings:         ${summary.warnings}`);
  writeStdout(`Symlinks skipped: ${summary.symlinksSkipped}`);

  writeStdout('============================================================');
}

function printJsonReport(options, summary, results, state, exitCode) {
  const report = {
    validator: 'MedOrbits YAML Validator',
    version: VERSION,
    status: exitCode === 0 ? 'passed' : 'failed',
    exitCode,
    repositoryRoot: ROOT,
    configuration: {
      strict: options.strict,
      maxFileSizeBytes: options.maxFileSize,
      maxFiles: options.maxFiles
    },
    summary,
    scanWarnings: state.scanWarnings,
    results
  };

  writeStdout(JSON.stringify(report, null, 2));
}

// =============================================================================
// 09 | MAIN
// =============================================================================

async function main() {
  const options = parseArguments(
    process.argv.slice(2)
  );

  jsonMode = options.json;

  if (options.help) {
    showHelp();
    return 0;
  }

  if (options.version) {
    writeStdout(VERSION);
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
      'The installed yaml package does not provide ' +
      'parseAllDocuments(). Install a compatible yaml 2.x release.'
    );
  }

  const inputs = options.targets.length > 0
    ? options.targets
    : [ROOT];

  const state = {
    files: [],
    maxFiles: options.maxFiles,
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
    const summary = {
      discovered: 0,
      passed: 0,
      failed: 0,
      skipped: 0,
      documents: 0,
      warnings: state.scanWarnings.length,
      symlinksSkipped: state.symlinksSkipped
    };

    const exitCode = options.strict ? 1 : 0;

    if (options.json) {
      printJsonReport(options, summary, [], state, exitCode);
    } else {
      warn('No YAML files found in the requested scan targets.');

      if (options.strict) {
        fail('Strict mode: no YAML files were available.');
      }
    }

    return exitCode;
  }

  info(`MedOrbits YAML Validator v${VERSION}`);
  info(`Repository: ${ROOT}`);
  info(`Files discovered: ${uniqueFiles.length}`);
  info(`Maximum file size: ${options.maxFileSize} bytes`);
  info(`Maximum files: ${options.maxFiles}`);
  info(`Strict mode: ${options.strict ? 'enabled' : 'disabled'}`);

  for (const message of state.scanWarnings) {
    warn(message);
  }

  const results = [];

  for (const file of uniqueFiles) {
    const result = validateYamlFile(
      parseAllDocuments,
      file,
      options
    );

    results.push(result);

    if (result.status === 'passed') {
      pass(result.file);
    } else if (result.status === 'skipped') {
      warn(`${result.file}: skipped`);
    } else {
      fail(result.file);

      for (const message of result.errors) {
        log('ERROR', `${result.file}: ${message}`);
      }
    }

    for (const message of result.warnings) {
      warn(`${result.file}: ${message}`);
    }
  }

  const summary = buildSummary(results, state);

  const hasWarnings =
    summary.warnings > 0 ||
    summary.symlinksSkipped > 0;

  let exitCode = 0;

  if (
    summary.failed > 0 ||
    summary.skipped > 0 ||
    (options.strict && hasWarnings)
  ) {
    exitCode = 1;
  }

  if (options.json) {
    printJsonReport(
      options,
      summary,
      results,
      state,
      exitCode
    );
  } else {
    printSummary(summary);

    if (exitCode === 0) {
      pass('All discovered YAML files passed validation.');
    } else {
      fail('YAML validation did not pass all configured checks.');
    }
  }

  return exitCode;
}

// =============================================================================
// 10 | RUNTIME
// =============================================================================

main()
  .then((exitCode) => {
    process.exitCode = exitCode;
  })
  .catch((error) => {
    fatal(error.stack || error.message || String(error));
  });
