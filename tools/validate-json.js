#!/usr/bin/env node

// =============================================================================
// MEDORBITS GLOBAL
// ENTERPRISE JSON & JSON SCHEMA VALIDATION ENGINE
//
// File           : /tools/validate-json.js
// Version        : 2.1.0
// Policy         : MO-JSON-VALIDATION-001
// Status         : ACTIVE
//
// Runtime        : Node.js >= 22.13.0
// npm            : >= 10.8.0
// Git            : Required
// Ajv            : >= 8
// ajv-formats    : >= 3
//
// Schema dialect : JSON Schema Draft 2020-12
//
// =============================================================================
// SECURITY POLICY
//
//   - Read-only validation.
//   - No shell execution.
//   - No application code execution.
//   - No automatic file modification.
//   - No automatic schema generation.
//   - No automatic dependency installation.
//   - No unrestricted filesystem traversal.
//   - Bounded subprocess output.
//   - Strict repository path boundaries.
//
// EXIT CODES
//
//   0 = Validation successful.
//   1 = JSON or schema validation failure.
//   2 = Configuration, Git, filesystem or execution failure.
//
// =============================================================================

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { TextDecoder } from 'node:util';

import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

// =============================================================================
// 01 | CONSTANTS
// =============================================================================

const VERSION = '2.1.0';
const POLICY = 'MO-JSON-VALIDATION-001';

const SCRIPT_DIR = path.dirname(
  fileURLToPath(import.meta.url)
);

const ROOT = path.resolve(SCRIPT_DIR, '..');

const MAX_BUFFER = 50 * 1024 * 1024;
const MAX_FILE_SIZE = 25 * 1024 * 1024;

const EXIT = Object.freeze({
  SUCCESS: 0,
  VALIDATION_FAILED: 1,
  EXECUTION_ERROR: 2,
});

const JSON_PATTERN = /\.json$/i;

const SCHEMA_PATTERN =
  /(?:^|\/)schemas\/.+\.schema\.json$/i;

const SCHEMA_DIALECT =
  'https://json-schema.org/draft/2020-12/schema';

const UTF8_DECODER = new TextDecoder('utf-8', {
  fatal: true,
});

const DATA_SCHEMA_OVERRIDES = Object.freeze({
  'assets/data/colleges.json':
    'api/schemas/colleges-catalog.schema.json',

  'assets/data/documents.json':
    'api/schemas/documents-catalog.schema.json',

  'assets/data/jobs.json':
    'api/schemas/jobs-catalog.schema.json',

  'assets/data/live-notifications.json':
    'api/schemas/live-notifications-feed.schema.json',
});

// =============================================================================
// 02 | STATE
// =============================================================================

const schemaRegistry = new Map();
const schemaPathRegistry = new Map();
const schemaFailureRegistry = new Map();
const validationCache = new Map();

const diagnostics = [];
const fileResults = [];

const statistics = {
  discovered: 0,
  selected: 0,
  schemasDiscovered: 0,
  schemasRegistered: 0,
  schemasFailed: 0,
  dataPassed: 0,
  dataFailed: 0,
  syntaxOnly: 0,
  schemaValidated: 0,
  schemaSkipped: 0,
  schemaFailed: 0,
};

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

function log(message = '') {
  if (!JSON_MODE) {
    stdout(message);
  }
}

function logError(message = '') {
  if (!JSON_MODE) {
    stderr(message);
  }
}

function normalizePath(value) {
  return value.replace(/\\/g, '/');
}

function escapeWorkflowProperty(value) {
  return String(value)
    .replaceAll('%', '%25')
    .replaceAll('\r', '%0D')
    .replaceAll('\n', '%0A')
    .replaceAll(':', '%3A')
    .replaceAll(',', '%2C');
}

function escapeWorkflowMessage(value) {
  return String(value)
    .replaceAll('%', '%25')
    .replaceAll('\r', '%0D')
    .replaceAll('\n', '%0A');
}

function reportAnnotation({
  level = 'error',
  file,
  message,
}) {
  if (JSON_MODE) {
    return;
  }

  const location = file
    ? ` file=${escapeWorkflowProperty(file)}`
    : '';

  stderr(
    `::${level}${location}::${escapeWorkflowMessage(message)}`
  );
}

function recordDiagnostic({
  level = 'error',
  category,
  file,
  message,
  details,
}) {
  const diagnostic = {
    level,
    category,
    file: file || null,
    message: String(message),
    details: details || null,
  };

  diagnostics.push(diagnostic);

  if (level === 'error') {
    reportAnnotation({
      level,
      file,
      message,
    });

    logError(
      `[${category}] ${file || ''} ${message}`
    );
  } else {
    log(
      `[WARNING] ${message}`
    );
  }
}

// =============================================================================
// 04 | ARGUMENT PARSING
// =============================================================================

function printHelp() {
  stdout(`
MedOrbits Enterprise JSON & JSON Schema Validator
Version: ${VERSION}

USAGE
  node tools/validate-json.js [options]

DISCOVERY MODES
  --all          Tracked and untracked JSON files.
  --staged       Staged JSON files.
  --changed      Changed tracked JSON files.
  --tracked      Git-tracked JSON files.

VALIDATION OPTIONS
  --strict       Require a matching schema for data files.
  --json         Emit machine-readable JSON to stdout.
  --no-summary   Disable GitHub Actions summary.
  --help, -h     Display help.

DEFAULT
  Mode: tracked
  Empty files: rejected
  Schema dialect: Draft 2020-12
  Schema discovery: all available repository schemas.

EXAMPLES
  node tools/validate-json.js
  node tools/validate-json.js --all
  node tools/validate-json.js --staged
  node tools/validate-json.js --changed
  node tools/validate-json.js --strict
  node tools/validate-json.js --all --json
`);
}

function parseArguments(args) {
  const options = {
    mode: 'tracked',
    strict: false,
    json: false,
    summary: true,
    help: false,
  };

  const modes = new Set();
  const seen = new Set();

  for (const argument of args) {
    if (seen.has(argument)) {
      throw new Error(`Duplicate option: ${argument}`);
    }

    seen.add(argument);

    switch (argument) {
      case '--all':
        modes.add('all');
        break;

      case '--staged':
        modes.add('staged');
        break;

      case '--changed':
        modes.add('changed');
        break;

      case '--tracked':
        modes.add('tracked');
        break;

      case '--strict':
        options.strict = true;
        break;

      case '--json':
        options.json = true;
        break;

      case '--no-summary':
        options.summary = false;
        break;

      case '--help':
      case '-h':
        options.help = true;
        break;

      default:
        throw new Error(
          `Unknown command-line argument: ${argument}`
        );
    }
  }

  if (modes.size > 1) {
    throw new Error(
      'Choose only one discovery mode: ' +
      '--all, --staged, --changed or --tracked.'
    );
  }

  if (modes.size === 1) {
    options.mode = [...modes][0];
  }

  return options;
}

// =============================================================================
// 05 | GIT EXECUTION
// =============================================================================

function runGit(args, cwd = ROOT) {
  const result = spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: MAX_BUFFER,
    windowsHide: true,
    shell: false,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  if (result.error) {
    throw new Error(
      `Git execution failed: ${result.error.message}`
    );
  }

  if (result.signal) {
    throw new Error(
      `Git terminated by signal: ${result.signal}`
    );
  }

  if (result.status === null || result.status === undefined) {
    throw new Error(
      'Git returned no exit status.'
    );
  }

  return result;
}

function assertGitRepository() {
  const result = runGit([
    'rev-parse',
    '--show-toplevel',
  ]);

  if (result.status !== 0) {
    throw new Error(
      result.stderr.trim() ||
      'The current directory is not a Git repository.'
    );
  }

  const gitRoot = path.resolve(result.stdout.trim());

  if (gitRoot !== ROOT) {
    throw new Error(
      [
        'Repository root mismatch.',
        `Expected: ${ROOT}`,
        `Actual: ${gitRoot}`,
      ].join('\n')
    );
  }
}

// =============================================================================
// 06 | GIT FILE DISCOVERY
// =============================================================================

function parseGitPaths(output) {
  return [
    ...new Set(
      output
        .split('\0')
        .filter(Boolean)
        .filter(file => JSON_PATTERN.test(file))
        .map(normalizePath)
    ),
  ].sort();
}

function getGitFiles(args, message) {
  const result = runGit(args);

  if (result.status !== 0) {
    throw new Error(
      result.stderr.trim() || message
    );
  }

  return parseGitPaths(result.stdout);
}

function getTrackedJsonFiles() {
  return getGitFiles(
    ['ls-files', '--cached', '-z'],
    'Unable to discover tracked JSON files.'
  );
}

function getAllJsonFiles() {
  return getGitFiles(
    [
      'ls-files',
      '--cached',
      '--others',
      '--exclude-standard',
      '-z',
    ],
    'Unable to discover all repository JSON files.'
  );
}

function getStagedJsonFiles() {
  return getGitFiles(
    [
      'diff',
      '--cached',
      '--name-only',
      '--diff-filter=ACMR',
      '-z',
    ],
    'Unable to discover staged JSON files.'
  );
}

function getChangedJsonFiles() {
  const head = runGit([
    'rev-parse',
    '--verify',
    'HEAD',
  ]);

  if (head.status !== 0) {
    // Initial commit or unborn branch: validate staged files.
    return getStagedJsonFiles();
  }

  return getGitFiles(
    [
      'diff',
      'HEAD',
      '--name-only',
      '--diff-filter=ACMR',
      '-z',
    ],
    'Unable to discover changed JSON files.'
  );
}

function discoverSelectedFiles(mode) {
  switch (mode) {
    case 'all':
      return getAllJsonFiles();

    case 'staged':
      return getStagedJsonFiles();

    case 'changed':
      return getChangedJsonFiles();

    case 'tracked':
      return getTrackedJsonFiles();

    default:
      throw new Error(
        `Unsupported discovery mode: ${mode}`
      );
  }
}

// =============================================================================
// 07 | SAFE PATH RESOLUTION
// =============================================================================

function resolveSafePath(relativePath) {
  if (
    typeof relativePath !== 'string' ||
    relativePath.length === 0 ||
    path.isAbsolute(relativePath)
  ) {
    throw new Error(
      'A valid repository-relative path is required.'
    );
  }

  const absolutePath = path.resolve(ROOT, relativePath);

  const relative = path.relative(ROOT, absolutePath);

  if (
    relative === '' ||
    relative === '..' ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative)
  ) {
    throw new Error(
      'Path resolves outside the repository.'
    );
  }

  return absolutePath;
}

function inspectSafeFile(relativePath) {
  const absolutePath = resolveSafePath(relativePath);

  let information;

  try {
    information = fs.lstatSync(absolutePath);
  } catch (error) {
    throw new Error(
      `Cannot inspect file: ${error.message}`
    );
  }

  if (information.isSymbolicLink()) {
    throw new Error(
      'Symbolic links are not accepted.'
    );
  }

  if (!information.isFile()) {
    throw new Error(
      'Path does not reference a regular file.'
    );
  }

  const realPath = fs.realpathSync(absolutePath);
  const relativeRealPath = path.relative(ROOT, realPath);

  if (
    relativeRealPath === '..' ||
    relativeRealPath.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relativeRealPath)
  ) {
    throw new Error(
      'Resolved filesystem path escapes the repository.'
    );
  }

  if (information.size > MAX_FILE_SIZE) {
    throw new Error(
      `File exceeds maximum allowed size of ${MAX_FILE_SIZE} bytes.`
    );
  }

  return {
    absolutePath,
    realPath,
    size: information.size,
    dev: information.dev,
    ino: information.ino,
    mtimeMs: information.mtimeMs,
  };
}

// =============================================================================
// 08 | SAFE UTF-8 FILE READING
// =============================================================================

function readSafeFile(relativePath) {
  const before = inspectSafeFile(relativePath);

  const descriptor = fs.openSync(
    before.absolutePath,
    fs.constants.O_RDONLY |
      (fs.constants.O_NOFOLLOW || 0)
  );

  let buffer;

  try {
    const opened = fs.fstatSync(descriptor);

    if (
      !opened.isFile() ||
      opened.dev !== before.dev ||
      opened.ino !== before.ino
    ) {
      throw new Error(
        'File identity changed during validation.'
      );
    }

    if (opened.size > MAX_FILE_SIZE) {
      throw new Error(
        'File exceeds configured size limit.'
      );
    }

    buffer = Buffer.alloc(opened.size);
    let offset = 0;

    while (offset < buffer.length) {
      const bytesRead = fs.readSync(
        descriptor,
        buffer,
        offset,
        buffer.length - offset,
        offset
      );

      if (bytesRead === 0) {
        throw new Error(
          'Unexpected end of file while reading.'
        );
      }

      offset += bytesRead;
    }

    const after = fs.fstatSync(descriptor);

    if (
      after.dev !== opened.dev ||
      after.ino !== opened.ino ||
      after.size !== opened.size ||
      after.mtimeMs !== opened.mtimeMs
    ) {
      throw new Error(
        'File changed during validation.'
      );
    }
  } finally {
    fs.closeSync(descriptor);
  }

  let contents;

  try {
    contents = UTF8_DECODER.decode(buffer);
  } catch {
    throw new Error(
      'File is not valid UTF-8 encoded text.'
    );
  }

  // UTF-8 BOM is removed deliberately and consistently.
  return contents.replace(/^\uFEFF/, '');
}

// =============================================================================
// 09 | JSON PARSING
// =============================================================================

function parseJsonFile(relativePath) {
  const contents = readSafeFile(relativePath);

  try {
    return JSON.parse(contents);
  } catch (error) {
    throw new Error(
      `Invalid JSON: ${error.message}`
    );
  }
}

// =============================================================================
// 10 | SCHEMA DISCOVERY
// =============================================================================

function discoverSchemaFiles() {
  const files = getAllJsonFiles();

  return files
    .filter(file => SCHEMA_PATTERN.test(file))
    .sort();
}

// =============================================================================
// 11 | SCHEMA REGISTRATION
// =============================================================================

function validateSchemaMetadata(schema, relativePath) {
  if (
    !schema ||
    typeof schema !== 'object' ||
    Array.isArray(schema)
  ) {
    throw new Error(
      'Schema document must be a JSON object.'
    );
  }

  if (schema.$schema !== SCHEMA_DIALECT) {
    throw new Error(
      `Schema must explicitly declare ${SCHEMA_DIALECT}.`
    );
  }

  if (
    typeof schema.$id !== 'string' ||
    schema.$id.trim() === ''
  ) {
    throw new Error(
      'Schema must declare a non-empty $id.'
    );
  }

  let parsedId;

  try {
    parsedId = new URL(schema.$id);
  } catch {
    throw new Error(
      'Schema $id must be an absolute valid URI.'
    );
  }

  if (!['http:', 'https:', 'urn:'].includes(parsedId.protocol)) {
    throw new Error(
      'Schema $id must use HTTP, HTTPS or URN.'
    );
  }

  const existing = schemaRegistry.get(schema.$id);

  if (existing) {
    throw new Error(
      [
        `Duplicate schema $id: ${schema.$id}`,
        `Previously registered: ${existing}`,
        `Duplicate declaration: ${relativePath}`,
      ].join('\n')
    );
  }
}

function loadSchemaFiles(files) {
  let failures = 0;

  statistics.schemasDiscovered = files.length;

  for (const relativePath of files) {
    try {
      const schema = parseJsonFile(relativePath);

      validateSchemaMetadata(
        schema,
        relativePath
      );

      ajv.addSchema(schema);

      schemaRegistry.set(
        schema.$id,
        relativePath
      );

      schemaPathRegistry.set(
        relativePath,
        schema.$id
      );

      statistics.schemasRegistered++;

      log(`SCHEMA ${relativePath}`);

    } catch (error) {
      failures++;
      statistics.schemasFailed++;

      schemaFailureRegistry.set(
        relativePath,
        error.message
      );

      recordDiagnostic({
        category: 'schema-registration',
        file: relativePath,
        message: error.message,
      });
    }
  }

  return failures;
}

// =============================================================================
// 12 | AJV CONFIGURATION
// =============================================================================

const ajv = new Ajv2020({
  allErrors: true,
  strict: true,
  strictSchema: true,
  strictTypes: true,
  strictTuples: true,
  validateSchema: true,
  verbose: true,
  messages: true,
  allowUnionTypes: false,
  addUsedSchema: true,
});

addFormats(ajv);

// =============================================================================
// 13 | DATA-TO-SCHEMA RESOLUTION
// =============================================================================

function getDataSchema(relativePath) {
  const normalized = normalizePath(relativePath);

  if (SCHEMA_PATTERN.test(normalized)) {
    return null;
  }

  const explicit = DATA_SCHEMA_OVERRIDES[normalized];

  if (explicit) {
    if (schemaPathRegistry.has(explicit)) {
      return explicit;
    }

    if (schemaFailureRegistry.has(explicit)) {
      throw new Error(
        `Mapped schema failed registration: ${explicit}. ` +
        schemaFailureRegistry.get(explicit)
      );
    }

    throw new Error(
      `Explicit schema is missing: ${explicit}`
    );
  }

  const basename = path.posix.basename(
    normalized,
    '.json'
  );

  const singular = basename.replace(/s$/i, '');

  const candidates = [
    path.posix.join(
      'api',
      'schemas',
      `${basename}.schema.json`
    ),
    path.posix.join(
      'api',
      'schemas',
      `${singular}.schema.json`
    ),
  ];

  for (const candidate of candidates) {
    if (schemaPathRegistry.has(candidate)) {
      return candidate;
    }

    if (schemaFailureRegistry.has(candidate)) {
      throw new Error(
        `Matching schema failed registration: ${candidate}. ` +
        schemaFailureRegistry.get(candidate)
      );
    }
  }

  return null;
}

// =============================================================================
// 14 | VALIDATOR COMPILATION
// =============================================================================

function getValidator(schemaPath) {
  const cached = validationCache.get(schemaPath);

  if (cached) {
    return cached;
  }

  const schemaId = schemaPathRegistry.get(schemaPath);

  if (!schemaId) {
    throw new Error(
      `Schema is not registered: ${schemaPath}`
    );
  }

  const validate = ajv.getSchema(schemaId);

  if (!validate) {
    throw new Error(
      `Unable to compile or retrieve schema: ${schemaId}`
    );
  }

  validationCache.set(schemaPath, validate);

  return validate;
}

// =============================================================================
// 15 | SCHEMA ERROR FORMATTING
// =============================================================================

function formatSchemaErrors(errors = []) {
  return errors.map(error => {
    const location = error.instancePath
      ? ` [${error.instancePath}]`
      : '';

    const schemaLocation = error.schemaPath
      ? ` (${error.schemaPath})`
      : '';

    return (
      `${error.keyword}${location}${schemaLocation}: ` +
      `${error.message || 'Schema validation failed.'}`
    );
  });
}

// =============================================================================
// 16 | INDIVIDUAL FILE VALIDATION
// =============================================================================

function validateFile(relativePath, options) {
  const result = {
    file: relativePath,
    status: 'FAIL',
    category: 'json',
    schema: null,
    errors: [],
  };

  try {
    const contents = readSafeFile(relativePath);

    if (contents.trim().length === 0) {
      throw new Error(
        'Empty JSON files are not accepted.'
      );
    }

    let data;

    try {
      data = JSON.parse(contents);
    } catch (error) {
      throw new Error(
        `Invalid JSON syntax: ${error.message}`
      );
    }

    result.status = 'PASS_SYNTAX_ONLY';

    if (SCHEMA_PATTERN.test(relativePath)) {
      result.status = 'PASS_SCHEMA_DOCUMENT';
      result.category = 'schema';

      return result;
    }

    const schemaPath = getDataSchema(relativePath);

    if (!schemaPath) {
      statistics.syntaxOnly++;

      if (options.strict) {
        throw new Error(
          'No matching JSON Schema was found in strict mode.'
        );
      }

      statistics.schemaSkipped++;

      result.status = 'PASS_SYNTAX_ONLY';
      result.errors = [];

      log(
        `PASS SYNTAX ONLY ${relativePath}`
      );

      return result;
    }

    const validate = getValidator(schemaPath);
    const valid = validate(data);

    if (!valid) {
      const errors = formatSchemaErrors(validate.errors);

      statistics.schemaFailed++;

      result.status = 'FAIL_SCHEMA';
      result.category = 'schema';
      result.schema = schemaPath;
      result.errors = errors;

      recordDiagnostic({
        category: 'schema-validation',
        file: relativePath,
        message: `Schema validation failed: ${schemaPath}`,
        details: errors,
      });

      for (const error of errors) {
        logError(`  ${error}`);
      }

      return result;
    }

    statistics.schemaValidated++;

    result.status = 'PASS_SCHEMA';
    result.category = 'schema';
    result.schema = schemaPath;

    log(
      `PASS JSON + SCHEMA ${relativePath}`
    );

    return result;

  } catch (error) {
    result.status = 'FAIL';
    result.errors = [error.message];

    recordDiagnostic({
      category: 'json-validation',
      file: relativePath,
      message: error.message,
    });

    return result;
  }
}

// =============================================================================
// 17 | GITHUB ACTIONS SUMMARY
// =============================================================================

function createSummary(metrics) {
  const status = metrics.failed === 0
    ? 'PASSED'
    : 'FAILED';

  return [
    '',
    '## MedOrbits -- JSON & JSON Schema Validation',
    '',
    '| Metric | Result |',
    '|---|---:|',
    `| Policy | ${POLICY} |`,
    `| Version | ${VERSION} |`,
    `| Mode | ${metrics.mode} |`,
    `| Files selected | ${metrics.total} |`,
    `| Passed | ${metrics.passed} |`,
    `| Failed | ${metrics.failed} |`,
    `| Syntax-only | ${metrics.syntaxOnly} |`,
    `| Schema validated | ${metrics.schemaValidated} |`,
    `| Schema skipped | ${metrics.schemaSkipped} |`,
    `| Schemas discovered | ${metrics.schemasDiscovered} |`,
    `| Schemas registered | ${metrics.schemasRegistered} |`,
    `| Schema registration failures | ${metrics.schemasFailed} |`,
    `| Result | **${status}** |`,
    '',
  ].join('\n');
}

function publishSummary(metrics, options) {
  if (!options.summary) {
    return;
  }

  const summary = createSummary(metrics);
  const summaryFile = process.env.GITHUB_STEP_SUMMARY;

  if (!summaryFile) {
    log(summary);
    return;
  }

  fs.appendFileSync(
    summaryFile,
    summary,
    {
      encoding: 'utf8',
      flag: 'a',
    }
  );
}

// =============================================================================
// 18 | MACHINE-READABLE REPORT
// =============================================================================

function publishJsonReport(metrics) {
  const report = {
    tool: 'MedOrbits JSON Validator',
    version: VERSION,
    policy: POLICY,
    timestamp: new Date().toISOString(),
    repository: ROOT,
    metrics,
    statistics,
    files: fileResults,
    diagnostics,
  };

  stdout(
    JSON.stringify(report, null, 2)
  );
}

// =============================================================================
// 19 | MAIN EXECUTION
// =============================================================================

function main() {
  let options;

  try {
    options = parseArguments(
      process.argv.slice(2)
    );

    JSON_MODE = options.json;

    if (options.help) {
      printHelp();
      return EXIT.SUCCESS;
    }

    assertGitRepository();

  } catch (error) {
    recordDiagnostic({
      category: 'configuration',
      message: error.message,
    });

    return EXIT.EXECUTION_ERROR;
  }

  // ---------------------------------------------------------------------------
  // 19.01 | DISCOVER SELECTED DATA FILES
  // ---------------------------------------------------------------------------

  let selectedFiles;

  try {
    selectedFiles = discoverSelectedFiles(
      options.mode
    );

    statistics.discovered = selectedFiles.length;
    statistics.selected = selectedFiles.length;

  } catch (error) {
    recordDiagnostic({
      category: 'discovery',
      message: error.message,
    });

    return EXIT.EXECUTION_ERROR;
  }

  // ---------------------------------------------------------------------------
  // 19.02 | DISCOVER SCHEMAS
  // ---------------------------------------------------------------------------

  let schemaFiles;

  try {
    schemaFiles = discoverSchemaFiles();

  } catch (error) {
    recordDiagnostic({
      category: 'schema-discovery',
      message: error.message,
    });

    return EXIT.EXECUTION_ERROR;
  }

  // ---------------------------------------------------------------------------
  // 19.03 | INITIALIZE ENGINE
  // ---------------------------------------------------------------------------

  log('='.repeat(72));
  log('MEDORBITS GLOBAL | JSON VALIDATION ENGINE');
  log('='.repeat(72));

  log(`Version          : ${VERSION}`);
  log(`Policy           : ${POLICY}`);
  log(`Repository       : ${ROOT}`);
  log(`Discovery mode   : ${options.mode}`);
  log(`Selected files   : ${selectedFiles.length}`);
  log(`Available schemas: ${schemaFiles.length}`);
  log(`Strict mode      : ${options.strict ? 'ON' : 'OFF'}`);
  log(`Schema dialect   : Draft 2020-12`);
  log('='.repeat(72));

  // ---------------------------------------------------------------------------
  // 19.04 | REGISTER ALL SCHEMAS
  // ---------------------------------------------------------------------------

  loadSchemaFiles(schemaFiles);

  // ---------------------------------------------------------------------------
  // 19.05 | VALIDATE SELECTED FILES
  // ---------------------------------------------------------------------------

  for (const file of selectedFiles) {
    const result = validateFile(
      file,
      options
    );

    fileResults.push(result);
  }

  // ---------------------------------------------------------------------------
  // 19.06 | CALCULATE METRICS
  // ---------------------------------------------------------------------------

  const dataFiles = fileResults.filter(
    result => result.category !== 'schema'
  );

  const schemaDocuments = fileResults.filter(
    result => result.category === 'schema'
  );

  const dataPassed = dataFiles.filter(
    result => result.status === 'PASS_SCHEMA' ||
      result.status === 'PASS_SYNTAX_ONLY'
  ).length;

  const dataFailed = dataFiles.filter(
    result => result.status === 'FAIL' ||
      result.status === 'FAIL_SCHEMA'
  ).length;

  const schemaDocumentFailures = schemaDocuments.filter(
    result => result.status === 'FAIL'
  ).length;

  const failed =
    dataFailed +
    schemaDocumentFailures +
    statistics.schemasFailed;

  const passed =
    dataPassed +
    schemaDocuments.filter(
      result => result.status === 'PASS_SCHEMA_DOCUMENT'
    ).length;

  statistics.dataPassed = dataPassed;
  statistics.dataFailed = dataFailed;

  const metrics = {
    mode: options.mode,
    total: selectedFiles.length,
    passed,
    failed,
    dataPassed,
    dataFailed,
    syntaxOnly: statistics.syntaxOnly,
    schemaValidated: statistics.schemaValidated,
    schemaSkipped: statistics.schemaSkipped,
    schemasDiscovered: statistics.schemasDiscovered,
    schemasRegistered: statistics.schemasRegistered,
    schemasFailed: statistics.schemasFailed,
  };

  // ---------------------------------------------------------------------------
  // 19.07 | REPORT
  // ---------------------------------------------------------------------------

  log('');
  log('='.repeat(72));
  log('JSON VALIDATION SUMMARY');
  log('='.repeat(72));

  log(`Files selected          : ${metrics.total}`);
  log(`Data files passed       : ${metrics.dataPassed}`);
  log(`Data files failed       : ${metrics.dataFailed}`);
  log(`Syntax-only             : ${metrics.syntaxOnly}`);
  log(`Schema validated       : ${metrics.schemaValidated}`);
  log(`Schema skipped         : ${metrics.schemaSkipped}`);
  log(`Schemas discovered      : ${metrics.schemasDiscovered}`);
  log(`Schemas registered      : ${metrics.schemasRegistered}`);
  log(`Schema registration err : ${metrics.schemasFailed}`);
  log(`Total passed            : ${metrics.passed}`);
  log(`Total failed            : ${metrics.failed}`);

  log('='.repeat(72));

  try {
    publishSummary(metrics, options);
  } catch (error) {
    recordDiagnostic({
      level: 'warning',
      category: 'reporting',
      message: (
        `Unable to publish GitHub Actions summary: ${error.message}`
      ),
    });
  }

  if (options.json) {
    publishJsonReport(metrics);
  }

  if (failed > 0) {
    logError('VALIDATION FAILED.');
    return EXIT.VALIDATION_FAILED;
  }

  log('SUCCESS: All selected JSON validation checks passed.');
  log('No repository files were modified.');

  return EXIT.SUCCESS;
}

// =============================================================================
// 20 | ENTRY POINT
// =============================================================================

try {
  process.exitCode = main();

} catch (error) {
  recordDiagnostic({
    category: 'fatal',
    message: error instanceof Error
      ? error.message
      : String(error),
  });

  if (JSON_MODE) {
    publishJsonReport({
      mode: 'error',
      total: 0,
      passed: 0,
      failed: 1,
    });
  }

  process.exitCode = EXIT.EXECUTION_ERROR;
}

// =============================================================================
// END OF MEDORBITS JSON VALIDATION ENGINE
// POLICY  : MO-JSON-VALIDATION-001
// VERSION : 2.1.0
// =============================================================================
