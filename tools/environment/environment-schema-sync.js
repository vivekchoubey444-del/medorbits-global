
/**
 * =============================================================================
 * MEDORBITS GLOBAL | ENVIRONMENT SCHEMA SYNCHRONIZATION ENGINE
 * =============================================================================
 *
 * File:
 *   /tools/environment/environment-schema-sync.js
 *
 * Policy:
 *   MO-ENVIRONMENT-SCHEMA-SYNC-001
 *
 * Version:
 *   1.0.0
 *
 * Runtime:
 *   Node.js >=22.19.0
 *
 * PURPOSE
 *   - Maintain a canonical environment variable schema.
 *   - Validate environment schema structure.
 *   - Generate a sanitized .env.example template.
 *   - Detect missing and obsolete template variables.
 *   - Detect required-variable inconsistencies.
 *   - Detect unsafe schema defaults for sensitive variables.
 *   - Preserve deterministic template ordering.
 *   - Generate JSON and Markdown synchronization reports.
 *   - Support read-only CI validation.
 *
 * DEFAULT PATHS
 *   config/environment.schema.json
 *   .env.example
 *   reports/environment/schema-sync/
 *
 * MODES
 *   Default: check only.
 *   --write: synchronize .env.example after creating a backup.
 *   --strict: fail when schema or template drift is detected.
 *
 * SECURITY
 *   - Does not read production .env files.
 *   - Does not read process environment values.
 *   - Does not copy real credentials into templates.
 *   - Does not generate secret values.
 *   - Does not execute configuration files.
 *   - Rejects symbolic links.
 *   - Uses atomic writes and restrictive report permissions.
 *
 * SCHEMA FORMAT
 *   JSON Schema Draft 2020-12.
 *
 * =============================================================================
 */

import {
  constants
} from 'node:fs';

import {
  lstat,
  open,
  mkdir,
  rename,
  copyFile,
  realpath,
  unlink,
  chmod
} from 'node:fs/promises';

import path from 'node:path';
import process from 'node:process';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

// =============================================================================
// POLICY
// =============================================================================

const POLICY = Object.freeze({
  id: 'MO-ENVIRONMENT-SCHEMA-SYNC-001',
  version: '1.0.0',
  runtime: '>=22.19.0',
  schemaDialect: 'https://json-schema.org/draft/2020-12/schema'
});

// =============================================================================
// PATHS
// =============================================================================

const SCRIPT_DIRECTORY = path.dirname(
  fileURLToPath(import.meta.url)
);

const DEFAULT_PROJECT_ROOT = path.resolve(
  SCRIPT_DIRECTORY,
  '../..'
);

const DEFAULT_SCHEMA_PATH =
  'config/environment.schema.json';

const DEFAULT_TEMPLATE_PATH =
  '.env.example';

const DEFAULT_REPORT_DIRECTORY =
  'reports/environment/schema-sync';

const DEFAULT_BACKUP_DIRECTORY =
  '.medorbits-backups/environment-schema-sync';

// =============================================================================
// LIMITS
// =============================================================================

const LIMITS = Object.freeze({
  schemaBytes: 2 * 1024 * 1024,
  templateBytes: 2 * 1024 * 1024,
  reportBytes: 5 * 1024 * 1024,
  properties: 1000,
  descriptionLength: 2000,
  enumValues: 100,
  nestingDepth: 20
});

// =============================================================================
// VARIABLE POLICIES
// =============================================================================

const VARIABLE_NAME_PATTERN =
  /^[A-Za-z_][A-Za-z0-9_]*$/;

const SENSITIVE_NAME_PATTERN =
  /(?:SECRET|PASSWORD|PASSWD|TOKEN|PRIVATE|API_KEY|ACCESS_KEY|CREDENTIAL|DATABASE_URL|CONNECTION_STRING|AUTH|DSN)/i;

const SECRET_FORMATS = new Set([
  'password',
  'secret',
  'token',
  'api-key',
  'private-key',
  'credential'
]);

const ALLOWED_TYPES = new Set([
  'string',
  'number',
  'integer',
  'boolean'
]);

const ALLOWED_SCHEMA_TYPES = new Set([
  'object'
]);

// =============================================================================
// ERRORS
// =============================================================================

export class EnvironmentSchemaSyncError extends Error {
  constructor(message, options = {}) {
    super(message, options);

    this.name = 'EnvironmentSchemaSyncError';
    this.code = options.code || 'ENVIRONMENT_SCHEMA_SYNC_ERROR';
  }
}

// =============================================================================
// LOGGING
// =============================================================================

function logInfo(message) {
  process.stdout.write(
    `[ENV-SCHEMA-SYNC] INFO: ${message}\n`
  );
}

function logWarning(message) {
  process.stderr.write(
    `[ENV-SCHEMA-SYNC] WARNING: ${message}\n`
  );
}

function logError(message) {
  process.stderr.write(
    `[ENV-SCHEMA-SYNC] ERROR: ${message}\n`
  );
}

// =============================================================================
// GENERAL UTILITIES
// =============================================================================

function isInsideDirectory(parent, child) {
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

function sha256(content) {
  return crypto
    .createHash('sha256')
    .update(content)
    .digest('hex');
}

function timestamp() {
  return new Date()
    .toISOString()
    .replace(/[:.]/g, '-');
}

function isSensitiveName(name) {
  return SENSITIVE_NAME_PATTERN.test(name);
}

function assertRelativePath(value, label) {
  if (
    typeof value !== 'string' ||
    value.length === 0 ||
    value.includes('\0') ||
    path.isAbsolute(value)
  ) {
    throw new EnvironmentSchemaSyncError(
      `Invalid ${label} path.`,
      { code: 'INVALID_PATH' }
    );
  }

  const resolved = path.resolve(
    DEFAULT_PROJECT_ROOT,
    value
  );

  if (!isInsideDirectory(DEFAULT_PROJECT_ROOT, resolved)) {
    throw new EnvironmentSchemaSyncError(
      `${label} path is outside the project root.`,
      { code: 'PATH_TRAVERSAL_BLOCKED' }
    );
  }

  return value;
}

// =============================================================================
// SAFE FILE READING
// =============================================================================

async function readRegularFile(
  projectRoot,
  relativePath,
  maximumBytes
) {
  const absolutePath = path.resolve(
    projectRoot,
    relativePath
  );

  if (!isInsideDirectory(projectRoot, absolutePath)) {
    throw new EnvironmentSchemaSyncError(
      'File path is outside the project root.',
      { code: 'PATH_TRAVERSAL_BLOCKED' }
    );
  }

  let initialStats;

  try {
    initialStats = await lstat(absolutePath);
  } catch (cause) {
    if (cause.code === 'ENOENT') {
      return {
        found: false,
        absolutePath,
        content: null
      };
    }

    throw new EnvironmentSchemaSyncError(
      'Unable to inspect file.',
      {
        code: 'FILE_STAT_FAILED',
        cause
      }
    );
  }

  if (initialStats.isSymbolicLink()) {
    throw new EnvironmentSchemaSyncError(
      'Symbolic-link files are not permitted.',
      { code: 'SYMLINK_BLOCKED' }
    );
  }

  if (!initialStats.isFile()) {
    throw new EnvironmentSchemaSyncError(
      'Expected a regular file.',
      { code: 'INVALID_FILE_TYPE' }
    );
  }

  if (initialStats.size > maximumBytes) {
    throw new EnvironmentSchemaSyncError(
      'File exceeds the configured size limit.',
      { code: 'FILE_SIZE_LIMIT_EXCEEDED' }
    );
  }

  let handle;

  try {
    handle = await open(
      absolutePath,
      constants.O_RDONLY |
        (constants.O_NOFOLLOW || 0)
    );

    const stats = await handle.stat();

    if (!stats.isFile() || stats.size > maximumBytes) {
      throw new EnvironmentSchemaSyncError(
        'File failed secure-read validation.',
        { code: 'FILE_VALIDATION_FAILED' }
      );
    }

    const buffer = await handle.readFile();

    if (buffer.length > maximumBytes) {
      throw new EnvironmentSchemaSyncError(
        'File exceeds the configured size limit.',
        { code: 'FILE_SIZE_LIMIT_EXCEEDED' }
      );
    }

    return {
      found: true,
      absolutePath,
      content: buffer.toString('utf8').replace(/^\uFEFF/, ''),
      sizeBytes: buffer.length,
      mode: stats.mode & 0o777,
      hash: sha256(buffer)
    };
  } catch (cause) {
    if (cause instanceof EnvironmentSchemaSyncError) {
      throw cause;
    }

    throw new EnvironmentSchemaSyncError(
      'Unable to securely read file.',
      {
        code: 'FILE_READ_FAILED',
        cause
      }
    );
  } finally {
    await handle?.close().catch(() => {});
  }
}

// =============================================================================
// JSON PARSING
// =============================================================================

function parseJson(content, label) {
  try {
    return JSON.parse(content);
  } catch (cause) {
    throw new EnvironmentSchemaSyncError(
      `${label} contains invalid JSON.`,
      {
        code: 'INVALID_JSON',
        cause
      }
    );
  }
}

// =============================================================================
// SCHEMA VALIDATION
// =============================================================================

function validateSchemaRoot(schema) {
  const issues = [];

  if (
    !schema ||
    typeof schema !== 'object' ||
    Array.isArray(schema)
  ) {
    return [{
      code: 'INVALID_SCHEMA_ROOT',
      message: 'Schema root must be a JSON object.'
    }];
  }

  if (schema.$schema !== POLICY.schemaDialect) {
    issues.push({
      code: 'INVALID_SCHEMA_DIALECT',
      message: 'Schema must declare JSON Schema Draft 2020-12.'
    });
  }

  if (schema.type !== 'object') {
    issues.push({
      code: 'INVALID_ROOT_TYPE',
      message: 'Environment schema root type must be object.'
    });
  }

  if (
    !schema.properties ||
    typeof schema.properties !== 'object' ||
    Array.isArray(schema.properties)
  ) {
    issues.push({
      code: 'MISSING_PROPERTIES',
      message: 'Schema must define a properties object.'
    });
  }

  if (
    schema.additionalProperties !== false
  ) {
    issues.push({
      code: 'ADDITIONAL_PROPERTIES_NOT_DISABLED',
      message: 'Set additionalProperties to false for strict variable governance.'
    });
  }

  if (
    schema.required !== undefined &&
    !Array.isArray(schema.required)
  ) {
    issues.push({
      code: 'INVALID_REQUIRED',
      message: 'Schema required must be an array.'
    });
  }

  return issues;
}

function validateProperty(name, property, requiredNames) {
  const issues = [];

  if (!VARIABLE_NAME_PATTERN.test(name)) {
    issues.push({
      code: 'INVALID_VARIABLE_NAME',
      variable: name
    });

    return issues;
  }

  if (
    !property ||
    typeof property !== 'object' ||
    Array.isArray(property)
  ) {
    return [{
      code: 'INVALID_PROPERTY',
      variable: name
    }];
  }

  const types = Array.isArray(property.type)
    ? property.type
    : [property.type];

  if (
    types.some((type) => !ALLOWED_TYPES.has(type)) ||
    types.length === 0
  ) {
    issues.push({
      code: 'INVALID_PROPERTY_TYPE',
      variable: name
    });
  }

  if (
    property.description !== undefined &&
    (
      typeof property.description !== 'string' ||
      property.description.length > LIMITS.descriptionLength
    )
  ) {
    issues.push({
      code: 'INVALID_DESCRIPTION',
      variable: name
    });
  }

  if (
    property.enum !== undefined &&
    (
      !Array.isArray(property.enum) ||
      property.enum.length === 0 ||
      property.enum.length > LIMITS.enumValues
    )
  ) {
    issues.push({
      code: 'INVALID_ENUM',
      variable: name
    });
  }

  if (
    property.enum &&
    property.enum.some(
      (value) =>
        !['string', 'number', 'boolean'].includes(typeof value)
    )
  ) {
    issues.push({
      code: 'INVALID_ENUM_VALUE',
      variable: name
    });
  }

  if (
    property.default !== undefined &&
    !types.some((type) => {
      if (type === 'string') {
        return typeof property.default === 'string';
      }

      if (type === 'number') {
        return typeof property.default === 'number' &&
          Number.isFinite(property.default);
      }

      if (type === 'integer') {
        return Number.isInteger(property.default);
      }

      if (type === 'boolean') {
        return typeof property.default === 'boolean';
      }

      return false;
    })
  ) {
    issues.push({
      code: 'DEFAULT_TYPE_MISMATCH',
      variable: name
    });
  }

  if (
    property.format !== undefined &&
    typeof property.format !== 'string'
  ) {
    issues.push({
      code: 'INVALID_FORMAT',
      variable: name
    });
  }

  if (
    property['x-medorbits'] !== undefined &&
    (
      typeof property['x-medorbits'] !== 'object' ||
      property['x-medorbits'] === null ||
      Array.isArray(property['x-medorbits'])
    )
  ) {
    issues.push({
      code: 'INVALID_MEDORBITS_METADATA',
      variable: name
    });
  }

  const metadata = property['x-medorbits'] || {};

  const sensitive =
    isSensitiveName(name) ||
    metadata.sensitive === true ||
    SECRET_FORMATS.has(metadata.format);

  if (
    sensitive &&
    property.default !== undefined &&
    property.default !== ''
  ) {
    issues.push({
      code: 'SENSITIVE_DEFAULT_NOT_ALLOWED',
      variable: name
    });
  }

  if (
    sensitive &&
    metadata.example !== undefined &&
    metadata.example !== ''
  ) {
    issues.push({
      code: 'SENSITIVE_EXAMPLE_NOT_ALLOWED',
      variable: name
    });
  }

  if (
    metadata.required !== undefined &&
    typeof metadata.required !== 'boolean'
  ) {
    issues.push({
      code: 'INVALID_REQUIRED_METADATA',
      variable: name
    });
  }

  if (
    metadata.sensitive !== undefined &&
    typeof metadata.sensitive !== 'boolean'
  ) {
    issues.push({
      code: 'INVALID_SENSITIVE_METADATA',
      variable: name
    });
  }

  if (
    metadata.example !== undefined &&
    typeof metadata.example !== 'string'
  ) {
    issues.push({
      code: 'INVALID_EXAMPLE_METADATA',
      variable: name
    });
  }

  if (
    metadata.group !== undefined &&
    typeof metadata.group !== 'string'
  ) {
    issues.push({
      code: 'INVALID_GROUP_METADATA',
      variable: name
    });
  }

  if (
    metadata.order !== undefined &&
    (
      !Number.isInteger(metadata.order) ||
      metadata.order < 0
    )
  ) {
    issues.push({
      code: 'INVALID_ORDER_METADATA',
      variable: name
    });
  }

  if (
    requiredNames.has(name) &&
    property.deprecated === true
  ) {
    issues.push({
      code: 'REQUIRED_VARIABLE_DEPRECATED',
      variable: name
    });
  }

  return issues;
}

export function validateEnvironmentSchema(schema) {
  const issues = validateSchemaRoot(schema);

  if (issues.length > 0) {
    return {
      valid: false,
      issues,
      propertyCount: 0,
      requiredCount: 0
    };
  }

  const properties = schema.properties;
  const names = Object.keys(properties);

  if (names.length > LIMITS.properties) {
    issues.push({
      code: 'PROPERTY_LIMIT_EXCEEDED',
      message: `Maximum allowed properties: ${LIMITS.properties}.`
    });
  }

  const requiredNames = new Set(schema.required || []);

  for (const name of requiredNames) {
    if (!Object.prototype.hasOwnProperty.call(properties, name)) {
      issues.push({
        code: 'UNKNOWN_REQUIRED_VARIABLE',
        variable: name
      });
    }
  }

  for (const [name, property] of Object.entries(properties)) {
    issues.push(
      ...validateProperty(name, property, requiredNames)
    );
  }

  return {
    valid: issues.length === 0,
    issues,
    propertyCount: names.length,
    requiredCount: requiredNames.size
  };
}

// =============================================================================
// METADATA AND TEMPLATE ORDERING
// =============================================================================

function getMetadata(property) {
  return property['x-medorbits'] || {};
}

function getVariableGroup(property) {
  return getMetadata(property).group || 'General';
}

function getVariableOrder(name, property) {
  const order = getMetadata(property).order;

  return Number.isInteger(order)
    ? order
    : 100000;
}

function sortProperties(properties) {
  return Object.entries(properties).sort(
    ([nameA, propertyA], [nameB, propertyB]) => {
      const groupA = getVariableGroup(propertyA);
      const groupB = getVariableGroup(propertyB);

      const groupComparison = groupA.localeCompare(
        groupB
      );

      if (groupComparison !== 0) {
        return groupComparison;
      }

      const orderComparison =
        getVariableOrder(nameA, propertyA) -
        getVariableOrder(nameB, propertyB);

      if (orderComparison !== 0) {
        return orderComparison;
      }

      return nameA.localeCompare(nameB);
    }
  );
}

// =============================================================================
// SAFE TEMPLATE VALUE GENERATION
// =============================================================================

function isSensitiveProperty(name, property) {
  const metadata = getMetadata(property);

  return (
    isSensitiveName(name) ||
    metadata.sensitive === true ||
    SECRET_FORMATS.has(metadata.format)
  );
}

function escapeTemplateValue(value) {
  const stringValue = String(value);

  if (/[\r\n]/.test(stringValue)) {
    throw new EnvironmentSchemaSyncError(
      'Multiline default values are not supported in generated templates.',
      { code: 'MULTILINE_DEFAULT_BLOCKED' }
    );
  }

  if (
    stringValue.includes('#') ||
    stringValue.includes('"') ||
    stringValue.startsWith(' ') ||
    stringValue.endsWith(' ')
  ) {
    return JSON.stringify(stringValue);
  }

  return stringValue;
}

function getSafeTemplateValue(name, property) {
  if (isSensitiveProperty(name, property)) {
    return '';
  }

  const metadata = getMetadata(property);

  if (
    typeof metadata.example === 'string' &&
    metadata.example.length > 0
  ) {
    return escapeTemplateValue(metadata.example);
  }

  if (property.default !== undefined) {
    return escapeTemplateValue(property.default);
  }

  if (Array.isArray(property.enum) && property.enum.length > 0) {
    return escapeTemplateValue(property.enum[0]);
  }

  return '';
}

// =============================================================================
// TEMPLATE GENERATION
// =============================================================================

export function generateEnvironmentTemplate(schema) {
  const validation = validateEnvironmentSchema(schema);

  if (!validation.valid) {
    throw new EnvironmentSchemaSyncError(
      'Cannot generate template from an invalid schema.',
      { code: 'INVALID_SCHEMA' }
    );
  }

  const required = new Set(schema.required || []);
  const properties = sortProperties(schema.properties);

  const lines = [
    '# =============================================================================',
    '# MEDORBITS GLOBAL | ENVIRONMENT CONFIGURATION TEMPLATE',
    '# =============================================================================',
    '#',
    `# Schema ID: ${schema.$id || 'not-defined'}`,
    `# Schema Version: ${schema['x-medorbits']?.version || 'not-defined'}`,
    `# Generated by: ${POLICY.id}`,
    '#',
    '# IMPORTANT',
    '# - Copy this file to .env for local development.',
    '# - Never commit real credentials or production secrets.',
    '# - Configure production secrets in the hosting platform.',
    '# - Sensitive variables are intentionally left blank.',
    '#',
    '# =============================================================================',
    ''
  ];

  let currentGroup = null;

  for (const [name, property] of properties) {
    const group = getVariableGroup(property);

    if (group !== currentGroup) {
      if (currentGroup !== null) {
        lines.push('');
      }

      lines.push(
        `# -----------------------------------------------------------------------------`,
        `# ${group.toUpperCase()}`,
        `# -----------------------------------------------------------------------------`
      );

      currentGroup = group;
    }

    const metadata = getMetadata(property);

    const description = property.description
      ? property.description.replace(/\r?\n/g, ' ').trim()
      : 'No description provided.';

    const sensitive = isSensitiveProperty(name, property);
    const isRequired = required.has(name);

    lines.push(`# ${description}`);
    lines.push(
      `# Required: ${isRequired ? 'yes' : 'no'}`
    );

    if (sensitive) {
      lines.push('# Sensitive: yes');
      lines.push('# Set this value through a secure secret manager.');
    }

    if (metadata.format) {
      lines.push(`# Format: ${metadata.format}`);
    } else if (property.format) {
      lines.push(`# Format: ${property.format}`);
    }

    if (Array.isArray(property.enum)) {
      lines.push(
        `# Allowed values: ${property.enum.map(String).join(', ')}`
      );
    }

    if (property.deprecated === true) {
      lines.push('# DEPRECATED: Do not use for new deployments.');
    }

    const value = getSafeTemplateValue(name, property);

    lines.push(`${name}=${value}`);
    lines.push('');
  }

  return `${lines.join('\n').trimEnd()}\n`;
}

// =============================================================================
// EXISTING TEMPLATE ANALYSIS
// =============================================================================

export function analyzeEnvironmentTemplate(
  templateContent,
  schema
) {
  const lines = templateContent.split(/\r?\n/);

  const declarations = new Map();
  const issues = [];

  for (
    let index = 0;
    index < lines.length;
    index += 1
  ) {
    const line = lines[index].trim();

    if (
      line.length === 0 ||
      line.startsWith('#')
    ) {
      continue;
    }

    const normalized = line.startsWith('export ')
      ? line.slice(7).trim()
      : line;

    const separator = normalized.indexOf('=');

    if (separator <= 0) {
      issues.push({
        code: 'MALFORMED_TEMPLATE_LINE',
        line: index + 1
      });

      continue;
    }

    const name = normalized
      .slice(0, separator)
      .trim();

    if (!VARIABLE_NAME_PATTERN.test(name)) {
      issues.push({
        code: 'INVALID_TEMPLATE_VARIABLE',
        line: index + 1
      });

      continue;
    }

    if (declarations.has(name)) {
      issues.push({
        code: 'DUPLICATE_TEMPLATE_VARIABLE',
        variable: name,
        line: index + 1,
        firstLine: declarations.get(name)
      });

      continue;
    }

    declarations.set(name, index + 1);
  }

  const schemaNames = new Set(
    Object.keys(schema.properties)
  );

  const templateNames = new Set(
    declarations.keys()
  );

  const missing = [...schemaNames].filter(
    (name) => !templateNames.has(name)
  );

  const obsolete = [...templateNames].filter(
    (name) => !schemaNames.has(name)
  );

  const required = new Set(schema.required || []);

  const missingRequired = missing.filter(
    (name) => required.has(name)
  );

  return {
    valid: issues.length === 0 &&
      missing.length === 0 &&
      obsolete.length === 0,
    templateVariableCount: templateNames.size,
    schemaVariableCount: schemaNames.size,
    missing,
    obsolete,
    missingRequired,
    issues
  };
}

// =============================================================================
// DIRECTORY SAFETY
// =============================================================================

async function ensureSafeDirectory(root, directory) {
  if (!isInsideDirectory(root, directory)) {
    throw new EnvironmentSchemaSyncError(
      'Output directory is outside the project root.',
      { code: 'OUTPUT_PATH_OUTSIDE_PROJECT' }
    );
  }

  const relative = path.relative(root, directory);

  let current = root;

  for (const segment of relative
    ? relative.split(path.sep)
    : []) {
    current = path.join(current, segment);

    try {
      const stats = await lstat(current);

      if (
        stats.isSymbolicLink() ||
        !stats.isDirectory()
      ) {
        throw new EnvironmentSchemaSyncError(
          'Unsafe output directory component.',
          { code: 'UNSAFE_OUTPUT_DIRECTORY' }
        );
      }
    } catch (cause) {
      if (cause.code !== 'ENOENT') {
        throw cause;
      }

      await mkdir(current, {
        mode: 0o700
      });

      await chmod(current, 0o700);
    }
  }
}

// =============================================================================
// BACKUP
// =============================================================================

async function createTemplateBackup(
  root,
  templatePath,
  backupDirectory
) {
  await ensureSafeDirectory(
    root,
    backupDirectory
  );

  const basename = path.basename(templatePath);

  const backupFilename =
    `${basename}.${timestamp()}.${crypto.randomUUID()}.bak`;

  const backupPath = path.join(
    backupDirectory,
    backupFilename
  );

  const sourceStats = await lstat(templatePath);

  if (
    sourceStats.isSymbolicLink() ||
    !sourceStats.isFile()
  ) {
    throw new EnvironmentSchemaSyncError(
      'Template is not a safe regular file.',
      { code: 'UNSAFE_TEMPLATE_FILE' }
    );
  }

  await copyFile(
    templatePath,
    backupPath,
    constants.COPYFILE_EXCL
  );

  await chmod(backupPath, 0o600);

  return backupPath;
}

// =============================================================================
// ATOMIC WRITING
// =============================================================================

async function writeAtomically(
  root,
  destinationPath,
  content,
  mode = 0o600
) {
  if (!isInsideDirectory(root, destinationPath)) {
    throw new EnvironmentSchemaSyncError(
      'Write destination is outside project root.',
      { code: 'PATH_TRAVERSAL_BLOCKED' }
    );
  }

  const directory = path.dirname(destinationPath);

  await ensureSafeDirectory(root, directory);

  const temporaryPath = path.join(
    directory,
    `.${path.basename(destinationPath)}.${crypto.randomUUID()}.tmp`
  );

  let handle;

  try {
    handle = await open(
      temporaryPath,
      'wx',
      mode
    );

    await handle.writeFile(content, 'utf8');
    await handle.sync();
    await handle.chmod(mode);

    await handle.close();
    handle = null;

    await rename(
      temporaryPath,
      destinationPath
    );

    return destinationPath;
  } catch (cause) {
    await handle?.close().catch(() => {});
    await unlink(temporaryPath).catch(() => {});

    throw new EnvironmentSchemaSyncError(
      'Atomic file write failed.',
      {
        code: 'ATOMIC_WRITE_FAILED',
        cause
      }
    );
  }
}

// =============================================================================
// REPORT GENERATION
// =============================================================================

function createSyncReport({
  schemaPath,
  templatePath,
  schema,
  validation,
  templateAnalysis,
  generatedTemplate,
  existingTemplate,
  writeMode,
  backup
}) {
  const generatedHash = sha256(generatedTemplate);

  const existingHash = existingTemplate
    ? sha256(existingTemplate)
    : null;

  const drift =
    !existingTemplate ||
    existingHash !== generatedHash;

  const status = !validation.valid
    ? 'invalid_schema'
    : !templateAnalysis
      ? 'template_missing'
      : templateAnalysis.issues.length > 0
        ? 'template_invalid'
        : drift
          ? 'drift_detected'
          : 'synchronized';

  return {
    policy: POLICY,
    reportType: 'environment-schema-sync',
    generatedAt: new Date().toISOString(),
    status,
    mode: writeMode ? 'write' : 'check',
    security: {
      productionEnvironmentFilesRead: false,
      secretValuesRead: false,
      secretValuesGenerated: false,
      secretValuesIncluded: false,
      templateContainsSensitiveDefaults: false
    },
    schema: {
      path: schemaPath,
      id: schema.$id || null,
      version: schema['x-medorbits']?.version || null,
      dialect: schema.$schema || null,
      valid: validation.valid,
      propertyCount: validation.propertyCount,
      requiredCount: validation.requiredCount,
      issues: validation.issues
    },
    template: {
      path: templatePath,
      exists: existingTemplate !== null,
      schemaVariableCount: validation.propertyCount,
      templateVariableCount:
        templateAnalysis?.templateVariableCount ?? 0,
      missing: templateAnalysis?.missing || [],
      obsolete: templateAnalysis?.obsolete || [],
      missingRequired:
        templateAnalysis?.missingRequired || [],
      issues: templateAnalysis?.issues || [],
      existingHash,
      generatedHash,
      drift
    },
    synchronization: {
      requested: writeMode,
      completed: false,
      backup: backup
        ? path.basename(backup)
        : null,
      automaticSecretGeneration: false
    }
  };
}

// =============================================================================
// MARKDOWN REPORT
// =============================================================================

function toMarkdown(report) {
  const lines = [
    '# MedOrbits Global -- Environment Schema Synchronization',
    '',
    `- **Policy:** ${report.policy.id}`,
    `- **Version:** ${report.policy.version}`,
    `- **Generated:** ${report.generatedAt}`,
    `- **Status:** ${report.status}`,
    `- **Mode:** ${report.mode}`,
    '',
    '## Security',
    '',
    '- Production environment files read: No',
    '- Secret values read: No',
    '- Secret values generated: No',
    '- Secret values included: No',
    '',
    '## Schema',
    '',
    `- Path: \`${report.schema.path}\``,
    `- Schema ID: ${report.schema.id || 'Not defined'}`,
    `- Schema version: ${report.schema.version || 'Not defined'}`,
    `- Valid: ${report.schema.valid ? 'Yes' : 'No'}`,
    `- Variables: ${report.schema.propertyCount}`,
    `- Required variables: ${report.schema.requiredCount}`,
    '',
    '## Template',
    '',
    `- Path: \`${report.template.path}\``,
    `- Exists: ${report.template.exists ? 'Yes' : 'No'}`,
    `- Template variables: ${report.template.templateVariableCount}`,
    `- Missing variables: ${report.template.missing.length}`,
    `- Obsolete variables: ${report.template.obsolete.length}`,
    `- Drift detected: ${report.template.drift ? 'Yes' : 'No'}`,
    '',
    '## Missing Variables',
    ''
  ];

  lines.push(
    ...(report.template.missing.length
      ? report.template.missing.map((name) => `- \`${name}\``)
      : ['None.'])
  );

  lines.push(
    '',
    '## Obsolete Variables',
    ''
  );

  lines.push(
    ...(report.template.obsolete.length
      ? report.template.obsolete.map((name) => `- \`${name}\``)
      : ['None.'])
  );

  lines.push(
    '',
    '## Schema Issues',
    ''
  );

  lines.push(
    ...(report.schema.issues.length
      ? report.schema.issues.map(
          (issue) => `- **${issue.code}:** ${issue.message || issue.variable || ''}`
        )
      : ['None.'])
  );

  lines.push(
    '',
    '## Template Issues',
    ''
  );

  lines.push(
    ...(report.template.issues.length
      ? report.template.issues.map(
          (issue) => `- **${issue.code}:** line ${issue.line ?? 'unknown'}`
        )
      : ['None.'])
  );

  lines.push(
    '',
    '## Synchronization',
    '',
    `- Requested: ${report.synchronization.requested ? 'Yes' : 'No'}`,
    `- Completed: ${report.synchronization.completed ? 'Yes' : 'No'}`,
    `- Backup: ${report.synchronization.backup || 'Not created'}`,
    '',
    'Sensitive variables are intentionally left blank in the generated template.',
    ''
  );

  return lines.join('\n');
}

// =============================================================================
// SYNCHRONIZATION ENGINE
// =============================================================================

export async function synchronizeEnvironmentSchema(
  options = {}
) {
  const projectRoot = path.resolve(
    options.root || DEFAULT_PROJECT_ROOT
  );

  let root;

  try {
    root = await realpath(projectRoot);
  } catch (cause) {
    throw new EnvironmentSchemaSyncError(
      'Project root could not be resolved.',
      {
        code: 'PROJECT_ROOT_NOT_FOUND',
        cause
      }
    );
  }

  const schemaRelativePath = options.schema ||
    DEFAULT_SCHEMA_PATH;

  const templateRelativePath = options.template ||
    DEFAULT_TEMPLATE_PATH;

  assertRelativePath(schemaRelativePath, 'Schema');
  assertRelativePath(templateRelativePath, 'Template');

  const schemaPath = path.resolve(
    root,
    schemaRelativePath
  );

  const templatePath = path.resolve(
    root,
    templateRelativePath
  );

  if (
    !isInsideDirectory(root, schemaPath) ||
    !isInsideDirectory(root, templatePath)
  ) {
    throw new EnvironmentSchemaSyncError(
      'Schema or template path is outside the project root.',
      { code: 'PATH_TRAVERSAL_BLOCKED' }
    );
  }

  if (schemaPath === templatePath) {
    throw new EnvironmentSchemaSyncError(
      'Schema and template paths must be different.',
      { code: 'IDENTICAL_SOURCE_AND_TARGET' }
    );
  }

  const schemaFile = await readRegularFile(
    root,
    schemaRelativePath,
    LIMITS.schemaBytes
  );

  if (!schemaFile.found) {
    throw new EnvironmentSchemaSyncError(
      `Environment schema not found: ${schemaRelativePath}`,
      { code: 'SCHEMA_NOT_FOUND' }
    );
  }

  const schema = parseJson(
    schemaFile.content,
    'Environment schema'
  );

  const validation = validateEnvironmentSchema(schema);

  if (!validation.valid) {
    throw new EnvironmentSchemaSyncError(
      'Environment schema validation failed.',
      { code: 'INVALID_SCHEMA' }
    );
  }

  const templateFile = await readRegularFile(
    root,
    templateRelativePath,
    LIMITS.templateBytes
  );

  const existingTemplate = templateFile.found
    ? templateFile.content
    : null;

  const generatedTemplate =
    generateEnvironmentTemplate(schema);

  const templateAnalysis = existingTemplate === null
    ? null
    : analyzeEnvironmentTemplate(
        existingTemplate,
        schema
      );

  const writeMode = options.write === true;

  const report = createSyncReport({
    schemaPath: schemaRelativePath,
    templatePath: templateRelativePath,
    schema,
    validation,
    templateAnalysis,
    generatedTemplate,
    existingTemplate,
    writeMode,
    backup: null
  });

  let backup = null;

  if (
    writeMode &&
    (
      existingTemplate === null ||
      existingTemplate !== generatedTemplate
    )
  ) {
    const backupDirectory = path.resolve(
      root,
      options.backupDirectory || DEFAULT_BACKUP_DIRECTORY
    );

    if (!isInsideDirectory(root, backupDirectory)) {
      throw new EnvironmentSchemaSyncError(
        'Backup directory is outside the project root.',
        { code: 'BACKUP_PATH_OUTSIDE_PROJECT' }
      );
    }

    if (existingTemplate !== null) {
      backup = await createTemplateBackup(
        root,
        templatePath,
        backupDirectory
      );
    }

    await writeAtomically(
      root,
      templatePath,
      generatedTemplate,
      0o600
    );

    report.synchronization.completed = true;
    report.synchronization.backup = backup
      ? path.basename(backup)
      : null;

    report.status = 'synchronized';
  } else if (writeMode) {
    report.synchronization.completed = true;
    report.status = 'synchronized';
  }

  const outputDirectory = path.resolve(
    root,
    options.reportDirectory || DEFAULT_REPORT_DIRECTORY
  );

  if (!isInsideDirectory(root, outputDirectory)) {
    throw new EnvironmentSchemaSyncError(
      'Report directory is outside the project root.',
      { code: 'REPORT_PATH_OUTSIDE_PROJECT' }
    );
  }

  const markdown = toMarkdown(report);

  if (options.writeReport !== false) {
    const reportTimestamp = timestamp();

    const jsonFilename =
      `environment-schema-sync-${reportTimestamp}.json`;

    const markdownFilename =
      `environment-schema-sync-${reportTimestamp}.md`;

    const jsonPath = path.join(
      outputDirectory,
      jsonFilename
    );

    const markdownPath = path.join(
      outputDirectory,
      markdownFilename
    );

    await writeAtomically(
      root,
      jsonPath,
      `${JSON.stringify(report, null, 2)}\n`,
      0o600
    );

    await writeAtomically(
      root,
      markdownPath,
      markdown,
      0o600
    );

    report.artifacts = {
      json: path.relative(root, jsonPath),
      markdown: path.relative(root, markdownPath)
    };
  }

  return {
    report,
    generatedTemplate,
    markdown
  };
}

// =============================================================================
// CLI ARGUMENTS
// =============================================================================

function parseArguments(args) {
  const options = {
    root: DEFAULT_PROJECT_ROOT,
    schema: DEFAULT_SCHEMA_PATH,
    template: DEFAULT_TEMPLATE_PATH,
    reportDirectory: DEFAULT_REPORT_DIRECTORY,
    backupDirectory: DEFAULT_BACKUP_DIRECTORY,
    write: false,
    writeReport: true,
    strict: false
  };

  for (
    let index = 0;
    index < args.length;
    index += 1
  ) {
    const argument = args[index];

    if (argument === '--write') {
      options.write = true;
      continue;
    }

    if (argument === '--check') {
      options.write = false;
      continue;
    }

    if (argument === '--strict') {
      options.strict = true;
      continue;
    }

    if (argument === '--no-report') {
      options.writeReport = false;
      continue;
    }

    if (
      argument === '--root' ||
      argument === '--schema' ||
      argument === '--template' ||
      argument === '--report-directory' ||
      argument === '--backup-directory'
    ) {
      const value = args[index + 1];

      if (!value || value.startsWith('--')) {
        throw new EnvironmentSchemaSyncError(
          `Missing value for ${argument}.`,
          { code: 'INVALID_ARGUMENT' }
        );
      }

      const key = {
        '--root': 'root',
        '--schema': 'schema',
        '--template': 'template',
        '--report-directory': 'reportDirectory',
        '--backup-directory': 'backupDirectory'
      }[argument];

      options[key] = value;
      index += 1;
      continue;
    }

    if (
      argument === '--help' ||
      argument === '-h'
    ) {
      options.help = true;
      continue;
    }

    throw new EnvironmentSchemaSyncError(
      `Unsupported argument: ${argument}`,
      { code: 'INVALID_ARGUMENT' }
    );
  }

  return options;
}

function printHelp() {
  process.stdout.write(`
MedOrbits Environment Schema Synchronization

Usage:
  node tools/environment/environment-schema-sync.js [options]

Options:
  --root <directory>             Project root.
  --schema <file>                Canonical JSON Schema.
  --template <file>              Environment template.
  --report-directory <directory> Report output directory.
  --backup-directory <directory> Backup directory.
  --check                        Check drift without modifying template.
  --write                        Synchronize template with backup.
  --strict                       Fail if schema/template drift exists.
  --no-report                    Do not write synchronization reports.
  --help                         Show this help.

Default paths:
  config/environment.schema.json
  .env.example
  reports/environment/schema-sync/

Security:
  Production .env files are never read.
  Sensitive values are never generated or copied.
`);
}

// =============================================================================
// EXECUTION
// =============================================================================

async function main() {
  try {
    const options = parseArguments(
      process.argv.slice(2)
    );

    if (options.help) {
      printHelp();
      return;
    }

    logInfo(`Policy: ${POLICY.id}`);
    logInfo(`Mode: ${options.write ? 'write' : 'check'}`);

    const { report } =
      await synchronizeEnvironmentSchema(options);

    logInfo(`Status: ${report.status}`);
    logInfo(`Schema variables: ${report.schema.propertyCount}`);
    logInfo(`Required variables: ${report.schema.requiredCount}`);
    logInfo(`Template exists: ${report.template.exists}`);
    logInfo(`Missing variables: ${report.template.missing.length}`);
    logInfo(`Obsolete variables: ${report.template.obsolete.length}`);
    logInfo(`Drift detected: ${report.template.drift}`);

    if (report.synchronization.backup) {
      logInfo(
        `Backup created: ${report.synchronization.backup}`
      );
    }

    if (report.artifacts) {
      logInfo(`JSON report: ${report.artifacts.json}`);
      logInfo(`Markdown report: ${report.artifacts.markdown}`);
    }

    if (
      options.strict &&
      report.status !== 'synchronized'
    ) {
      logError(
        'Strict schema synchronization check failed.'
      );

      process.exitCode = 1;
    }
  } catch (cause) {
    const message =
      cause instanceof EnvironmentSchemaSyncError
        ? cause.message
        : 'Unexpected environment schema synchronization failure.';

    logError(message);
    process.exitCode = 1;
  }
}

// =============================================================================
// DIRECT EXECUTION
// =============================================================================

const isDirectExecution =
  process.argv[1] &&
  path.resolve(process.argv[1]) ===
    fileURLToPath(import.meta.url);

if (isDirectExecution) {
  await main();
}
