
/**
 * =============================================================================
 * MEDORBITS GLOBAL | ENVIRONMENT CONFIGURATION READER
 * =============================================================================
 *
 * File:
 *   /tools/environment/environment-reader.js
 *
 * Policy:
 *   MO-ENVIRONMENT-READER-001
 *
 * Version:
 *   1.0.0
 *
 * Runtime:
 *   Node.js >=22.19.0
 *
 * PURPOSE
 *   - Read environment configuration files.
 *   - Parse dotenv-compatible declarations.
 *   - Support environment-specific configuration profiles.
 *   - Load configuration into process.env.
 *   - Preserve externally injected environment variables.
 *   - Detect duplicate and malformed declarations.
 *   - Reject symbolic links and path traversal.
 *   - Support programmatic configuration access.
 *
 * DEFAULT FILE PRECEDENCE
 *   1. .env.<NODE_ENV>.local
 *   2. .env.local
 *   3. .env.<NODE_ENV>
 *   4. .env
 *
 * The first declaration wins across files.
 * Existing process.env values also win unless override is enabled.
 *
 * SECURITY
 *   - No third-party dependencies.
 *   - No secret values in logs.
 *   - No configuration values in error messages.
 *   - No remote configuration loading.
 *   - No symbolic-link traversal.
 *   - No automatic variable interpolation.
 *   - No modification of environment files.
 *
 * USAGE
 *   import { loadEnvironment } from './environment-reader.js';
 *
 *   await loadEnvironment();
 *
 * =============================================================================
 */

import {
  constants
} from 'node:fs';

import {
  lstat,
  open,
  realpath
} from 'node:fs/promises';

import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

// =============================================================================
// CONSTANTS
// =============================================================================

const POLICY = Object.freeze({
  id: 'MO-ENVIRONMENT-READER-001',
  version: '1.0.0'
});

const SCRIPT_DIRECTORY = path.dirname(
  fileURLToPath(import.meta.url)
);

const DEFAULT_PROJECT_ROOT = path.resolve(
  SCRIPT_DIRECTORY,
  '../..'
);

const MAX_ENVIRONMENT_FILE_BYTES = 2 * 1024 * 1024;

const VALID_VARIABLE_NAME =
  /^[A-Za-z_][A-Za-z0-9_]*$/;

const EXCLUDED_FILENAMES = new Set([
  '.env.example',
  '.env.sample',
  '.env.template',
  '.env.defaults',
  '.env.dist'
]);

const ALLOWED_PROFILES = new Set([
  'development',
  'test',
  'staging',
  'production'
]);

// =============================================================================
// ERRORS
// =============================================================================

export class EnvironmentReaderError extends Error {
  constructor(message, options = {}) {
    super(message, options);

    this.name = 'EnvironmentReaderError';
    this.code = options.code || 'ENVIRONMENT_READER_ERROR';
  }
}

// =============================================================================
// LOGGING
// =============================================================================

function logInfo(message) {
  process.stdout.write(
    `[ENV-READER] INFO: ${message}\n`
  );
}

function logWarning(message) {
  process.stderr.write(
    `[ENV-READER] WARNING: ${message}\n`
  );
}

// =============================================================================
// PATH UTILITIES
// =============================================================================

function isPathInside(parent, child) {
  const relative = path.relative(parent, child);

  return (
    relative === '' ||
    (
      relative !== '..' &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative)
    )
  );
}

function validateEnvironmentFilename(filename) {
  if (
    typeof filename !== 'string' ||
    filename.length === 0 ||
    filename.includes('\0')
  ) {
    throw new EnvironmentReaderError(
      'Invalid environment filename.',
      { code: 'INVALID_FILENAME' }
    );
  }

  if (
    path.isAbsolute(filename) ||
    filename.includes('/') ||
    filename.includes('\\') ||
    filename === '.' ||
    filename === '..'
  ) {
    throw new EnvironmentReaderError(
      'Environment filename must be a simple filename.',
      { code: 'INVALID_FILENAME' }
    );
  }

  if (!filename.startsWith('.env')) {
    throw new EnvironmentReaderError(
      'Only .env configuration files are supported.',
      { code: 'UNSUPPORTED_FILENAME' }
    );
  }

  if (EXCLUDED_FILENAMES.has(filename)) {
    throw new EnvironmentReaderError(
      'Example and template environment files cannot be loaded.',
      { code: 'EXCLUDED_ENVIRONMENT_FILE' }
    );
  }

  return filename;
}

// =============================================================================
// PROFILE RESOLUTION
// =============================================================================

function resolveProfile(profile) {
  const selected =
    profile ||
    process.env.NODE_ENV ||
    'development';

  if (!ALLOWED_PROFILES.has(selected)) {
    throw new EnvironmentReaderError(
      'Unsupported environment profile.',
      { code: 'INVALID_ENVIRONMENT_PROFILE' }
    );
  }

  return selected;
}

// =============================================================================
// ENVIRONMENT FILE PRECEDENCE
// =============================================================================

export function getEnvironmentFileOrder(
  profile = process.env.NODE_ENV || 'development'
) {
  const selectedProfile = resolveProfile(profile);

  return [
    `.env.${selectedProfile}.local`,
    '.env.local',
    `.env.${selectedProfile}`,
    '.env'
  ];
}

// =============================================================================
// VALUE PARSING
// =============================================================================

function removeUnquotedComment(value) {
  let result = '';
  let escaped = false;

  for (let index = 0; index < value.length; index += 1) {
    const character = value[index];

    if (escaped) {
      result += character;
      escaped = false;
      continue;
    }

    if (character === '\\') {
      result += character;
      escaped = true;
      continue;
    }

    if (
      character === '#' &&
      (index === 0 || /\s/.test(value[index - 1]))
    ) {
      break;
    }

    result += character;
  }

  return result.trim();
}

function decodeDoubleQuotedValue(value) {
  return value.replace(
    /\\(n|r|t|"|\\|\$)/g,
    (_, character) => {
      switch (character) {
        case 'n':
          return '\n';
        case 'r':
          return '\r';
        case 't':
          return '\t';
        case '"':
          return '"';
        case '\\':
          return '\\';
        case '$':
          return '$';
        default:
          return character;
      }
    }
  );
}

function parseValue(rawValue) {
  const value = rawValue.trim();

  if (value.length === 0) {
    return {
      value: '',
      valid: true
    };
  }

  const quote = value[0];

  if (
    quote === '"' ||
    quote === "'" ||
    quote === '`'
  ) {
    let closingIndex = -1;
    let escaped = false;

    for (
      let index = 1;
      index < value.length;
      index += 1
    ) {
      const character = value[index];

      if (
        quote === '"' &&
        character === '\\' &&
        !escaped
      ) {
        escaped = true;
        continue;
      }

      if (
        character === quote &&
        !escaped
      ) {
        closingIndex = index;
        break;
      }

      escaped = false;
    }

    if (closingIndex === -1) {
      return {
        value: null,
        valid: false
      };
    }

    const trailing = value
      .slice(closingIndex + 1)
      .trim();

    if (
      trailing.length > 0 &&
      !trailing.startsWith('#')
    ) {
      return {
        value: null,
        valid: false
      };
    }

    let decoded = value.slice(1, closingIndex);

    if (quote === '"') {
      decoded = decodeDoubleQuotedValue(decoded);
    }

    return {
      value: decoded,
      valid: true
    };
  }

  return {
    value: removeUnquotedComment(value),
    valid: true
  };
}

// =============================================================================
// DOTENV PARSER
// =============================================================================

export function parseEnvironmentContent(content) {
  if (typeof content !== 'string') {
    throw new EnvironmentReaderError(
      'Environment content must be a string.',
      { code: 'INVALID_CONTENT' }
    );
  }

  const lines = content.replace(/^\uFEFF/, '').split(/\r?\n/);

  const values = Object.create(null);
  const declarations = [];
  const issues = [];

  const firstDeclaration = new Map();

  let current = null;

  for (
    let index = 0;
    index < lines.length;
    index += 1
  ) {
    const lineNumber = index + 1;
    const line = lines[index];

    if (current) {
      current.raw += `\n${line}`;

      const parsed = parseValue(current.raw);

      if (!parsed.valid) {
        continue;
      }

      const name = current.name;

      if (firstDeclaration.has(name)) {
        issues.push({
          code: 'DUPLICATE_VARIABLE',
          variable: name,
          line: current.line,
          firstLine: firstDeclaration.get(name)
        });
      } else {
        firstDeclaration.set(name, current.line);
        values[name] = parsed.value;

        declarations.push({
          name,
          line: current.line,
          empty: parsed.value.length === 0
        });
      }

      current = null;
      continue;
    }

    const trimmed = line.trim();

    if (
      trimmed.length === 0 ||
      trimmed.startsWith('#')
    ) {
      continue;
    }

    const normalized = trimmed.startsWith('export ')
      ? trimmed.slice(7).trim()
      : trimmed;

    const separator = normalized.indexOf('=');

    if (separator <= 0) {
      issues.push({
        code: 'INVALID_DECLARATION',
        line: lineNumber
      });
      continue;
    }

    const name = normalized
      .slice(0, separator)
      .trim();

    if (!VALID_VARIABLE_NAME.test(name)) {
      issues.push({
        code: 'INVALID_VARIABLE_NAME',
        line: lineNumber
      });
      continue;
    }

    const raw = normalized.slice(separator + 1);

    const parsed = parseValue(raw);

    if (!parsed.valid) {
      current = {
        name,
        line: lineNumber,
        raw
      };
      continue;
    }

    if (firstDeclaration.has(name)) {
      issues.push({
        code: 'DUPLICATE_VARIABLE',
        variable: name,
        line: lineNumber,
        firstLine: firstDeclaration.get(name)
      });
      continue;
    }

    firstDeclaration.set(name, lineNumber);

    values[name] = parsed.value;

    declarations.push({
      name,
      line: lineNumber,
      empty: parsed.value.length === 0
    });
  }

  if (current) {
    issues.push({
      code: 'UNTERMINATED_QUOTED_VALUE',
      variable: current.name,
      line: current.line
    });
  }

  return {
    values,
    declarations,
    issues
  };
}

// =============================================================================
// SAFE FILE READING
// =============================================================================

async function readSecureFile(filePath, root) {
  const absolutePath = path.resolve(filePath);

  if (!isPathInside(root, absolutePath)) {
    throw new EnvironmentReaderError(
      'Environment file is outside the permitted project root.',
      { code: 'PATH_TRAVERSAL_BLOCKED' }
    );
  }

  let initialStats;

  try {
    initialStats = await lstat(absolutePath);
  } catch {
    return {
      found: false,
      content: null
    };
  }

  if (initialStats.isSymbolicLink()) {
    throw new EnvironmentReaderError(
      'Symbolic-link environment files are not permitted.',
      { code: 'SYMLINK_BLOCKED' }
    );
  }

  if (!initialStats.isFile()) {
    throw new EnvironmentReaderError(
      'Environment configuration path is not a regular file.',
      { code: 'INVALID_FILE_TYPE' }
    );
  }

  if (initialStats.size > MAX_ENVIRONMENT_FILE_BYTES) {
    throw new EnvironmentReaderError(
      'Environment file exceeds the permitted size.',
      { code: 'FILE_SIZE_LIMIT_EXCEEDED' }
    );
  }

  const noFollow = constants.O_NOFOLLOW || 0;

  let handle;

  try {
    handle = await open(
      absolutePath,
      constants.O_RDONLY | noFollow
    );

    const openedStats = await handle.stat();

    if (!openedStats.isFile()) {
      throw new EnvironmentReaderError(
        'Opened environment path is not a regular file.',
        { code: 'INVALID_FILE_TYPE' }
      );
    }

    if (openedStats.size > MAX_ENVIRONMENT_FILE_BYTES) {
      throw new EnvironmentReaderError(
        'Environment file exceeds the permitted size.',
        { code: 'FILE_SIZE_LIMIT_EXCEEDED' }
      );
    }

    const content = await handle.readFile();

    if (content.length > MAX_ENVIRONMENT_FILE_BYTES) {
      throw new EnvironmentReaderError(
        'Environment file exceeds the permitted size.',
        { code: 'FILE_SIZE_LIMIT_EXCEEDED' }
      );
    }

    return {
      found: true,
      content: content.toString('utf8'),
      sizeBytes: content.length,
      modifiedAt: openedStats.mtime.toISOString()
    };
  } catch (cause) {
    if (cause instanceof EnvironmentReaderError) {
      throw cause;
    }

    throw new EnvironmentReaderError(
      'Unable to safely read environment configuration.',
      {
        code: 'ENVIRONMENT_FILE_READ_FAILED',
        cause
      }
    );
  } finally {
    await handle?.close().catch(() => {});
  }
}

// =============================================================================
// SINGLE FILE READER
// =============================================================================

export async function readEnvironmentFile(
  filename,
  options = {}
) {
  validateEnvironmentFilename(filename);

  const root = path.resolve(
    options.root || DEFAULT_PROJECT_ROOT
  );

  const rootRealPath = await realpath(root);

  const filePath = path.resolve(rootRealPath, filename);

  const result = await readSecureFile(
    filePath,
    rootRealPath
  );

  if (!result.found) {
    return {
      found: false,
      filename,
      values: Object.create(null),
      declarations: [],
      issues: []
    };
  }

  const parsed = parseEnvironmentContent(
    result.content
  );

  return {
    found: true,
    filename,
    sizeBytes: result.sizeBytes,
    modifiedAt: result.modifiedAt,
    values: parsed.values,
    declarations: parsed.declarations,
    issues: parsed.issues
  };
}

// =============================================================================
// PROFILE READER
// =============================================================================

export async function readEnvironment(options = {}) {
  const root = path.resolve(
    options.root || DEFAULT_PROJECT_ROOT
  );

  let rootRealPath;

  try {
    rootRealPath = await realpath(root);
  } catch (cause) {
    throw new EnvironmentReaderError(
      'Project root does not exist.',
      {
        code: 'ROOT_NOT_FOUND',
        cause
      }
    );
  }

  const profile = resolveProfile(options.profile);

  const filenames = options.filenames
    ? options.filenames.map(validateEnvironmentFilename)
    : getEnvironmentFileOrder(profile);

  const combinedValues = Object.create(null);
  const sourceFiles = [];
  const issues = [];

  let totalBytes = 0;

  for (const filename of filenames) {
    const filePath = path.resolve(
      rootRealPath,
      filename
    );

    const fileResult = await readSecureFile(
      filePath,
      rootRealPath
    );

    if (!fileResult.found) {
      continue;
    }

    totalBytes += fileResult.sizeBytes;

    if (totalBytes > 10 * 1024 * 1024) {
      throw new EnvironmentReaderError(
        'Combined environment files exceed the permitted size.',
        { code: 'TOTAL_SIZE_LIMIT_EXCEEDED' }
      );
    }

    const parsed = parseEnvironmentContent(
      fileResult.content
    );

    sourceFiles.push({
      filename,
      sizeBytes: fileResult.sizeBytes,
      modifiedAt: fileResult.modifiedAt,
      declarationCount: parsed.declarations.length
    });

    for (const declaration of parsed.declarations) {
      const name = declaration.name;

      if (
        Object.prototype.hasOwnProperty.call(
          combinedValues,
          name
        )
      ) {
        issues.push({
          code: 'VARIABLE_PRECEDENCE_CONFLICT',
          variable: name,
          sourceFile: filename
        });

        continue;
      }

      combinedValues[name] = parsed.values[name];
    }

    issues.push(
      ...parsed.issues.map((issue) => ({
        ...issue,
        sourceFile: filename
      }))
    );
  }

  return {
    profile,
    root: rootRealPath,
    files: sourceFiles,
    values: combinedValues,
    variableNames: Object.keys(combinedValues),
    issues,
    totalBytes
  };
}

// =============================================================================
// ENVIRONMENT LOADER
// =============================================================================

export async function loadEnvironment(options = {}) {
  const result = await readEnvironment(options);

  const override = options.override === true;

  const loaded = [];
  const skipped = [];

  for (const name of result.variableNames) {
    if (
      !override &&
      Object.prototype.hasOwnProperty.call(
        process.env,
        name
      )
    ) {
      skipped.push(name);
      continue;
    }

    process.env[name] = result.values[name];
    loaded.push(name);
  }

  const summary = {
    policy: POLICY,
    profile: result.profile,
    filesRead: result.files.length,
    variablesDiscovered: result.variableNames.length,
    variablesLoaded: loaded.length,
    variablesSkipped: skipped.length,
    issues: result.issues.length,
    loadedVariables: loaded,
    skippedVariables: skipped,
    sourceFiles: result.files.map((file) => file.filename),
    loadedAt: new Date().toISOString(),
    secretValuesLogged: false
  };

  logInfo(`Environment profile: ${result.profile}`);
  logInfo(`Environment files read: ${summary.filesRead}`);
  logInfo(`Variables discovered: ${summary.variablesDiscovered}`);
  logInfo(`Variables loaded: ${summary.variablesLoaded}`);
  logInfo(`Existing variables preserved: ${summary.variablesSkipped}`);

  if (result.issues.length > 0) {
    logWarning(
      `Configuration parsing and precedence issues: ${result.issues.length}`
    );
  }

  if (options.strict === true && result.issues.length > 0) {
    throw new EnvironmentReaderError(
      'Strict environment loading failed due to configuration issues.',
      { code: 'STRICT_ENVIRONMENT_LOAD_FAILED' }
    );
  }

  return summary;
}

// =============================================================================
// CONFIGURATION ACCESS
// =============================================================================

export function getEnvironmentValue(
  name,
  options = {}
) {
  if (!VALID_VARIABLE_NAME.test(name)) {
    throw new EnvironmentReaderError(
      'Invalid environment variable name.',
      { code: 'INVALID_VARIABLE_NAME' }
    );
  }

  const value = process.env[name];

  if (value === undefined) {
    if (options.required === true) {
      throw new EnvironmentReaderError(
        `Required environment variable is missing: ${name}`,
        {
          code: 'REQUIRED_VARIABLE_MISSING'
        }
      );
    }

    return options.defaultValue;
  }

  if (
    options.allowEmpty !== true &&
    value.trim() === ''
  ) {
    if (options.required === true) {
      throw new EnvironmentReaderError(
        `Required environment variable is empty: ${name}`,
        {
          code: 'REQUIRED_VARIABLE_EMPTY'
        }
      );
    }

    return options.defaultValue;
  }

  return value;
}

export function getBooleanEnvironmentValue(
  name,
  defaultValue = false
) {
  const value = getEnvironmentValue(name);

  if (value === undefined) {
    return defaultValue;
  }

  const normalized = value.trim().toLowerCase();

  if (['true', '1', 'yes', 'on'].includes(normalized)) {
    return true;
  }

  if (['false', '0', 'no', 'off'].includes(normalized)) {
    return false;
  }

  throw new EnvironmentReaderError(
    `Invalid boolean environment variable: ${name}`,
    { code: 'INVALID_BOOLEAN_VALUE' }
  );
}

export function getNumberEnvironmentValue(
  name,
  options = {}
) {
  const value = getEnvironmentValue(name);

  if (value === undefined) {
    return options.defaultValue;
  }

  const parsed = Number(value);

  if (
    !Number.isFinite(parsed) ||
    (
      options.integer === true &&
      !Number.isInteger(parsed)
    ) ||
    (
      options.min !== undefined &&
      parsed < options.min
    ) ||
    (
      options.max !== undefined &&
      parsed > options.max
    )
  ) {
    throw new EnvironmentReaderError(
      `Invalid numeric environment variable: ${name}`,
      { code: 'INVALID_NUMERIC_VALUE' }
    );
  }

  return parsed;
}

// =============================================================================
// DIRECT EXECUTION
// =============================================================================

async function main() {
  try {
    const args = process.argv.slice(2);

    const options = {
      root: DEFAULT_PROJECT_ROOT,
      profile: process.env.NODE_ENV || 'development',
      override: false,
      strict: false
    };

    for (let index = 0; index < args.length; index += 1) {
      const argument = args[index];

      if (argument === '--strict') {
        options.strict = true;
      } else if (argument === '--override') {
        options.override = true;
      } else if (
        argument === '--profile' ||
        argument === '--root'
      ) {
        const value = args[index + 1];

        if (!value || value.startsWith('--')) {
          throw new EnvironmentReaderError(
            `Missing value for ${argument}.`,
            { code: 'INVALID_ARGUMENT' }
          );
        }

        if (argument === '--profile') {
          options.profile = value;
        } else {
          options.root = value;
        }

        index += 1;
      } else if (
        argument === '--help' ||
        argument === '-h'
      ) {
        process.stdout.write(`
MedOrbits Environment Reader

Usage:
  node tools/environment/environment-reader.js [options]

Options:
  --root <directory>   Project root.
  --profile <name>     development, test, staging, production.
  --override           Override existing process.env values.
  --strict             Fail when configuration issues are found.
  --help               Show help.

Security:
  Environment values are never printed.
`);
        return;
      } else {
        throw new EnvironmentReaderError(
          `Unsupported argument: ${argument}`,
          { code: 'INVALID_ARGUMENT' }
        );
      }
    }

    await loadEnvironment(options);
  } catch (cause) {
    const message =
      cause instanceof EnvironmentReaderError
        ? cause.message
        : 'Unexpected environment reader failure.';

    process.stderr.write(
      `[ENV-READER] ERROR: ${message}\n`
    );

    process.exitCode = 1;
  }
}

const isDirectExecution =
  process.argv[1] &&
  path.resolve(process.argv[1]) ===
    fileURLToPath(import.meta.url);

if (isDirectExecution) {
  await main();
}
