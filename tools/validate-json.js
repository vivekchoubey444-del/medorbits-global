#!/usr/bin/env node

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * ENTERPRISE JSON & JSON SCHEMA VALIDATION ENGINE
 * =============================================================================
 *
 * File           : /tools/validate-json.js
 * Version        : 2.0.0
 * Policy         : MO-JSON-VALIDATION-001
 * Status         : ACTIVE
 * Classification : Data Integrity / Repository Quality / Schema Governance
 *
 * =============================================================================
 * 01. RUNTIME REQUIREMENTS
 * =============================================================================
 *
 * Node.js        : >= 22.13.0
 * npm            : >= 10.8.0
 * Git            : Required
 * Ajv            : >= 8
 * ajv-formats    : >= 3
 *
 * Schema dialect : JSON Schema Draft 2020-12
 *
 * =============================================================================
 * 02. CAPABILITIES
 * =============================================================================
 *
 *   - JSON syntax validation.
 *   - JSON Schema Draft 2020-12 validation.
 *   - Local $ref resolution.
 *   - Full schema registry initialization.
 *   - Explicit data-to-schema mappings.
 *   - Automatic schema discovery.
 *   - Duplicate $id detection.
 *   - Schema metadata validation.
 *   - Strict UTF-8 decoding.
 *   - Detailed validation diagnostics.
 *   - Git-aware file selection.
 *   - Tracked, staged, changed and all-file modes.
 *   - Symbolic-link protection.
 *   - Repository path protection.
 *   - GitHub Actions annotations.
 *   - GitHub Actions job summaries.
 *   - Machine-readable JSON reporting.
 *   - Validation statistics.
 *
 * =============================================================================
 * 03. SECURITY POLICY
 * =============================================================================
 *
 *   - Read-only validation.
 *   - No shell execution.
 *   - No application code execution.
 *   - No automatic file modification.
 *   - No automatic schema generation.
 *   - No automatic dependency installation.
 *   - No repository secrets access.
 *   - No unrestricted filesystem traversal.
 *   - Bounded subprocess output.
 *   - Strict repository path boundaries.
 *
 * =============================================================================
 * 04. EXIT CODES
 * =============================================================================
 *
 *   0 = Validation successful.
 *   1 = JSON or schema validation failure.
 *   2 = Configuration, Git, filesystem or execution failure.
 *
 * =============================================================================
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { TextDecoder } from 'node:util';

import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

// =============================================================================
// 01. CONSTANTS
// =============================================================================

const VERSION = '2.0.0';

const POLICY = 'MO-JSON-VALIDATION-001';

const SCRIPT_DIR = path.dirname(
  fileURLToPath(import.meta.url)
);

const ROOT = path.resolve(SCRIPT_DIR, '..');

const SCHEMA_DIR = path.join(
  ROOT,
  'api',
  'schemas'
);

const MAX_BUFFER = 50 * 1024 * 1024;

const MAX_FILE_SIZE = 25 * 1024 * 1024;

const EXIT = Object.freeze({
  SUCCESS: 0,
  VALIDATION_FAILED: 1,
  EXECUTION_ERROR: 2,
});

const JSON_PATTERN = /\.json$/i;

const SCHEMA_PATTERN =
  /(?:^|[/\\])schemas[/\\].+\.schema\.json$/i;

const SCHEMA_DIALECT =
  'https://json-schema.org/draft/2020-12/schema';

const UTF8_DECODER = new TextDecoder('utf-8', {
  fatal: true,
});

// =============================================================================
// 02. EXPLICIT DATA-TO-SCHEMA MAPPINGS
// =============================================================================

/**
 * Explicit mappings have priority over filename inference.
 *
 * Catalogue and feed documents must use catalogue/feed schemas.
 * Individual record schemas must not be substituted automatically.
 *
 * These schema files must exist for their corresponding mappings
 * to pass validation.
 */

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
// 03. GLOBAL STATE
// =============================================================================

const schemaRegistry = new Map();

const schemaPathRegistry = new Map();

const validationCache = new Map();

const statistics = {
  discovered: 0,
  selected: 0,
  schemasDiscovered: 0,
  schemasRegistered: 0,
  schemasFailed: 0,
  dataPassed: 0,
  dataFailed: 0,
  filesSkipped: 0,
};

const diagnostics = [];

// =============================================================================
// 04. AJV CONFIGURATION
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
// 05. LOGGING
// =============================================================================

function log(message = '') {
  process.stdout.write(`${message}\n`);
}

function logError(message = '') {
  process.stderr.write(`${message}\n`);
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
  line,
  column,
}) {
  const location = file
    ? ` file=${escapeWorkflowProperty(file)}` +
      (line ? `,line=${line}` : '') +
      (column ? `,col=${column}` : '')
    : '';

  logError(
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
  } else {
    log(`WARNING: ${message}`);
  }
}

// =============================================================================
// 06. ARGUMENT PARSING
// =============================================================================

function printHelp() {
  log(`
MedOrbits Enterprise JSON & JSON Schema Validator
Version: ${VERSION}

USAGE

  node tools/validate-json.js [options]

DISCOVERY MODES

  --all          Validate tracked and untracked JSON files.
  --staged       Validate staged JSON files.
  --changed      Validate changed tracked JSON files.
  --tracked      Validate Git-tracked JSON files.

VALIDATION OPTIONS

  --strict       Reject empty JSON files.
  --json         Emit machine-readable JSON report.
  --no-summary   Disable GitHub Actions summary.
  --help, -h     Display this help.

DEFAULT BEHAVIOUR

  Mode: tracked
  Empty files: rejected as invalid JSON
  Schema dialect: Draft 2020-12
  Schema discovery: all available repository schemas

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

  for (const argument of args) {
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
// 07. GIT EXECUTION
// =============================================================================

function runGit(args, cwd = ROOT) {
  const result = spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: MAX_BUFFER,
    windowsHide: true,
    shell: false,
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

  const gitRoot = path.resolve(
    result.stdout.trim()
  );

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
// 08. GIT FILE DISCOVERY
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
    [
      'ls-files',
      '--cached',
      '-z',
    ],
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
  const result = runGit([
    'diff',
    'HEAD',
    '--name-only',
    '--diff-filter=ACMR',
    '-z',
  ]);

  if (result.status !== 0) {
    throw new Error(
      result.stderr.trim() ||
      'Unable to discover changed JSON files.'
    );
  }

  return parseGitPaths(result.stdout);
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
// 09. SAFE PATH RESOLUTION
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

  const absolutePath = path.resolve(
    ROOT,
    relativePath
  );

  const relative = path.relative(
    ROOT,
    absolutePath
  );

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

/**
 * Validate both the final file and its resolved filesystem path.
 *
 * This protects against symlinked parent directories as well as
 * symlinked final files.
 */

function inspectSafeFile(relativePath) {
  const absolutePath = resolveSafePath(relativePath);

  const information = fs.lstatSync(absolutePath);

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

  const relativeRealPath = path.relative(
    ROOT,
    realPath
  );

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
  };
}

// =============================================================================
// 10. SAFE UTF-8 FILE READING
// =============================================================================

function readSafeFile(relativePath) {
  const information = inspectSafeFile(relativePath);

  const buffer = fs.readFileSync(
    information.absolutePath
  );

  let contents;

  try {
    contents = UTF8_DECODER.decode(buffer);
  } catch {
    throw new Error(
      'File is not valid UTF-8 encoded text.'
    );
  }

  return contents.replace(/^\uFEFF/, '');
}

// =============================================================================
// 11. JSON PARSING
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
// 12. SCHEMA DISCOVERY
// =============================================================================

/**
 * Schema discovery is independent of the selected data-file mode.
 *
 * This is important because staged or changed datasets can reference
 * schemas that are not themselves staged or changed.
 *
 * All tracked schemas and non-ignored untracked schemas are discovered
 * before data validation begins.
 */

function discoverSchemaFiles() {
  const files = getAllJsonFiles();

  return files
    .filter(file => SCHEMA_PATTERN.test(file))
    .sort();
}

// =============================================================================
// 13. SCHEMA REGISTRATION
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

  if (
    schema.$id.startsWith('#') ||
    schema.$id.startsWith(' ')
  ) {
    throw new Error(
      'Schema $id must be a valid absolute URI or URI reference.'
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

/**
 * Register all schemas before compiling any data validator.
 *
 * This permits local references to other registered schemas.
 */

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

      /**
       * Ajv validates schemas against the selected meta-schema
       * during registration.
       */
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

      recordDiagnostic({
        category: 'schema-registration',
        file: relativePath,
        message: error.message,
      });

      logError(
        `FAIL SCHEMA ${relativePath}`
      );
    }
  }

  return failures;
}

// =============================================================================
// 14. DATA-TO-SCHEMA RESOLUTION
// =============================================================================

/**
 * Resolve the schema for a JSON data file.
 *
 * Priority:
 *
 *   1. Explicit mapping.
 *   2. Exact filename match.
 *   3. Singular filename fallback.
 *
 * Schema files are not treated as ordinary data files.
 */

function getDataSchema(relativePath) {
  const normalized = normalizePath(relativePath);

  if (SCHEMA_PATTERN.test(normalized)) {
    return null;
  }

  const explicitSchema =
    DATA_SCHEMA_OVERRIDES[normalized];

  if (explicitSchema) {
    if (!schemaPathRegistry.has(explicitSchema)) {
      throw new Error(
        [
          `Explicit schema is missing or was not registered.`,
          `Data file: ${normalized}`,
          `Expected schema: ${explicitSchema}`,
        ].join('\n')
      );
    }

    return explicitSchema;
  }

  const basename = path.basename(
    normalized,
    '.json'
  );

  const singularBasename = basename.replace(
    /s$/i,
    ''
  );

  const candidates = [
    path.posix.join(
      'api',
      'schemas',
      `${basename}.schema.json`
    ),
    path.posix.join(
      'api',
      'schemas',
      `${singularBasename}.schema.json`
    ),
  ];

  for (const candidate of candidates) {
    if (schemaPathRegistry.has(candidate)) {
      return candidate;
    }
  }

  return null;
}

// =============================================================================
// 15. VALIDATOR COMPILATION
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

  validationCache.set(
    schemaPath,
    validate
  );

  return validate;
}

// =============================================================================
// 16. SCHEMA ERROR FORMATTING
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
// 17. INDIVIDUAL FILE VALIDATION
// =============================================================================

function validateFile(relativePath, options) {
  try {
    const contents = readSafeFile(relativePath);

    if (
      options.strict &&
      contents.trim().length === 0
    ) {
      throw new Error(
        'Empty JSON files are not accepted in strict mode.'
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

    /**
     * Schema documents are validated during registration.
     */
    if (SCHEMA_PATTERN.test(relativePath)) {
      return {
        valid: true,
        file: relativePath,
        category: 'schema',
      };
    }

    const schemaPath = getDataSchema(relativePath);

    if (!schemaPath) {
      log(
        `PASS JSON ${relativePath} (no matching schema)`
      );

      return {
        valid: true,
        file: relativePath,
        category: 'json',
        schema: null,
      };
    }

    const validate = getValidator(schemaPath);

    const valid = validate(data);

    if (!valid) {
      const errors = formatSchemaErrors(
        validate.errors
      );

      recordDiagnostic({
        category: 'schema-validation',
        file: relativePath,
        message: `Schema validation failed: ${schemaPath}`,
        details: errors,
      });

      logError(
        `FAIL SCHEMA ${relativePath}`
      );

      logError(
        `  Schema: ${schemaPath}`
      );

      for (const error of errors) {
        logError(`  ${error}`);
      }

      return {
        valid: false,
        file: relativePath,
        category: 'schema',
        schema: schemaPath,
        errors,
      };
    }

    log(
      `PASS JSON + SCHEMA ${relativePath}`
    );

    return {
      valid: true,
      file: relativePath,
      category: 'schema',
      schema: schemaPath,
    };

  } catch (error) {
    recordDiagnostic({
      category: 'json-validation',
      file: relativePath,
      message: error.message,
    });

    logError(`FAIL JSON ${relativePath}`);
    logError(`  ${error.message}`);

    return {
      valid: false,
      file: relativePath,
      category: 'json',
      errors: [error.message],
    };
  }
}

// =============================================================================
// 18. GITHUB ACTIONS SUMMARY
// =============================================================================

function createSummary({
  mode,
  passed,
  failed,
  total,
}) {
  const status = failed === 0
    ? 'PASSED'
    : 'FAILED';

  return [
    '',
    '## MedOrbits -- JSON & JSON Schema Validation',
    '',
    '| Metric | Result |',
    '|---|---:|',
    `| Policy | ${POLICY} |`,
    `| Validator version | ${VERSION} |`,
    `| Discovery mode | ${mode} |`,
    `| Files discovered | ${total} |`,
    `| Passed | ${passed} |`,
    `| Failed | ${failed} |`,
    `| Schemas discovered | ${statistics.schemasDiscovered} |`,
    `| Schemas registered | ${statistics.schemasRegistered} |`,
    `| Schema registration failures | ${statistics.schemasFailed} |`,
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
    if (!options.json) {
      log(summary);
    }

    return;
  }

  fs.appendFileSync(summaryFile, summary, {
    encoding: 'utf8',
    flag: 'a',
  });
}

// =============================================================================
// 19. MACHINE-READABLE REPORT
// =============================================================================

function publishJsonReport(metrics) {
  const report = {
    tool: 'MedOrbits JSON Validator',
    version: VERSION,
    policy: POLICY,
    timestamp: new Date().toISOString(),
    repository: ROOT,
    metrics,
    schemas: {
      discovered: statistics.schemasDiscovered,
      registered: statistics.schemasRegistered,
      failed: statistics.schemasFailed,
    },
    diagnostics,
  };

  process.stdout.write(
    `${JSON.stringify(report, null, 2)}\n`
  );
}

// =============================================================================
// 20. MAIN EXECUTION
// =============================================================================

function main() {
  let options;

  try {
    options = parseArguments(
      process.argv.slice(2)
    );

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
  // 20.01 DISCOVER SELECTED DATA FILES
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
  // 20.02 DISCOVER ALL AVAILABLE SCHEMAS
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
  // 20.03 INITIALIZE VALIDATION ENGINE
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
  log('');

  // ---------------------------------------------------------------------------
  // 20.04 REGISTER SCHEMAS BEFORE DATA VALIDATION
  // ---------------------------------------------------------------------------

  const schemaFailures = loadSchemaFiles(
    schemaFiles
  );

  // ---------------------------------------------------------------------------
  // 20.05 VALIDATE SELECTED DATA FILES
  // ---------------------------------------------------------------------------

  let dataPassed = 0;
  let dataFailed = 0;

  const selectedDataFiles = selectedFiles.filter(
    file => !SCHEMA_PATTERN.test(file)
  );

  const selectedSchemaFiles = selectedFiles.filter(
    file => SCHEMA_PATTERN.test(file)
  );

  statistics.filesSkipped =
    selectedSchemaFiles.length;

  for (const file of selectedDataFiles) {
    const result = validateFile(
      file,
      options
    );

    if (result.valid) {
      dataPassed++;
    } else {
      dataFailed++;
    }
  }

  statistics.dataPassed = dataPassed;
  statistics.dataFailed = dataFailed;

  // ---------------------------------------------------------------------------
  // 20.06 CALCULATE FINAL METRICS
  // ---------------------------------------------------------------------------

  const schemaRegistrationFailures = schemaFailures;

  const failed =
    schemaRegistrationFailures +
    dataFailed;

  const passed =
    selectedSchemaFiles.length +
    dataPassed;

  const metrics = {
    mode: options.mode,
    total: selectedFiles.length,
    passed,
    failed,
    dataPassed,
    dataFailed,
    schemasDiscovered: statistics.schemasDiscovered,
    schemasRegistered: statistics.schemasRegistered,
    schemasFailed: statistics.schemasFailed,
  };

  // ---------------------------------------------------------------------------
  // 20.07 REPORT SUMMARY
  // ---------------------------------------------------------------------------

  log('');
  log('='.repeat(72));
  log('JSON VALIDATION SUMMARY');
  log('='.repeat(72));

  log(`Files selected          : ${selectedFiles.length}`);
  log(`Data files passed       : ${dataPassed}`);
  log(`Data files failed       : ${dataFailed}`);
  log(`Schemas discovered      : ${statistics.schemasDiscovered}`);
  log(`Schemas registered      : ${statistics.schemasRegistered}`);
  log(`Schema registration err : ${schemaRegistrationFailures}`);
  log(`Total passed            : ${passed}`);
  log(`Total failed            : ${failed}`);

  log('='.repeat(72));

  try {
    publishSummary(metrics, options);

  } catch (error) {
    recordDiagnostic({
      level: 'warning',
      category: 'reporting',
      message: `Unable to publish GitHub Actions summary: ${error.message}`,
    });
  }

  // ---------------------------------------------------------------------------
  // 20.08 MACHINE-READABLE OUTPUT
  // ---------------------------------------------------------------------------

  if (options.json) {
    publishJsonReport(metrics);
  }

  // ---------------------------------------------------------------------------
  // 20.09 FINAL RESULT
  // ---------------------------------------------------------------------------

  if (failed > 0) {
    logError('');
    logError('VALIDATION FAILED.');

    return EXIT.VALIDATION_FAILED;
  }

  log('');
  log('SUCCESS: All selected JSON validation checks passed.');
  log('No repository files were modified.');

  return EXIT.SUCCESS;
}

// =============================================================================
// 21. PROCESS ENTRY POINT
// =============================================================================

try {
  process.exitCode = main();

} catch (error) {
  reportAnnotation({
    message: error instanceof Error
      ? error.message
      : String(error),
  });

  process.exitCode = EXIT.EXECUTION_ERROR;
}

// =============================================================================
// END OF MEDORBITS JSON VALIDATION ENGINE
// POLICY  : MO-JSON-VALIDATION-001
// VERSION : 2.0.0
// =============================================================================
