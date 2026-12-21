#!/usr/bin/env node

// =============================================================================
// MEDORBITS GLOBAL
// JSON & JSON SCHEMA GOVERNANCE VALIDATOR
//
// File: tools/validate-json-schema.js
// Version: 3.1.0
// Policy: MO-JSON-SCHEMA-003
//
// Requirements:
//   Node.js >= 22
//
// Optional dependencies:
//   npm install --save-dev ajv ajv-formats
//   npm install --save-dev ajv-draft-04
//
// Supported drafts:
//   Draft 04
//   Draft 06
//   Draft 07
//   Draft 2019-09
//   Draft 2020-12
//
// EXIT CODES:
//   0 = All applicable checks passed.
//   1 = Validation errors found.
//   2 = Execution error or incomplete validation.
//
// SECURITY:
//   - Read-only.
//   - No application-code execution.
//   - No shell execution.
//   - No dependency installation.
//   - No network fetching.
//   - No automatic source modification.
//   - Repository path boundaries enforced.
//   - Symbolic links rejected.
//   - File size and scan limits enforced.
//
// =============================================================================

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TextDecoder } from 'node:util';

// =============================================================================
// 01 | CONFIGURATION
// =============================================================================

const VERSION = '3.1.0';
const POLICY = 'MO-JSON-SCHEMA-003';

const SCRIPT_FILE = fileURLToPath(import.meta.url);
const SCRIPT_DIR = path.dirname(SCRIPT_FILE);

const ROOT_LEXICAL = path.resolve(SCRIPT_DIR, '..');

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const DEFAULT_MAX_FILES = 20000;
const MAX_MAX_FILES = 1000000;

const EXCLUDED_DIRS = new Set([
  '.git',
  '.hg',
  '.svn',
  'node_modules',
  '.venv',
  'venv',
  '__pycache__',
  'vendor',
  'dist',
  'build',
  'coverage',
  '.next',
  '.nuxt',
  '.output',
  '.pytest_cache',
  '.mypy_cache',
  '.ruff_cache',
  '.turbo',
  '.cache',
  'repository-reports',
]);

const UTF8_DECODER = new TextDecoder('utf-8', {
  fatal: true,
});

const EXIT = Object.freeze({
  SUCCESS: 0,
  VALIDATION_FAILED: 1,
  EXECUTION_ERROR: 2,
});

const counters = {
  discovered: 0,
  checked: 0,
  passed: 0,
  failed: 0,
  skipped: 0,
  syntaxPassed: 0,
  schemaPassed: 0,
  schemaFailed: 0,
  duplicateKeys: 0,
  drafts: {},
};

const failures = [];
const warnings = [];
const results = [];

let strictMode = false;
let jsonMode = false;

// =============================================================================
// 02 | ROOT VALIDATION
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

function containsSymlink(target) {
  const absolute = path.resolve(target);
  const components = path.parse(absolute).root
    ? absolute.slice(path.parse(absolute).root.length)
        .split(path.sep)
        .filter(Boolean)
    : absolute.split(path.sep).filter(Boolean);

  let current = path.parse(absolute).root;

  for (const component of components) {
    current = path.join(current, component);

    try {
      const stat = fs.lstatSync(current);

      if (stat.isSymbolicLink()) {
        return true;
      }
    } catch (error) {
      if (error.code === 'ENOENT') {
        return false;
      }

      return true;
    }
  }

  return false;
}

function initializeRoot() {
  if (containsSymlink(ROOT_LEXICAL)) {
    throw new Error(
      'Repository root or one of its components is a symbolic link.'
    );
  }

  const rootStat = fs.lstatSync(ROOT_LEXICAL);

  if (
    rootStat.isSymbolicLink() ||
    !rootStat.isDirectory()
  ) {
    throw new Error(
      'Repository root must be a real directory.'
    );
  }

  const realRoot = fs.realpathSync(ROOT_LEXICAL);

  if (path.resolve(realRoot) !== path.resolve(ROOT_LEXICAL)) {
    throw new Error(
      'Repository root resolves to an unexpected location.'
    );
  }

  return realRoot;
}

let ROOT;

try {
  ROOT = initializeRoot();
} catch (error) {
  console.error(`[FATAL] ${error.message}`);
  process.exit(2);
}

// =============================================================================
// 03 | LOGGING
// =============================================================================

function log(message = '') {
  if (!jsonMode) {
    process.stdout.write(`${message}\n`);
  }
}

function logError(message = '') {
  if (!jsonMode) {
    process.stderr.write(`${message}\n`);
  }
}

function relativePath(file) {
  return path.relative(ROOT, file)
    .split(path.sep)
    .join('/') || '.';
}

function addWarning(file, message) {
  const item = {
    file: file ? relativePath(file) : null,
    message: String(message),
  };

  warnings.push(item);

  log(`[WARNING] ${item.file || ''} ${item.message}`);
}

function addFailure(file, category, message, details = null) {
  const item = {
    file: file ? relativePath(file) : null,
    category,
    message: String(message),
    details,
  };

  failures.push(item);

  logError(
    `[FAIL] ${item.file || ''} ${item.message}`
  );
}

function recordResult(file, status, category, details = {}) {
  const item = {
    file: relativePath(file),
    status,
    category,
    ...details,
  };

  results.push(item);
  counters.checked++;

  if (status === 'PASS') {
    counters.passed++;
  } else if (status === 'FAIL') {
    counters.failed++;
  } else if (status === 'SKIP') {
    counters.skipped++;
  }

  return item;
}

// =============================================================================
// 04 | CLI
// =============================================================================

function printHelp() {
  log(`
MedOrbits JSON and JSON Schema Governance Validator
Version: ${VERSION}
Policy: ${POLICY}

USAGE
  node tools/validate-json-schema.js [options] [paths...]

EXAMPLES
  node tools/validate-json-schema.js
  node tools/validate-json-schema.js data
  node tools/validate-json-schema.js api/schemas
  node tools/validate-json-schema.js api/schemas/college.schema.json
  node tools/validate-json-schema.js --strict
  node tools/validate-json-schema.js --max-files 5000
  node tools/validate-json-schema.js --json

OPTIONS
  --help, -h          Display help.
  --version           Display version.
  --strict            Treat skipped schema checks as failures.
  --max-files N       Maximum JSON files to inspect.
  --json              Emit machine-readable JSON.
  --no-progress       Suppress per-file progress.
  --                 End option parsing.

SCHEMA FILENAME PATTERNS
  *.schema.json
  *.schema-*.json

SUPPORTED DRAFTS
  Draft 04
  Draft 06
  Draft 07
  Draft 2019-09
  Draft 2020-12

SECURITY
  Read-only. No dependency installation, network fetching,
  application-code execution or source modification.
`);
}

function parseArguments(argv) {
  const options = {
    targets: [],
    maxFiles: DEFAULT_MAX_FILES,
    strict: false,
    json: false,
    progress: true,
    help: false,
    version: false,
  };

  let parseOptions = true;
  const seen = new Set();

  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];

    if (parseOptions && arg === '--') {
      parseOptions = false;
      continue;
    }

    if (parseOptions && arg.startsWith('--')) {
      const [name, inlineValue] = arg.split(/=(.*)/s, 2);

      if (seen.has(name)) {
        throw new Error(`Duplicate option: ${name}`);
      }

      seen.add(name);

      switch (name) {
        case '--help':
          if (inlineValue !== undefined) {
            throw new Error('--help does not accept a value.');
          }
          options.help = true;
          break;

        case '--version':
          if (inlineValue !== undefined) {
            throw new Error('--version does not accept a value.');
          }
          options.version = true;
          break;

        case '--strict':
          if (inlineValue !== undefined) {
            throw new Error('--strict does not accept a value.');
          }
          options.strict = true;
          break;

        case '--json':
          if (inlineValue !== undefined) {
            throw new Error('--json does not accept a value.');
          }
          options.json = true;
          break;

        case '--no-progress':
          if (inlineValue !== undefined) {
            throw new Error('--no-progress does not accept a value.');
          }
          options.progress = false;
          break;

        case '--max-files': {
          const value = inlineValue ?? argv[++index];

          if (
            typeof value !== 'string' ||
            !/^[1-9]\d*$/.test(value)
          ) {
            throw new Error(
              '--max-files requires a positive integer.'
            );
          }

          options.maxFiles = Number(value);

          if (
            !Number.isSafeInteger(options.maxFiles) ||
            options.maxFiles > MAX_MAX_FILES
          ) {
            throw new Error(
              `--max-files must not exceed ${MAX_MAX_FILES}.`
            );
          }

          break;
        }

        default:
          throw new Error(`Unknown option: ${name}`);
      }

      continue;
    }

    if (parseOptions && arg.startsWith('-')) {
      if (arg === '-h') {
        options.help = true;
        continue;
      }

      throw new Error(`Unknown option: ${arg}`);
    }

    options.targets.push(arg);
  }

  return options;
}

// =============================================================================
// 05 | PATH SECURITY
// =============================================================================

function assertSafePath(target) {
  const absolute = path.resolve(ROOT, target);

  if (!isInsideRoot(absolute)) {
    throw new Error(
      `Path outside repository rejected: ${target}`
    );
  }

  if (containsSymlink(absolute)) {
    throw new Error(
      `Symbolic-link path rejected: ${target}`
    );
  }

  return absolute;
}

function isSchemaFile(file) {
  const filename = path.basename(file).toLowerCase();

  return (
    filename.endsWith('.schema.json') ||
    /\.schema-[^/]+\.json$/i.test(filename)
  );
}

// =============================================================================
// 06 | SAFE FILE READING
// =============================================================================

function readRegularFile(file) {
  const safeFile = assertSafePath(file);

  const descriptor = fs.openSync(
    safeFile,
    fs.constants.O_RDONLY |
      (fs.constants.O_NOFOLLOW || 0)
  );

  try {
    const before = fs.fstatSync(descriptor);

    if (!before.isFile()) {
      throw new Error('Expected a regular file.');
    }

    if (before.size > MAX_FILE_SIZE) {
      throw new Error(
        `File exceeds ${MAX_FILE_SIZE / 1024 / 1024} MB limit.`
      );
    }

    const chunks = [];
    const buffer = Buffer.alloc(64 * 1024);
    let total = 0;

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

      total += bytesRead;

      if (total > MAX_FILE_SIZE) {
        throw new Error(
          `File exceeds ${MAX_FILE_SIZE / 1024 / 1024} MB limit.`
        );
      }

      chunks.push(
        Buffer.from(buffer.subarray(0, bytesRead))
      );
    }

    const after = fs.fstatSync(descriptor);

    if (
      before.dev !== after.dev ||
      before.ino !== after.ino ||
      before.size !== after.size ||
      before.mtimeMs !== after.mtimeMs
    ) {
      throw new Error(
        'File changed during validation.'
      );
    }

    return Buffer.concat(chunks);
  } finally {
    fs.closeSync(descriptor);
  }
}

// =============================================================================
// 07 | DUPLICATE JSON KEY DETECTION
// =============================================================================

function detectDuplicateKeys(source) {
  let position = 0;
  const duplicates = [];

  function skipWhitespace() {
    while (
      position < source.length &&
      /[\u0009\u000a\u000d\u0020]/.test(source[position])
    ) {
      position++;
    }
  }

  function parseStringToken() {
    const start = position;

    if (source[position] !== '"') {
      throw new Error(
        'Internal JSON scanner error: expected string.'
      );
    }

    position++;

    while (position < source.length) {
      const character = source[position];

      if (character === '\\') {
        position += 2;
        continue;
      }

      if (character === '"') {
        position++;

        return JSON.parse(
          source.slice(start, position)
        );
      }

      position++;
    }

    throw new Error(
      'Internal JSON scanner error: unterminated string.'
    );
  }

  function parseObject() {
    position++;
    skipWhitespace();

    const keys = new Set();

    if (source[position] === '}') {
      position++;
      return;
    }

    while (position < source.length) {
      skipWhitespace();

      const key = parseStringToken();

      if (keys.has(key)) {
        duplicates.push(key);
      }

      keys.add(key);

      skipWhitespace();

      if (source[position] !== ':') {
        throw new Error(
          'Internal JSON scanner error: expected colon.'
        );
      }

      position++;
      skipWhitespace();

      parseValue();
      skipWhitespace();

      if (source[position] === '}') {
        position++;
        return;
      }

      if (source[position] !== ',') {
        throw new Error(
          'Internal JSON scanner error: expected comma.'
        );
      }

      position++;
    }

    throw new Error(
      'Internal JSON scanner error in object.'
    );
  }

  function parseArray() {
    position++;
    skipWhitespace();

    if (source[position] === ']') {
      position++;
      return;
    }

    while (position < source.length) {
      parseValue();
      skipWhitespace();

      if (source[position] === ']') {
        position++;
        return;
      }

      if (source[position] !== ',') {
        throw new Error(
          'Internal JSON scanner error: expected array comma.'
        );
      }

      position++;
      skipWhitespace();
    }

    throw new Error(
      'Internal JSON scanner error in array.'
    );
  }

  function parseValue() {
    skipWhitespace();

    const character = source[position];

    if (character === '{') {
      parseObject();
      return;
    }

    if (character === '[') {
      parseArray();
      return;
    }

    if (character === '"') {
      parseStringToken();
      return;
    }

    // JSON.parse has already validated primitive syntax.
    while (
      position < source.length &&
      !/[\u0009\u000a\u000d\u0020,\]}]/.test(source[position])
    ) {
      position++;
    }
  }

  parseValue();
  skipWhitespace();

  if (position !== source.length) {
    throw new Error(
      'Internal JSON scanner did not consume the complete document.'
    );
  }

  return [...new Set(duplicates)];
}

// =============================================================================
// 08 | JSON PARSING
// =============================================================================

function parseJson(file) {
  const raw = readRegularFile(file);

  if (
    raw.length >= 3 &&
    raw[0] === 0xef &&
    raw[1] === 0xbb &&
    raw[2] === 0xbf
  ) {
    throw new Error(
      'UTF-8 BOM detected. Save JSON without a BOM.'
    );
  }

  let source;

  try {
    source = UTF8_DECODER.decode(raw);
  } catch {
    throw new Error('File is not valid UTF-8.');
  }

  if (!source.trim()) {
    throw new Error('JSON file is empty.');
  }

  let data;

  try {
    data = JSON.parse(source);
  } catch (error) {
    throw new Error(`JSON syntax: ${error.message}`);
  }

  const duplicates = detectDuplicateKeys(source);

  if (duplicates.length > 0) {
    counters.duplicateKeys += duplicates.length;

    throw new Error(
      `Duplicate JSON object key(s): ${duplicates
        .map(key => JSON.stringify(key))
        .join(', ')}`
    );
  }

  return {
    data,
    source,
  };
}

// =============================================================================
// 09 | FILE DISCOVERY
// =============================================================================

function collectFiles(directory, maxFiles, results = []) {
  const safeDirectory = assertSafePath(directory);
  const directoryStat = fs.lstatSync(safeDirectory);

  if (!directoryStat.isDirectory()) {
    throw new Error(
      `Expected a directory: ${relativePath(directory)}`
    );
  }

  const entries = fs.readdirSync(safeDirectory, {
    withFileTypes: true,
  });

  entries.sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    const fullPath = path.join(safeDirectory, entry.name);

    if (entry.isSymbolicLink()) {
      addWarning(
        fullPath,
        'Symbolic link skipped.'
      );
      continue;
    }

    if (entry.isDirectory()) {
      if (EXCLUDED_DIRS.has(entry.name)) {
        continue;
      }

      if (results.length >= maxFiles) {
        return true;
      }

      if (collectFiles(fullPath, maxFiles, results)) {
        return true;
      }

      continue;
    }

    if (
      entry.isFile() &&
      path.extname(entry.name).toLowerCase() === '.json'
    ) {
      if (results.length >= maxFiles) {
        return true;
      }

      results.push(fullPath);
    }
  }

  return false;
}

function resolveTargets(targets, maxFiles) {
  const files = new Set();
  let truncated = false;

  if (targets.length === 0) {
    const collected = [];

    truncated = collectFiles(
      ROOT,
      maxFiles,
      collected
    );

    return {
      files: collected,
      truncated,
    };
  }

  for (const target of targets) {
    const absolute = assertSafePath(target);
    const information = fs.lstatSync(absolute);

    if (information.isSymbolicLink()) {
      throw new Error(
        `Symbolic links are not permitted: ${target}`
      );
    }

    if (information.isFile()) {
      if (path.extname(absolute).toLowerCase() !== '.json') {
        throw new Error(`Not a JSON file: ${target}`);
      }

      files.add(absolute);
      continue;
    }

    if (information.isDirectory()) {
      const collected = [];

      const wasTruncated = collectFiles(
        absolute,
        maxFiles - files.size,
        collected
      );

      for (const file of collected) {
        files.add(file);
      }

      if (wasTruncated || files.size >= maxFiles) {
        truncated = true;
        break;
      }

      continue;
    }

    throw new Error(
      `Unsupported path type: ${target}`
    );
  }

  return {
    files: [...files].sort(),
    truncated,
  };
}

// =============================================================================
// 10 | OPTIONAL AJV MODULE LOADING
// =============================================================================

async function importOptionalConstructor(modulePath, exportNames = []) {
  try {
    const imported = await import(modulePath);

    for (const name of exportNames) {
      if (typeof imported[name] === 'function') {
        return imported[name];
      }
    }

    if (typeof imported.default === 'function') {
      return imported.default;
    }

    throw new Error(
      `No supported constructor exported by ${modulePath}.`
    );
  } catch (error) {
    if (
      error.code === 'ERR_MODULE_NOT_FOUND' ||
      error.code === 'MODULE_NOT_FOUND'
    ) {
      return null;
    }

    throw error;
  }
}

async function loadAjvModules() {
  const [
    standard,
    draft2019,
    draft2020,
    draft04,
  ] = await Promise.all([
    importOptionalConstructor('ajv', ['Ajv']),
    importOptionalConstructor('ajv/dist/2019.js', ['Ajv2019']),
    importOptionalConstructor('ajv/dist/2020.js', ['Ajv2020']),
    importOptionalConstructor('ajv-draft-04', ['Ajv']),
  ]);

  return {
    standard,
    draft2019,
    draft2020,
    draft04,
  };
}

// =============================================================================
// 11 | SCHEMA DRAFT DETECTION
// =============================================================================

function getSchemaDraft(schema) {
  if (typeof schema === 'boolean') {
    return 'default';
  }

  const declared = schema?.$schema;

  if (typeof declared !== 'string') {
    return 'default';
  }

  if (declared.includes('2020-12')) {
    return '2020';
  }

  if (declared.includes('2019-09')) {
    return '2019';
  }

  if (declared.includes('draft-04')) {
    return '04';
  }

  if (declared.includes('draft-06')) {
    return 'default';
  }

  if (declared.includes('draft-07')) {
    return 'default';
  }

  return 'unsupported';
}

function createValidator(Constructor) {
  return new Constructor({
    allErrors: true,
    strict: false,
    validateSchema: true,
  });
}

function formatAjvErrors(errors = []) {
  return errors.map(error => {
    const location = error.instancePath || '/';
    const keyword = error.keyword || 'schema';
    const message = error.message || 'Validation error';

    return `${location}: ${message} [${keyword}]`;
  });
}

// =============================================================================
// 12 | SCHEMA VALIDATION
// =============================================================================

function validateSchema(schema, ajvModules) {
  if (
    schema !== true &&
    schema !== false &&
    (
      schema === null ||
      typeof schema !== 'object' ||
      Array.isArray(schema)
    )
  ) {
    return {
      status: 'FAIL',
      message: [
        'A JSON Schema document must be an object or boolean.',
      ],
    };
  }

  const draft = getSchemaDraft(schema);

  if (draft === 'unsupported') {
    return {
      status: 'FAIL',
      message: [
        `Unsupported or unrecognized $schema URI: ${schema.$schema}`,
      ],
    };
  }

  const constructors = {
    '04': ajvModules.draft04,
    '2019': ajvModules.draft2019,
    '2020': ajvModules.draft2020,
    default: ajvModules.standard,
  };

  const Constructor = constructors[draft];

  if (!Constructor) {
    return {
      status: 'SKIP',
      message: [
        `Required Ajv implementation for Draft ${draft} is unavailable.`,
      ],
    };
  }

  try {
    const validator = createValidator(Constructor);

    const validMetaSchema = validator.validateSchema(schema);

    if (!validMetaSchema) {
      return {
        status: 'FAIL',
        message: formatAjvErrors(validator.errors),
      };
    }

    // No loadSchema callback is configured.
    // This prevents remote reference retrieval.
    validator.compile(schema);

    const draftLabel = {
      '04': 'Draft 04',
      '2019': 'Draft 2019-09',
      '2020': 'Draft 2020-12',
      default: 'Draft 06/07 or default',
    }[draft];

    return {
      status: 'PASS',
      draft,
      message: `Valid JSON Schema (${draftLabel}).`,
    };
  } catch (error) {
    return {
      status: 'FAIL',
      draft,
      message: [
        error.message || 'Unknown JSON Schema compilation error.',
      ],
    };
  }
}

// =============================================================================
// 13 | FILE VALIDATION
// =============================================================================

function validateFile(file, ajvModules) {
  const relative = relativePath(file);

  let parsed;

  try {
    parsed = parseJson(file);
    counters.syntaxPassed++;
  } catch (error) {
    addFailure(
      file,
      'json-syntax',
      error.message
    );

    recordResult(
      file,
      'FAIL',
      'json-syntax',
      {
        message: error.message,
      }
    );

    return;
  }

  if (!isSchemaFile(file)) {
    recordResult(
      file,
      'PASS',
      'json-syntax',
      {
        message: 'Valid JSON syntax and no duplicate object keys.',
      }
    );

    log(
      `[PASS] ${relative} -- valid JSON syntax`
    );

    return;
  }

  const schemaResult = validateSchema(
    parsed.data,
    ajvModules
  );

  if (schemaResult.status === 'PASS') {
    counters.schemaPassed++;

    if (schemaResult.draft) {
      counters.drafts[schemaResult.draft] =
        (counters.drafts[schemaResult.draft] || 0) + 1;
    }

    recordResult(
      file,
      'PASS',
      'json-schema',
      {
        draft: schemaResult.draft,
        message: schemaResult.message,
      }
    );

    log(
      `[PASS] ${relative} -- ${schemaResult.message}`
    );

    return;
  }

  if (schemaResult.status === 'SKIP') {
    if (strictMode) {
      addFailure(
        file,
        'schema-unavailable',
        schemaResult.message.join(' ')
      );

      recordResult(
        file,
        'FAIL',
        'schema-unavailable',
        {
          message: schemaResult.message,
        }
      );
    } else {
      addWarning(
        file,
        schemaResult.message.join(' ')
      );

      recordResult(
        file,
        'SKIP',
        'schema-unavailable',
        {
          message: schemaResult.message,
        }
      );
    }

    return;
  }

  counters.schemaFailed++;

  addFailure(
    file,
    'json-schema',
    'Schema validation failed.',
    schemaResult.message
  );

  recordResult(
    file,
    'FAIL',
    'json-schema',
    {
      draft: schemaResult.draft || null,
      errors: schemaResult.message,
    }
  );
}

// =============================================================================
// 14 | REPORTING
// =============================================================================

function buildReport(truncated) {
  const failed =
    counters.failed > 0 ||
    (strictMode && counters.skipped > 0) ||
    (strictMode && warnings.length > 0) ||
    truncated;

  return {
    tool: 'MedOrbits JSON Schema Governance Validator',
    version: VERSION,
    policy: POLICY,
    timestamp: new Date().toISOString(),
    repository: ROOT,
    mode: strictMode ? 'strict' : 'standard',
    status: failed ? 'failed' : 'passed',
    summary: {
      discovered: counters.discovered,
      checked: counters.checked,
      passed: counters.passed,
      failed: counters.failed,
      skipped: counters.skipped,
      syntaxPassed: counters.syntaxPassed,
      schemaPassed: counters.schemaPassed,
      schemaFailed: counters.schemaFailed,
      duplicateKeys: counters.duplicateKeys,
      truncated,
    },
    drafts: counters.drafts,
    results,
    failures,
    warnings,
    exitCode: failed
      ? (truncated ? EXIT.EXECUTION_ERROR : EXIT.VALIDATION_FAILED)
      : EXIT.SUCCESS,
  };
}

function printSummary(report) {
  if (jsonMode) {
    process.stdout.write(
      `${JSON.stringify(report, null, 2)}\n`
    );
    return;
  }

  const summary = report.summary;

  log('');
  log('='.repeat(64));
  log('MEDORBITS JSON SCHEMA VALIDATION SUMMARY');
  log('='.repeat(64));

  log(`Version:             ${report.version}`);
  log(`Policy:              ${report.policy}`);
  log(`Repository:          ${report.repository}`);
  log(`Mode:                ${report.mode}`);
  log(`Files discovered:    ${summary.discovered}`);
  log(`Files checked:       ${summary.checked}`);
  log(`Passed:              ${summary.passed}`);
  log(`Failed:              ${summary.failed}`);
  log(`Skipped:             ${summary.skipped}`);
  log(`JSON syntax passed:  ${summary.syntaxPassed}`);
  log(`Schema passed:       ${summary.schemaPassed}`);
  log(`Schema failed:       ${summary.schemaFailed}`);
  log(`Duplicate keys:      ${summary.duplicateKeys}`);
  log(`Scan truncated:      ${summary.truncated ? 'YES' : 'NO'}`);

  log('-'.repeat(64));

  for (const warning of report.warnings) {
    log(`[WARNING] ${warning.file || ''} ${warning.message}`);
  }

  for (const failure of report.failures) {
    logError(`[ERROR] ${failure.file || ''} ${failure.message}`);

    if (failure.details) {
      for (const detail of failure.details) {
        logError(`  ${detail}`);
      }
    }
  }

  log('='.repeat(64));
  log(`[RESULT] ${report.status.toUpperCase()}`);
}

// =============================================================================
// 15 | MAIN
// =============================================================================

async function main() {
  let options;

  try {
    options = parseArguments(
      process.argv.slice(2)
    );

    strictMode = options.strict;
    jsonMode = options.json;

    if (options.help) {
      printHelp();
      return EXIT.SUCCESS;
    }

    if (
      process.argv.includes('--version')
    ) {
      log(`MedOrbits JSON Schema Governance Validator v${VERSION}`);
      return EXIT.SUCCESS;
    }
  } catch (error) {
    logError(`[ERROR] ${error.message}`);
    return EXIT.EXECUTION_ERROR;
  }

  let discovery;

  try {
    discovery = resolveTargets(
      options.targets,
      options.maxFiles
    );
  } catch (error) {
    logError(`[ERROR] ${error.message}`);
    return EXIT.EXECUTION_ERROR;
  }

  const files = discovery.files;

  counters.discovered = files.length;

  if (files.length === 0) {
    if (jsonMode) {
      const report = buildReport(discovery.truncated);
      printSummary(report);
      return report.exitCode;
    }

    log('[INFO] No JSON files found.');
    return discovery.truncated
      ? EXIT.EXECUTION_ERROR
      : EXIT.SUCCESS;
  }

  let ajvModules;

  try {
    ajvModules = await loadAjvModules();
  } catch (error) {
    logError(
      `[ERROR] Cannot initialize Ajv modules: ${error.message}`
    );
    return EXIT.EXECUTION_ERROR;
  }

  log('='.repeat(64));
  log('MEDORBITS JSON SCHEMA GOVERNANCE VALIDATOR');
  log('='.repeat(64));
  log(`Version: ${VERSION}`);
  log(`Policy: ${POLICY}`);
  log(`Repository: ${ROOT}`);
  log(`Files: ${files.length}`);
  log(`Strict mode: ${strictMode ? 'ON' : 'OFF'}`);
  log('='.repeat(64));

  for (const file of files) {
    if (options.progress && !jsonMode) {
      log(`[CHECK] ${relativePath(file)}`);
    }

    validateFile(
      file,
      ajvModules
    );
  }

  const report = buildReport(discovery.truncated);

  printSummary(report);

  return report.exitCode;
}

// =============================================================================
// 16 | ENTRY POINT
// =============================================================================

main()
  .then(exitCode => {
    process.exitCode = exitCode;
  })
  .catch(error => {
    logError(
      `[FATAL] ${error.stack || error.message || String(error)}`
    );

    process.exitCode = EXIT.EXECUTION_ERROR;
  });

// =============================================================================
// END OF MEDORBITS JSON SCHEMA GOVERNANCE VALIDATOR
// =============================================================================
