
/**
 * =============================================================================
 * MEDORBITS GLOBAL | ENVIRONMENT CONFIGURATION VALIDATOR
 * =============================================================================
 *
 * File:
 *   /tools/environment/environment-validator.js
 *
 * Policy:
 *   MO-ENVIRONMENT-VALIDATOR-001
 *
 * Version:
 *   1.0.0
 *
 * Runtime:
 *   Node.js >=22.19.0
 *
 * PURPOSE
 *   - Validate environment variables against a canonical JSON Schema.
 *   - Integrate with environment-reader.js.
 *   - Validate required and optional configuration.
 *   - Validate string, number, integer and boolean values.
 *   - Validate enums, patterns and numeric boundaries.
 *   - Validate supported standard formats.
 *   - Apply production-specific security checks.
 *   - Detect unresolved variable references and placeholders.
 *   - Detect undeclared variables in environment files.
 *   - Generate sanitized JSON and Markdown reports.
 *   - Support strict CI and application startup validation.
 *
 * DEFAULT PATHS
 *   config/environment.schema.json
 *   reports/environment/validation/
 *
 * CONFIGURATION PRECEDENCE
 *   1. Existing process.env values.
 *   2. Environment files discovered by environment-reader.js.
 *
 * SECURITY
 *   - Never prints environment variable values.
 *   - Never writes secret values to reports.
 *   - Does not modify process.env.
 *   - Does not generate credentials.
 *   - Does not modify configuration files.
 *   - Does not execute environment configuration.
 *
 * =============================================================================
 */

import {
  constants
} from 'node:fs';

import {
  lstat,
  open,
  realpath,
  mkdir,
  rename,
  unlink,
  chmod
} from 'node:fs/promises';

import path from 'node:path';
import process from 'node:process';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import {
  readEnvironment
} from './environment-reader.js';

// =============================================================================
// POLICY
// =============================================================================

const POLICY = Object.freeze({
  id: 'MO-ENVIRONMENT-VALIDATOR-001',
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

const DEFAULT_REPORT_DIRECTORY =
  'reports/environment/validation';

// =============================================================================
// LIMITS
// =============================================================================

const LIMITS = Object.freeze({
  schemaBytes: 2 * 1024 * 1024,
  maxProperties: 1000,
  maxIssues: 5000,
  maxValueLength: 1024 * 1024,
  maxPatternLength: 512,
  maxRegexExecutionInput: 100000
});

// =============================================================================
// VARIABLE CLASSIFICATION
// =============================================================================

const VARIABLE_NAME_PATTERN =
  /^[A-Za-z_][A-Za-z0-9_]*$/;

const SENSITIVE_NAME_PATTERN =
  /(?:SECRET|PASSWORD|PASSWD|TOKEN|PRIVATE|API_KEY|ACCESS_KEY|CREDENTIAL|DATABASE_URL|CONNECTION_STRING|AUTH|DSN|SIGNING_KEY|ENCRYPTION_KEY)/i;

const PLACEHOLDER_PATTERN =
  /^(?:change[-_ ]?me|replace[-_ ]?me|your[-_ ].*|example|placeholder|todo|xxx+|<.*>|\$\{.*\}|insert[-_ ].*|enter[-_ ].*)$/i;

const UNRESOLVED_REFERENCE_PATTERN =
  /\$\{[^}]+\}|\$[A-Z_][A-Z0-9_]*/;

const ALLOWED_TYPES = new Set([
  'string',
  'number',
  'integer',
  'boolean'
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

export class EnvironmentValidationError extends Error {
  constructor(message, options = {}) {
    super(message, options);

    this.name = 'EnvironmentValidationError';
    this.code = options.code || 'ENVIRONMENT_VALIDATION_ERROR';
  }
}

// =============================================================================
// LOGGING
// =============================================================================

function logInfo(message) {
  process.stdout.write(
    `[ENV-VALIDATOR] INFO: ${message}\n`
  );
}

function logWarning(message) {
  process.stderr.write(
    `[ENV-VALIDATOR] WARNING: ${message}\n`
  );
}

function logError(message) {
  process.stderr.write(
    `[ENV-VALIDATOR] ERROR: ${message}\n`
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

function createTimestamp() {
  return new Date()
    .toISOString()
    .replace(/[:.]/g, '-');
}

function sha256(content) {
  return crypto
    .createHash('sha256')
    .update(content)
    .digest('hex');
}

function isSensitiveVariable(name, property = {}) {
  const metadata = property['x-medorbits'] || {};

  return (
    SENSITIVE_NAME_PATTERN.test(name) ||
    metadata.sensitive === true ||
    ['secret', 'password', 'token', 'api-key', 'private-key', 'credential']
      .includes(metadata.format)
  );
}

function normalizeProfile(profile) {
  const selected =
    profile ||
    process.env.NODE_ENV ||
    'development';

  if (!ALLOWED_PROFILES.has(selected)) {
    throw new EnvironmentValidationError(
      'Unsupported environment profile.',
      { code: 'INVALID_PROFILE' }
    );
  }

  return selected;
}

// =============================================================================
// SAFE FILE READING
// =============================================================================

async function readRegularFile(
  root,
  relativePath,
  maximumBytes
) {
  const absolutePath = path.resolve(
    root,
    relativePath
  );

  if (!isInsideDirectory(root, absolutePath)) {
    throw new EnvironmentValidationError(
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
        content: null
      };
    }

    throw new EnvironmentValidationError(
      'Unable to inspect configuration file.',
      {
        code: 'FILE_STAT_FAILED',
        cause
      }
    );
  }

  if (initialStats.isSymbolicLink()) {
    throw new EnvironmentValidationError(
      'Symbolic-link configuration files are not permitted.',
      { code: 'SYMLINK_BLOCKED' }
    );
  }

  if (!initialStats.isFile()) {
    throw new EnvironmentValidationError(
      'Configuration path is not a regular file.',
      { code: 'INVALID_FILE_TYPE' }
    );
  }

  if (initialStats.size > maximumBytes) {
    throw new EnvironmentValidationError(
      'Configuration file exceeds the permitted size.',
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
      throw new EnvironmentValidationError(
        'Configuration file failed secure-read validation.',
        { code: 'FILE_VALIDATION_FAILED' }
      );
    }

    const buffer = await handle.readFile();

    if (buffer.length > maximumBytes) {
      throw new EnvironmentValidationError(
        'Configuration file exceeds the permitted size.',
        { code: 'FILE_SIZE_LIMIT_EXCEEDED' }
      );
    }

    return {
      found: true,
      content: buffer.toString('utf8').replace(/^\uFEFF/, ''),
      sizeBytes: buffer.length,
      hash: sha256(buffer)
    };
  } catch (cause) {
    if (cause instanceof EnvironmentValidationError) {
      throw cause;
    }

    throw new EnvironmentValidationError(
      'Unable to read configuration file.',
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
// SCHEMA LOADING
// =============================================================================

function parseJson(content) {
  try {
    return JSON.parse(content);
  } catch (cause) {
    throw new EnvironmentValidationError(
      'Environment schema contains invalid JSON.',
      {
        code: 'INVALID_SCHEMA_JSON',
        cause
      }
    );
  }
}

function validateSchemaStructure(schema) {
  const issues = [];

  if (
    !schema ||
    typeof schema !== 'object' ||
    Array.isArray(schema)
  ) {
    return [{
      code: 'INVALID_SCHEMA_ROOT',
      severity: 'error'
    }];
  }

  if (schema.$schema !== POLICY.schemaDialect) {
    issues.push({
      code: 'UNSUPPORTED_SCHEMA_DIALECT',
      severity: 'error'
    });
  }

  if (schema.type !== 'object') {
    issues.push({
      code: 'INVALID_ROOT_TYPE',
      severity: 'error'
    });
  }

  if (
    !schema.properties ||
    typeof schema.properties !== 'object' ||
    Array.isArray(schema.properties)
  ) {
    issues.push({
      code: 'MISSING_SCHEMA_PROPERTIES',
      severity: 'error'
    });

    return issues;
  }

  const propertyNames = Object.keys(schema.properties);

  if (propertyNames.length > LIMITS.maxProperties) {
    issues.push({
      code: 'SCHEMA_PROPERTY_LIMIT_EXCEEDED',
      severity: 'error'
    });
  }

  if (
    schema.required !== undefined &&
    !Array.isArray(schema.required)
  ) {
    issues.push({
      code: 'INVALID_REQUIRED_ARRAY',
      severity: 'error'
    });
  }

  const required = Array.isArray(schema.required)
    ? schema.required
    : [];

  for (const name of required) {
    if (
      typeof name !== 'string' ||
      !Object.prototype.hasOwnProperty.call(
        schema.properties,
        name
      )
    ) {
      issues.push({
        code: 'UNKNOWN_REQUIRED_PROPERTY',
        severity: 'error',
        variable: typeof name === 'string' ? name : null
      });
    }
  }

  for (const [name, property] of Object.entries(schema.properties)) {
    if (!VARIABLE_NAME_PATTERN.test(name)) {
      issues.push({
        code: 'INVALID_SCHEMA_VARIABLE_NAME',
        severity: 'error',
        variable: name
      });
    }

    if (
      !property ||
      typeof property !== 'object' ||
      Array.isArray(property)
    ) {
      issues.push({
        code: 'INVALID_SCHEMA_PROPERTY',
        severity: 'error',
        variable: name
      });

      continue;
    }

    const types = Array.isArray(property.type)
      ? property.type
      : [property.type];

    if (
      types.length === 0 ||
      types.some((type) => !ALLOWED_TYPES.has(type))
    ) {
      issues.push({
        code: 'UNSUPPORTED_PROPERTY_TYPE',
        severity: 'error',
        variable: name
      });
    }

    if (
      property.enum !== undefined &&
      (
        !Array.isArray(property.enum) ||
        property.enum.length === 0
      )
    ) {
      issues.push({
        code: 'INVALID_ENUM_DEFINITION',
        severity: 'error',
        variable: name
      });
    }

    if (
      property.pattern !== undefined &&
      (
        typeof property.pattern !== 'string' ||
        property.pattern.length > LIMITS.maxPatternLength
      )
    ) {
      issues.push({
        code: 'INVALID_PATTERN_DEFINITION',
        severity: 'error',
        variable: name
      });
    }

    if (
      property.minLength !== undefined &&
      (
        !Number.isInteger(property.minLength) ||
        property.minLength < 0
      )
    ) {
      issues.push({
        code: 'INVALID_MIN_LENGTH',
        severity: 'error',
        variable: name
      });
    }

    if (
      property.maxLength !== undefined &&
      (
        !Number.isInteger(property.maxLength) ||
        property.maxLength < 0
      )
    ) {
      issues.push({
        code: 'INVALID_MAX_LENGTH',
        severity: 'error',
        variable: name
      });
    }

    if (
      property.minimum !== undefined &&
      typeof property.minimum !== 'number'
    ) {
      issues.push({
        code: 'INVALID_MINIMUM',
        severity: 'error',
        variable: name
      });
    }

    if (
      property.maximum !== undefined &&
      typeof property.maximum !== 'number'
    ) {
      issues.push({
        code: 'INVALID_MAXIMUM',
        severity: 'error',
        variable: name
      });
    }

    if (
      property.minimum !== undefined &&
      property.maximum !== undefined &&
      property.minimum > property.maximum
    ) {
      issues.push({
        code: 'INVALID_NUMERIC_BOUNDARIES',
        severity: 'error',
        variable: name
      });
    }

    if (
      property.minLength !== undefined &&
      property.maxLength !== undefined &&
      property.minLength > property.maxLength
    ) {
      issues.push({
        code: 'INVALID_LENGTH_BOUNDARIES',
        severity: 'error',
        variable: name
      });
    }
  }

  return issues;
}

// =============================================================================
// VALUE CONVERSION
// =============================================================================

function convertValue(rawValue, expectedTypes) {
  const value = String(rawValue);

  const types = Array.isArray(expectedTypes)
    ? expectedTypes
    : [expectedTypes];

  const conversions = [];

  if (types.includes('string')) {
    conversions.push({
      type: 'string',
      value
    });
  }

  if (types.includes('number')) {
    const number = Number(value);

    if (
      value.trim() !== '' &&
      Number.isFinite(number)
    ) {
      conversions.push({
        type: 'number',
        value: number
      });
    }
  }

  if (types.includes('integer')) {
    const number = Number(value);

    if (
      value.trim() !== '' &&
      Number.isSafeInteger(number)
    ) {
      conversions.push({
        type: 'integer',
        value: number
      });
    }
  }

  if (types.includes('boolean')) {
    const normalized = value.trim().toLowerCase();

    if (['true', '1', 'yes', 'on'].includes(normalized)) {
      conversions.push({
        type: 'boolean',
        value: true
      });
    } else if (
      ['false', '0', 'no', 'off'].includes(normalized)
    ) {
      conversions.push({
        type: 'boolean',
        value: false
      });
    }
  }

  return conversions;
}

// =============================================================================
// FORMAT VALIDATION
// =============================================================================

function validateFormat(format, value) {
  switch (format) {
    case undefined:
      return true;

    case 'email':
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

    case 'uri':
    case 'url': {
      try {
        const parsed = new URL(value);

        if (format === 'url') {
          return ['http:', 'https:'].includes(parsed.protocol);
        }

        return Boolean(parsed.protocol);
      } catch {
        return false;
      }
    }

    case 'hostname':
      return (
        value.length <= 253 &&
        /^(?=.{1,253}$)(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)(?:\.(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?))*$/.test(value)
      );

    case 'ipv4': {
      const parts = value.split('.');

      return (
        parts.length === 4 &&
        parts.every((part) => {
          if (!/^\d{1,3}$/.test(part)) {
            return false;
          }

          const number = Number(part);

          return number >= 0 && number <= 255;
        })
      );
    }

    case 'uuid':
      return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

    case 'date':
      return (
        /^\d{4}-\d{2}-\d{2}$/.test(value) &&
        !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) &&
        new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value
      );

    case 'date-time':
      return (
        /^\d{4}-\d{2}-\d{2}T/.test(value) &&
        !Number.isNaN(Date.parse(value))
      );

    default:
      return null;
  }
}

// =============================================================================
// VALUE VALIDATION
// =============================================================================

function validateVariable(name, rawValue, property, profile) {
  const issues = [];

  const sensitive = isSensitiveVariable(name, property);
  const value = String(rawValue);
  const types = Array.isArray(property.type)
    ? property.type
    : [property.type];

  if (value.length > LIMITS.maxValueLength) {
    return [{
      code: 'VALUE_SIZE_LIMIT_EXCEEDED',
      severity: 'error',
      variable: name,
      sensitive
    }];
  }

  if (value.trim() === '') {
    if (sensitive) {
      issues.push({
        code: 'EMPTY_SENSITIVE_VARIABLE',
        severity: 'error',
        variable: name,
        sensitive
      });
    }

    if (types.includes('string') && property.minLength > 0) {
      issues.push({
        code: 'MINIMUM_LENGTH_NOT_MET',
        severity: 'error',
        variable: name,
        sensitive
      });
    }

    return issues;
  }

  if (UNRESOLVED_REFERENCE_PATTERN.test(value)) {
    issues.push({
      code: 'UNRESOLVED_VARIABLE_REFERENCE',
      severity: 'error',
      variable: name,
      sensitive
    });
  }

  if (
    sensitive &&
    PLACEHOLDER_PATTERN.test(value.trim())
  ) {
    issues.push({
      code: 'PLACEHOLDER_SECRET',
      severity: 'error',
      variable: name,
      sensitive
    });
  }

  const conversions = convertValue(value, types);

  if (conversions.length === 0) {
    issues.push({
      code: 'TYPE_VALIDATION_FAILED',
      severity: 'error',
      variable: name,
      expectedTypes: types,
      sensitive
    });

    return issues;
  }

  const matched = conversions.find((candidate) => {
    if (
      property.enum &&
      !property.enum.some(
        (allowed) =>
          typeof allowed === typeof candidate.value &&
          allowed === candidate.value
      )
    ) {
      return false;
    }

    return true;
  });

  if (!matched) {
    issues.push({
      code: 'ENUM_VALIDATION_FAILED',
      severity: 'error',
      variable: name,
      sensitive
    });
  }

  const converted = matched || conversions[0];

  if (
    converted.type === 'string' &&
    property.minLength !== undefined &&
    converted.value.length < property.minLength
  ) {
    issues.push({
      code: 'MINIMUM_LENGTH_NOT_MET',
      severity: 'error',
      variable: name,
      sensitive
    });
  }

  if (
    converted.type === 'string' &&
    property.maxLength !== undefined &&
    converted.value.length > property.maxLength
  ) {
    issues.push({
      code: 'MAXIMUM_LENGTH_EXCEEDED',
      severity: 'error',
      variable: name,
      sensitive
    });
  }

  if (
    converted.type === 'string' &&
    property.pattern !== undefined
  ) {
    let pattern;

    try {
      pattern = new RegExp(property.pattern);
    } catch {
      issues.push({
        code: 'INVALID_SCHEMA_PATTERN',
        severity: 'error',
        variable: name
      });

      return issues;
    }

    if (!pattern.test(converted.value)) {
      issues.push({
        code: 'PATTERN_VALIDATION_FAILED',
        severity: 'error',
        variable: name,
        sensitive
      });
    }
  }

  if (
    ['number', 'integer'].includes(converted.type) &&
    property.minimum !== undefined &&
    converted.value < property.minimum
  ) {
    issues.push({
      code: 'MINIMUM_VALUE_NOT_MET',
      severity: 'error',
      variable: name,
      sensitive
    });
  }

  if (
    ['number', 'integer'].includes(converted.type) &&
    property.maximum !== undefined &&
    converted.value > property.maximum
  ) {
    issues.push({
      code: 'MAXIMUM_VALUE_EXCEEDED',
      severity: 'error',
      variable: name,
      sensitive
    });
  }

  if (property.format !== undefined) {
    const formatResult = validateFormat(
      property.format,
      value
    );

    if (formatResult === null) {
      issues.push({
        code: 'UNSUPPORTED_FORMAT',
        severity: 'error',
        variable: name,
        format: property.format
      });
    } else if (!formatResult) {
      issues.push({
        code: 'FORMAT_VALIDATION_FAILED',
        severity: 'error',
        variable: name,
        format: property.format,
        sensitive
      });
    }
  }

  if (profile === 'production') {
    if (
      name === 'NODE_ENV' &&
      value !== 'production'
    ) {
      issues.push({
        code: 'NODE_ENV_NOT_PRODUCTION',
        severity: 'error',
        variable: name
      });
    }

    if (
      name === 'DEBUG' &&
      ['true', '1', 'yes', 'on'].includes(
        value.trim().toLowerCase()
      )
    ) {
      issues.push({
        code: 'DEBUG_ENABLED_IN_PRODUCTION',
        severity: 'error',
        variable: name
      });
    }

    if (
      name === 'CORS_ORIGINS' &&
      value.trim() === '*'
    ) {
      issues.push({
        code: 'WILDCARD_CORS_IN_PRODUCTION',
        severity: 'error',
        variable: name
      });
    }

    if (
      name === 'DATABASE_URL' &&
      !/^postgres(?:ql)?:\/\//i.test(value)
    ) {
      issues.push({
        code: 'DATABASE_PROTOCOL_NOT_POSTGRESQL',
        severity: 'error',
        variable: name,
        sensitive: true
      });
    }
  }

  return issues;
}

// =============================================================================
// FULL ENVIRONMENT VALIDATION
// =============================================================================

export function validateEnvironmentValues({
  schema,
  values,
  profile,
  declaredNames = []
}) {
  const issues = [];

  const properties = schema.properties || {};
  const required = Array.isArray(schema.required)
    ? schema.required
    : [];

  const declaredSet = new Set(declaredNames);

  for (const name of required) {
    const value = values[name];

    if (
      value === undefined ||
      value === null ||
      String(value).trim() === ''
    ) {
      issues.push({
        code: 'REQUIRED_VARIABLE_MISSING',
        severity: 'error',
        variable: name,
        sensitive: isSensitiveVariable(
          name,
          properties[name] || {}
        )
      });
    }
  }

  for (const [name, property] of Object.entries(properties)) {
    const value = values[name];

    if (value === undefined || value === null) {
      continue;
    }

    issues.push(
      ...validateVariable(
        name,
        value,
        property,
        profile
      )
    );
  }

  for (const name of declaredSet) {
    if (
      !Object.prototype.hasOwnProperty.call(properties, name)
    ) {
      issues.push({
        code: 'UNDECLARED_ENVIRONMENT_VARIABLE',
        severity: 'warning',
        variable: name,
        sensitive: isSensitiveVariable(name)
      });
    }
  }

  if (issues.length > LIMITS.maxIssues) {
    throw new EnvironmentValidationError(
      'Validation issue limit exceeded.',
      { code: 'ISSUE_LIMIT_EXCEEDED' }
    );
  }

  return {
    valid: !issues.some(
      (issue) => issue.severity === 'error'
    ),
    totalIssues: issues.length,
    errors: issues.filter(
      (issue) => issue.severity === 'error'
    ).length,
    warnings: issues.filter(
      (issue) => issue.severity === 'warning'
    ).length,
    issues
  };
}

// =============================================================================
// REPORT CREATION
// =============================================================================

function createValidationReport({
  profile,
  schemaPath,
  schema,
  schemaHash,
  schemaIssues,
  validation,
  environmentFiles
}) {
  const valid = schemaIssues.length === 0 &&
    validation.valid;

  return {
    policy: POLICY,
    reportType: 'environment-validation',
    generatedAt: new Date().toISOString(),
    status: valid ? 'valid' : 'invalid',
    valid,
    security: {
      secretValuesIncluded: false,
      credentialsLogged: false,
      environmentModified: false,
      configurationFilesModified: false
    },
    profile,
    schema: {
      path: schemaPath,
      id: schema.$id || null,
      version: schema['x-medorbits']?.version || null,
      dialect: schema.$schema || null,
      sha256: schemaHash,
      propertyCount: Object.keys(schema.properties || {}).length,
      requiredCount: Array.isArray(schema.required)
        ? schema.required.length
        : 0,
      issues: schemaIssues
    },
    environment: {
      filesRead: environmentFiles,
      valuesValidated: true,
      valuesIncludedInReport: false
    },
    summary: {
      valid,
      errors: schemaIssues.length + validation.errors,
      warnings: validation.warnings,
      variablesWithIssues: new Set(
        validation.issues
          .map((issue) => issue.variable)
          .filter(Boolean)
      ).size
    },
    issues: [
      ...schemaIssues,
      ...validation.issues
    ]
  };
}

// =============================================================================
// MARKDOWN REPORT
// =============================================================================

function markdownEscape(value) {
  return String(value ?? '')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, ' ');
}

function createMarkdownReport(report) {
  const lines = [
    '# MedOrbits Global -- Environment Validation Report',
    '',
    `- **Policy:** ${report.policy.id}`,
    `- **Version:** ${report.policy.version}`,
    `- **Generated:** ${report.generatedAt}`,
    `- **Status:** ${report.status.toUpperCase()}`,
    `- **Profile:** ${report.profile}`,
    '',
    '## Security',
    '',
    '- Secret values included: No',
    '- Credentials logged: No',
    '- Environment modified: No',
    '- Configuration files modified: No',
    '',
    '## Schema',
    '',
    `- Schema ID: ${report.schema.id || 'Not defined'}`,
    `- Schema version: ${report.schema.version || 'Not defined'}`,
    `- Properties: ${report.schema.propertyCount}`,
    `- Required variables: ${report.schema.requiredCount}`,
    `- SHA-256: \`${report.schema.sha256}\``,
    '',
    '## Summary',
    '',
    '| Metric | Count |',
    '|---|---:|',
    `| Errors | ${report.summary.errors} |`,
    `| Warnings | ${report.summary.warnings} |`,
    `| Variables with issues | ${report.summary.variablesWithIssues} |`,
    '',
    '## Validation Findings',
    ''
  ];

  if (report.issues.length === 0) {
    lines.push('No validation findings.');
  } else {
    lines.push(
      '| Code | Severity | Variable | Format / Type |',
      '|---|---|---|---|'
    );

    for (const issue of report.issues) {
      lines.push(
        `| ${markdownEscape(issue.code)} | ${markdownEscape(issue.severity)} | ${markdownEscape(issue.variable || '--')} | ${markdownEscape(issue.format || issue.expectedTypes?.join(', ') || '--')} |`
      );
    }
  }

  lines.push(
    '',
    '## Interpretation',
    '',
    'This report validates the effective configuration against the configured schema. It does not verify whether external services, databases or API credentials are reachable or operational.',
    '',
    'No environment variable values are included.',
    ''
  );

  return lines.join('\n');
}

// =============================================================================
// SECURE REPORT WRITING
// =============================================================================

async function ensureOutputDirectory(root, directory) {
  if (!isInsideDirectory(root, directory)) {
    throw new EnvironmentValidationError(
      'Report directory is outside project root.',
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
        throw new EnvironmentValidationError(
          'Unsafe report directory.',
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

async function writeReport(
  root,
  directory,
  filename,
  content
) {
  await ensureOutputDirectory(root, directory);

  const destination = path.resolve(
    directory,
    filename
  );

  if (!isInsideDirectory(root, destination)) {
    throw new EnvironmentValidationError(
      'Report destination is outside project root.',
      { code: 'PATH_TRAVERSAL_BLOCKED' }
    );
  }

  const temporary = path.join(
    directory,
    `.${filename}.${crypto.randomUUID()}.tmp`
  );

  let handle;

  try {
    handle = await open(
      temporary,
      'wx',
      0o600
    );

    await handle.writeFile(content, 'utf8');
    await handle.sync();
    await handle.close();

    handle = null;

    await rename(temporary, destination);
    await chmod(destination, 0o600);

    return destination;
  } catch (cause) {
    await handle?.close().catch(() => {});
    await unlink(temporary).catch(() => {});

    throw new EnvironmentValidationError(
      'Unable to write validation report.',
      {
        code: 'REPORT_WRITE_FAILED',
        cause
      }
    );
  }
}

// =============================================================================
// MAIN VALIDATION ENGINE
// =============================================================================

export async function validateEnvironment(options = {}) {
  const projectRoot = path.resolve(
    options.root || DEFAULT_PROJECT_ROOT
  );

  let root;

  try {
    root = await realpath(projectRoot);
  } catch (cause) {
    throw new EnvironmentValidationError(
      'Project root could not be resolved.',
      {
        code: 'PROJECT_ROOT_NOT_FOUND',
        cause
      }
    );
  }

  const profile = normalizeProfile(options.profile);

  const schemaRelativePath =
    options.schema || DEFAULT_SCHEMA_PATH;

  const schemaPath = path.resolve(
    root,
    schemaRelativePath
  );

  if (
    path.isAbsolute(schemaRelativePath) ||
    !isInsideDirectory(root, schemaPath)
  ) {
    throw new EnvironmentValidationError(
      'Schema path must remain inside project root.',
      { code: 'SCHEMA_PATH_OUTSIDE_PROJECT' }
    );
  }

  const schemaFile = await readRegularFile(
    root,
    schemaRelativePath,
    LIMITS.schemaBytes
  );

  if (!schemaFile.found) {
    throw new EnvironmentValidationError(
      'Canonical environment schema was not found.',
      { code: 'SCHEMA_NOT_FOUND' }
    );
  }

  const schema = parseJson(schemaFile.content);

  const schemaIssues = validateSchemaStructure(schema);

  if (schemaIssues.length > 0) {
    const invalidSchemaReport = {
      valid: false,
      totalIssues: schemaIssues.length,
      errors: schemaIssues.length,
      warnings: 0,
      issues: []
    };

    const report = createValidationReport({
      profile,
      schemaPath: schemaRelativePath,
      schema,
      schemaHash: schemaFile.hash,
      schemaIssues,
      validation: invalidSchemaReport,
      environmentFiles: []
    });

    return {
      report,
      markdown: createMarkdownReport(report)
    };
  }

  const environment = await readEnvironment({
    root,
    profile
  });

  // Hosting platform and shell-injected values take precedence
  // over values read from environment files.
  const effectiveValues = Object.create(null);

  for (const [name, value] of Object.entries(environment.values)) {
    effectiveValues[name] = value;
  }

  for (const name of Object.keys(schema.properties)) {
    if (Object.prototype.hasOwnProperty.call(process.env, name)) {
      effectiveValues[name] = process.env[name];
    }
  }

  const declaredNames = environment.variableNames || [];

  const validation = validateEnvironmentValues({
    schema,
    values: effectiveValues,
    profile,
    declaredNames
  });

  const report = createValidationReport({
    profile,
    schemaPath: schemaRelativePath,
    schema,
    schemaHash: schemaFile.hash,
    schemaIssues,
    validation,
    environmentFiles: environment.files.map(
      (file) => file.filename
    )
  });

  const markdown = createMarkdownReport(report);

  if (options.writeReport !== false) {
    const outputDirectory = path.resolve(
      root,
      options.outputDirectory ||
        DEFAULT_REPORT_DIRECTORY
    );

    if (!isInsideDirectory(root, outputDirectory)) {
      throw new EnvironmentValidationError(
        'Report directory is outside project root.',
        { code: 'REPORT_PATH_OUTSIDE_PROJECT' }
      );
    }

    const suffix = createTimestamp();

    const jsonFilename =
      `environment-validation-${suffix}.json`;

    const markdownFilename =
      `environment-validation-${suffix}.md`;

    const jsonPath = await writeReport(
      root,
      outputDirectory,
      jsonFilename,
      `${JSON.stringify(report, null, 2)}\n`
    );

    const markdownPath = await writeReport(
      root,
      outputDirectory,
      markdownFilename,
      markdown
    );

    report.artifacts = {
      json: path.relative(root, jsonPath),
      markdown: path.relative(root, markdownPath)
    };
  }

  return {
    report,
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
    outputDirectory: DEFAULT_REPORT_DIRECTORY,
    profile: null,
    writeReport: true,
    strict: false
  };

  for (
    let index = 0;
    index < args.length;
    index += 1
  ) {
    const argument = args[index];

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
      argument === '--output' ||
      argument === '--profile'
    ) {
      const value = args[index + 1];

      if (!value || value.startsWith('--')) {
        throw new EnvironmentValidationError(
          `Missing value for ${argument}.`,
          { code: 'INVALID_ARGUMENT' }
        );
      }

      const key = {
        '--root': 'root',
        '--schema': 'schema',
        '--output': 'outputDirectory',
        '--profile': 'profile'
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

    throw new EnvironmentValidationError(
      `Unsupported argument: ${argument}`,
      { code: 'INVALID_ARGUMENT' }
    );
  }

  return options;
}

// =============================================================================
// HELP
// =============================================================================

function printHelp() {
  process.stdout.write(`
MedOrbits Environment Configuration Validator

Usage:
  node tools/environment/environment-validator.js [options]

Options:
  --root <directory>    Project root directory.
  --schema <file>       Canonical environment JSON Schema.
  --output <directory>  Validation report directory.
  --profile <name>      development, test, staging, production.
  --strict              Exit non-zero when validation fails.
  --no-report           Do not write JSON or Markdown reports.
  --help                Show help.

Default schema:
  config/environment.schema.json

Security:
  - Secret values are never logged.
  - Secret values are never written to reports.
  - Environment variables are not modified.
  - Configuration files are not modified.
`);
}

// =============================================================================
// DIRECT EXECUTION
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
    logInfo(`Profile: ${options.profile || process.env.NODE_ENV || 'development'}`);

    const { report } = await validateEnvironment(
      options
    );

    logInfo(`Validation status: ${report.status}`);
    logInfo(`Schema variables: ${report.schema.propertyCount}`);
    logInfo(`Required variables: ${report.schema.requiredCount}`);
    logInfo(`Errors: ${report.summary.errors}`);
    logInfo(`Warnings: ${report.summary.warnings}`);

    if (report.artifacts) {
      logInfo(`JSON report: ${report.artifacts.json}`);
      logInfo(`Markdown report: ${report.artifacts.markdown}`);
    }

    if (
      options.strict &&
      !report.valid
    ) {
      logError('Strict environment validation failed.');
      process.exitCode = 1;
    }
  } catch (cause) {
    const message =
      cause instanceof EnvironmentValidationError
        ? cause.message
        : 'Unexpected environment validation failure.';

    logError(message);
    process.exitCode = 1;
  }
}

// =============================================================================
// MODULE EXECUTION
// =============================================================================

const isDirectExecution =
  process.argv[1] &&
  path.resolve(process.argv[1]) ===
    fileURLToPath(import.meta.url);

if (isDirectExecution) {
  await main();
}
