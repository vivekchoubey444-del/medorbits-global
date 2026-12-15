
/**
 * =============================================================================
 * MEDORBITS GLOBAL | ENVIRONMENT AUDIT REPORTER
 * =============================================================================
 *
 * File:
 *   /tools/environment/environment-reporter.js
 *
 * Policy:
 *   MO-ENVIRONMENT-REPORTER-001
 *
 * Version:
 *   1.0.0
 *
 * Runtime:
 *   Node.js >=22.19.0
 *
 * PURPOSE
 *   - Generate centralized environment audit reports.
 *   - Inspect environment configuration files.
 *   - Report missing and duplicate variable declarations.
 *   - Identify empty and placeholder values.
 *   - Evaluate file permissions.
 *   - Record runtime and package metadata.
 *   - Integrate discovery, reader and repair utilities.
 *   - Generate JSON and Markdown reports.
 *   - Support CI strict mode.
 *
 * SECURITY
 *   - Never reports environment variable values.
 *   - Never prints credentials.
 *   - Never modifies environment files.
 *   - Never executes environment configuration.
 *   - Rejects symbolic links.
 *   - Restricts report output to project root.
 *
 * OUTPUT
 *   reports/environment/
 *     environment-audit-<timestamp>.json
 *     environment-audit-<timestamp>.md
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
  readdir,
  realpath,
  unlink
} from 'node:fs/promises';

import path from 'node:path';
import process from 'node:process';
import crypto from 'node:crypto';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

import {
  analyzeEnvironmentContent
} from './environment-repair.js';

// =============================================================================
// POLICY
// =============================================================================

const POLICY = Object.freeze({
  id: 'MO-ENVIRONMENT-REPORTER-001',
  version: '1.0.0',
  runtime: '>=22.19.0'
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

const DEFAULT_REPORT_DIRECTORY = path.resolve(
  DEFAULT_PROJECT_ROOT,
  'reports/environment'
);

// =============================================================================
// LIMITS
// =============================================================================

const LIMITS = Object.freeze({
  maxFiles: 100,
  maxFileBytes: 2 * 1024 * 1024,
  maxTotalBytes: 20 * 1024 * 1024,
  maxLineLength: 64 * 1024
});

// =============================================================================
// ENVIRONMENT POLICY
// =============================================================================

const REQUIRED_VARIABLES = Object.freeze([
  'NODE_ENV',
  'DATABASE_URL',
  'SESSION_SECRET'
]);

const OPTIONAL_VARIABLES = Object.freeze([
  'PORT',
  'HOST',
  'CORS_ORIGINS',
  'AI_API_KEY',
  'AI_API_URL',
  'AI_MODEL',
  'RAZORPAY_KEY_ID',
  'RAZORPAY_KEY_SECRET',
  'RAZORPAY_WEBHOOK_SECRET',
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
  'REDIS_URL',
  'SMTP_HOST',
  'SMTP_USER',
  'SMTP_PASSWORD',
  'SENTRY_DSN'
]);

const SENSITIVE_NAME_PATTERN =
  /(?:SECRET|PASSWORD|PASSWD|TOKEN|PRIVATE|API_KEY|ACCESS_KEY|CREDENTIAL|DATABASE_URL|CONNECTION_STRING|AUTH)/i;

const PLACEHOLDER_PATTERN =
  /^(?:change[-_ ]?me|replace[-_ ]?me|your[-_ ].*|example|placeholder|todo|xxx+|<.*>|\$\{.*\})$/i;

const ENVIRONMENT_FILENAME_PATTERN =
  /^\.env(?:\.[A-Za-z0-9_-]+)*$/;

const EXCLUDED_FILENAMES = new Set([
  '.env.example',
  '.env.sample',
  '.env.template',
  '.env.defaults',
  '.env.dist'
]);

const IGNORED_DIRECTORIES = new Set([
  '.git',
  'node_modules',
  'dist',
  'build',
  'coverage',
  '.next',
  '.nuxt',
  '.output',
  'vendor',
  'reports',
  '.medorbits-backups'
]);

// =============================================================================
// ERRORS
// =============================================================================

export class EnvironmentReporterError extends Error {
  constructor(message, options = {}) {
    super(message, options);

    this.name = 'EnvironmentReporterError';
    this.code = options.code || 'ENVIRONMENT_REPORTER_ERROR';
  }
}

// =============================================================================
// LOGGING
// =============================================================================

function logInfo(message) {
  process.stdout.write(
    `[ENV-REPORTER] INFO: ${message}\n`
  );
}

function logWarning(message) {
  process.stderr.write(
    `[ENV-REPORTER] WARNING: ${message}\n`
  );
}

function logError(message) {
  process.stderr.write(
    `[ENV-REPORTER] ERROR: ${message}\n`
  );
}

// =============================================================================
// UTILITIES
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

function isSensitiveVariable(name) {
  return SENSITIVE_NAME_PATTERN.test(name);
}

function normalizeValueForInspection(value) {
  let normalized = String(value ?? '').trim();

  if (
    normalized.length >= 2 &&
    (
      (normalized.startsWith('"') && normalized.endsWith('"')) ||
      (normalized.startsWith("'") && normalized.endsWith("'")) ||
      (normalized.startsWith('`') && normalized.endsWith('`'))
    )
  ) {
    normalized = normalized.slice(1, -1).trim();
  }

  return normalized;
}

function isPlaceholderValue(value) {
  return PLACEHOLDER_PATTERN.test(
    normalizeValueForInspection(value)
  );
}

// =============================================================================
// RUNTIME INFORMATION
// =============================================================================

function getRuntimeInformation() {
  const nodeVersion = process.versions.node;
  const nodeMajor = Number(nodeVersion.split('.')[0]);

  const npmUserAgent =
    process.env.npm_config_user_agent || '';

  const npmVersionMatch =
    npmUserAgent.match(/npm\/([0-9.]+)/);

  const npmVersion = npmVersionMatch
    ? npmVersionMatch[1]
    : null;

  const supportedNodeMajors = new Set([
    22,
    24,
    26
  ]);

  return {
    node: {
      version: nodeVersion,
      major: nodeMajor,
      supportedByProjectPolicy:
        supportedNodeMajors.has(nodeMajor)
    },
    npm: {
      version: npmVersion,
      minimumVersion: '10.9.0',
      detectedFromProcess: npmVersion !== null
    },
    platform: process.platform,
    architecture: process.arch,
    operatingSystem: os.type(),
    operatingSystemRelease: os.release(),
    timezone: Intl.DateTimeFormat()
      .resolvedOptions()
      .timeZone,
    processMode: process.env.NODE_ENV || 'not_set'
  };
}

// =============================================================================
// PACKAGE METADATA
// =============================================================================

async function readPackageMetadata(root) {
  const packagePath = path.join(
    root,
    'package.json'
  );

  try {
    const stats = await lstat(packagePath);

    if (
      stats.isSymbolicLink() ||
      !stats.isFile()
    ) {
      return {
        available: false,
        reason: 'Package metadata is not a regular file.'
      };
    }

    if (stats.size > 1024 * 1024) {
      return {
        available: false,
        reason: 'Package metadata exceeds the size limit.'
      };
    }

    const handle = await open(
      packagePath,
      constants.O_RDONLY |
        (constants.O_NOFOLLOW || 0)
    );

    try {
      const content = await handle.readFile();
      const parsed = JSON.parse(content.toString('utf8'));

      return {
        available: true,
        name: parsed.name || null,
        version: parsed.version || null,
        private: parsed.private === true,
        type: parsed.type || 'commonjs',
        engines: {
          node: parsed.engines?.node || null,
          npm: parsed.engines?.npm || null
        },
        packageManager: parsed.packageManager || null
      };
    } finally {
      await handle.close();
    }
  } catch {
    return {
      available: false,
      reason: 'Package metadata could not be read or parsed.'
    };
  }
}

// =============================================================================
// ENVIRONMENT FILE DISCOVERY
// =============================================================================

async function discoverEnvironmentFiles(root) {
  const discovered = [];
  const pending = [''];
  let totalVisited = 0;

  while (pending.length > 0) {
    const relativeDirectory = pending.pop();

    const currentDirectory = path.resolve(
      root,
      relativeDirectory
    );

    if (!isInsideDirectory(root, currentDirectory)) {
      continue;
    }

    let entries;

    try {
      entries = await readdir(
        currentDirectory,
        { withFileTypes: true }
      );
    } catch {
      continue;
    }

    for (const entry of entries) {
      totalVisited += 1;

      if (totalVisited > 20000) {
        throw new EnvironmentReporterError(
          'Directory traversal limit exceeded.',
          { code: 'DISCOVERY_LIMIT_EXCEEDED' }
        );
      }

      if (entry.isSymbolicLink()) {
        continue;
      }

      const relativePath = path.join(
        relativeDirectory,
        entry.name
      );

      if (
        entry.isDirectory() &&
        !IGNORED_DIRECTORIES.has(entry.name)
      ) {
        pending.push(relativePath);
        continue;
      }

      if (
        entry.isFile() &&
        ENVIRONMENT_FILENAME_PATTERN.test(entry.name) &&
        !EXCLUDED_FILENAMES.has(entry.name)
      ) {
        discovered.push(relativePath);

        if (discovered.length > LIMITS.maxFiles) {
          throw new EnvironmentReporterError(
            'Environment file count exceeds the permitted limit.',
            { code: 'FILE_COUNT_LIMIT_EXCEEDED' }
          );
        }
      }
    }
  }

  return discovered.sort();
}

// =============================================================================
// SECURE FILE READING
// =============================================================================

async function readEnvironmentFile(root, relativePath) {
  const absolutePath = path.resolve(
    root,
    relativePath
  );

  if (!isInsideDirectory(root, absolutePath)) {
    throw new EnvironmentReporterError(
      'Environment file path is outside the project root.',
      { code: 'PATH_TRAVERSAL_BLOCKED' }
    );
  }

  const initialStats = await lstat(absolutePath);

  if (initialStats.isSymbolicLink()) {
    throw new EnvironmentReporterError(
      'Symbolic-link environment files are not permitted.',
      { code: 'SYMLINK_BLOCKED' }
    );
  }

  if (!initialStats.isFile()) {
    throw new EnvironmentReporterError(
      'Environment path is not a regular file.',
      { code: 'INVALID_FILE_TYPE' }
    );
  }

  if (initialStats.size > LIMITS.maxFileBytes) {
    throw new EnvironmentReporterError(
      'Environment file exceeds the permitted size.',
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

    if (!stats.isFile()) {
      throw new EnvironmentReporterError(
        'Opened path is not a regular file.',
        { code: 'INVALID_FILE_TYPE' }
      );
    }

    if (stats.size > LIMITS.maxFileBytes) {
      throw new EnvironmentReporterError(
        'Environment file exceeds the permitted size.',
        { code: 'FILE_SIZE_LIMIT_EXCEEDED' }
      );
    }

    const buffer = await handle.readFile();

    if (buffer.length > LIMITS.maxFileBytes) {
      throw new EnvironmentReporterError(
        'Environment file exceeds the permitted size.',
        { code: 'FILE_SIZE_LIMIT_EXCEEDED' }
      );
    }

    return {
      content: buffer.toString('utf8').replace(/^\uFEFF/, ''),
      sizeBytes: buffer.length,
      mode: stats.mode & 0o777,
      modifiedAt: stats.mtime.toISOString(),
      hash: sha256(buffer)
    };
  } catch (cause) {
    if (cause instanceof EnvironmentReporterError) {
      throw cause;
    }

    throw new EnvironmentReporterError(
      'Unable to read environment file.',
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
// VARIABLE INVENTORY
// =============================================================================

function buildVariableInventory(fileResults) {
  const inventory = new Map();

  for (const result of fileResults) {
    const contentLines = result.content.split(/\r?\n/);

    for (
      let index = 0;
      index < contentLines.length;
      index += 1
    ) {
      const line = contentLines[index].trim();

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
        continue;
      }

      const name = normalized
        .slice(0, separator)
        .trim();

      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) {
        continue;
      }

      const rawValue = normalized.slice(separator + 1);
      const empty = normalizeValueForInspection(rawValue) === '';
      const placeholder = isPlaceholderValue(rawValue);

      if (!inventory.has(name)) {
        inventory.set(name, {
          name,
          sensitive: isSensitiveVariable(name),
          declaredIn: [],
          totalDeclarations: 0,
          emptyDeclarations: 0,
          placeholderDeclarations: 0
        });
      }

      const item = inventory.get(name);

      item.totalDeclarations += 1;
      item.declaredIn.push({
        file: result.filename,
        line: index + 1
      });

      if (empty) {
        item.emptyDeclarations += 1;
      }

      if (placeholder) {
        item.placeholderDeclarations += 1;
      }
    }
  }

  return [...inventory.values()].map((item) => ({
    ...item,
    duplicate: item.totalDeclarations > 1,
    status:
      item.emptyDeclarations > 0
        ? 'empty'
        : item.placeholderDeclarations > 0
          ? 'placeholder'
          : 'declared'
  }));
}

// =============================================================================
// REQUIRED VARIABLE AUDIT
// =============================================================================

function auditRequiredVariables(inventory) {
  const declared = new Map(
    inventory.map((item) => [item.name, item])
  );

  return REQUIRED_VARIABLES.map((name) => {
    const item = declared.get(name);

    if (!item) {
      return {
        name,
        status: 'missing',
        sensitive: isSensitiveVariable(name)
      };
    }

    if (item.emptyDeclarations > 0) {
      return {
        name,
        status: 'empty',
        sensitive: isSensitiveVariable(name)
      };
    }

    if (item.placeholderDeclarations > 0) {
      return {
        name,
        status: 'placeholder',
        sensitive: isSensitiveVariable(name)
      };
    }

    return {
      name,
      status: 'declared',
      sensitive: isSensitiveVariable(name)
    };
  });
}

// =============================================================================
// PERMISSION AUDIT
// =============================================================================

function auditPermissions(fileResults) {
  return fileResults.map((result) => {
    const mode = result.mode;

    const groupOrOtherReadable =
      (mode & 0o044) !== 0;

    const groupOrOtherWritable =
      (mode & 0o022) !== 0;

    const worldWritable =
      (mode & 0o002) !== 0;

    let status = 'secure';

    if (worldWritable) {
      status = 'critical';
    } else if (
      groupOrOtherReadable ||
      groupOrOtherWritable
    ) {
      status = 'review_required';
    }

    return {
      file: result.filename,
      permissions: `0${mode.toString(8).padStart(3, '0')}`,
      groupOrOtherReadable,
      groupOrOtherWritable,
      worldWritable,
      status
    };
  });
}

// =============================================================================
// ISSUE NORMALIZATION
// =============================================================================

function normalizeIssues(fileResults) {
  const issues = [];

  for (const result of fileResults) {
    for (const issue of result.analysis.issues) {
      issues.push({
        file: result.filename,
        code: issue.code,
        severity: issue.severity,
        line: issue.line,
        variable: issue.variable || null,
        firstLine: issue.firstLine || null,
        sensitive: issue.sensitive === true ||
          (
            issue.variable
              ? isSensitiveVariable(issue.variable)
              : false
          )
      });
    }
  }

  return issues;
}

// =============================================================================
// REPORT STATUS
// =============================================================================

function determineOverallStatus({
  runtime,
  requiredVariables,
  issues,
  permissions
}) {
  const criticalPermission = permissions.some(
    (item) => item.status === 'critical'
  );

  const missingRequired = requiredVariables.some(
    (item) => item.status === 'missing'
  );

  const invalidRuntime =
    runtime.node.supportedByProjectPolicy !== true;

  const blockingIssues = issues.some(
    (issue) => issue.severity === 'error'
  );

  if (
    criticalPermission ||
    missingRequired ||
    invalidRuntime ||
    blockingIssues
  ) {
    return 'failed';
  }

  const warningPermission = permissions.some(
    (item) => item.status === 'review_required'
  );

  const nonDeclaredRequired = requiredVariables.some(
    (item) => item.status !== 'declared'
  );

  if (
    warningPermission ||
    nonDeclaredRequired ||
    issues.length > 0
  ) {
    return 'warning';
  }

  return 'healthy';
}

// =============================================================================
// REPORT GENERATION
// =============================================================================

function createAuditReport({
  root,
  runtime,
  packageMetadata,
  fileResults,
  inventory,
  requiredVariables,
  permissions
}) {
  const issues = normalizeIssues(fileResults);

  const status = determineOverallStatus({
    runtime,
    requiredVariables,
    issues,
    permissions
  });

  return {
    policy: POLICY,
    reportType: 'environment-audit',
    generatedAt: new Date().toISOString(),
    status,
    security: {
      secretValuesIncluded: false,
      credentialsLogged: false,
      environmentFilesModified: false,
      symbolicLinksFollowed: false
    },
    project: {
      root: path.basename(root),
      package: packageMetadata
    },
    runtime,
    summary: {
      filesScanned: fileResults.length,
      totalBytes: fileResults.reduce(
        (sum, item) => sum + item.sizeBytes,
        0
      ),
      variablesDiscovered: inventory.length,
      requiredVariables: requiredVariables.length,
      missingRequiredVariables: requiredVariables.filter(
        (item) => item.status === 'missing'
      ).length,
      emptyVariables: inventory.filter(
        (item) => item.emptyDeclarations > 0
      ).length,
      placeholderVariables: inventory.filter(
        (item) => item.placeholderDeclarations > 0
      ).length,
      duplicateVariables: inventory.filter(
        (item) => item.duplicate
      ).length,
      errors: issues.filter(
        (item) => item.severity === 'error'
      ).length,
      warnings: issues.filter(
        (item) => item.severity === 'warning'
      ).length,
      permissionWarnings: permissions.filter(
        (item) => item.status !== 'secure'
      ).length
    },
    files: fileResults.map((item) => ({
      filename: item.filename,
      sizeBytes: item.sizeBytes,
      sha256: item.hash,
      modifiedAt: item.modifiedAt,
      permissions: `0${item.mode.toString(8).padStart(3, '0')}`,
      lineCount: item.analysis.lineCount,
      declarations: item.analysis.totalDeclarations,
      uniqueVariables: item.analysis.uniqueVariables,
      issueCount: item.analysis.issues.length
    })),
    requiredVariables,
    variableInventory: inventory.map((item) => ({
      ...item,
      declaredIn: item.declaredIn
    })),
    permissions,
    issues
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
    '# MedOrbits Global -- Environment Audit Report',
    '',
    `- **Policy:** ${report.policy.id}`,
    `- **Version:** ${report.policy.version}`,
    `- **Generated:** ${report.generatedAt}`,
    `- **Status:** ${report.status.toUpperCase()}`,
    '',
    '## Security',
    '',
    '- Secret values included: No',
    '- Credentials logged: No',
    '- Environment files modified: No',
    '- Symbolic links followed: No',
    '',
    '## Summary',
    '',
    '| Metric | Result |',
    '|---|---:|',
    `| Files scanned | ${report.summary.filesScanned} |`,
    `| Variables discovered | ${report.summary.variablesDiscovered} |`,
    `| Missing required variables | ${report.summary.missingRequiredVariables} |`,
    `| Empty variables | ${report.summary.emptyVariables} |`,
    `| Placeholder variables | ${report.summary.placeholderVariables} |`,
    `| Duplicate variables | ${report.summary.duplicateVariables} |`,
    `| Errors | ${report.summary.errors} |`,
    `| Warnings | ${report.summary.warnings} |`,
    `| Permission warnings | ${report.summary.permissionWarnings} |`,
    '',
    '## Runtime',
    '',
    `- Node.js: ${report.runtime.node.version}`,
    `- Node policy compatible: ${report.runtime.node.supportedByProjectPolicy ? 'Yes' : 'No'}`,
    `- npm: ${report.runtime.npm.version || 'Not detected'}`,
    `- Platform: ${report.runtime.platform}`,
    `- Architecture: ${report.runtime.architecture}`,
    '',
    '## Required Variables',
    '',
    '| Variable | Status | Sensitive |',
    '|---|---|---|',
    ...report.requiredVariables.map(
      (item) =>
        `| ${markdownEscape(item.name)} | ${markdownEscape(item.status)} | ${item.sensitive ? 'Yes' : 'No'} |`
    ),
    '',
    '## Environment Files',
    '',
    '| File | Size (bytes) | Permissions | Declarations | Issues |',
    '|---|---:|---:|---:|---:|',
    ...report.files.map(
      (item) =>
        `| ${markdownEscape(item.filename)} | ${item.sizeBytes} | ${item.permissions} | ${item.declarations} | ${item.issueCount} |`
    ),
    '',
    '## Permission Audit',
    '',
    '| File | Mode | Status |',
    '|---|---|---|',
    ...report.permissions.map(
      (item) =>
        `| ${markdownEscape(item.file)} | ${item.permissions} | ${item.status} |`
    ),
    '',
    '## Issues',
    ''
  ];

  if (report.issues.length === 0) {
    lines.push('No parsing issues detected.');
  } else {
    lines.push(
      '| File | Code | Severity | Line | Variable |',
      '|---|---|---|---:|---|'
    );

    for (const issue of report.issues) {
      lines.push(
        `| ${markdownEscape(issue.file)} | ${markdownEscape(issue.code)} | ${markdownEscape(issue.severity)} | ${issue.line ?? ''} | ${markdownEscape(issue.variable || '--')} |`
      );
    }
  }

  lines.push(
    '',
    '## Interpretation',
    '',
    'This report inspects environment file declarations. It does not prove that a variable is present in the running deployment environment or that a credential is valid.',
    '',
    'A declared variable may still be unavailable to the running process. Confirm runtime injection through the hosting platform or deployment configuration.',
    '',
    'No secret values are included in this report.',
    ''
  );

  return lines.join('\n');
}

// =============================================================================
// SECURE REPORT WRITING
// =============================================================================

async function ensureSafeOutputDirectory(root, outputDirectory) {
  if (!isInsideDirectory(root, outputDirectory)) {
    throw new EnvironmentReporterError(
      'Report directory must be inside the project root.',
      { code: 'OUTPUT_PATH_OUTSIDE_PROJECT' }
    );
  }

  const relative = path.relative(root, outputDirectory);
  const segments = relative
    ? relative.split(path.sep)
    : [];

  let current = root;

  for (const segment of segments) {
    current = path.join(current, segment);

    try {
      const stats = await lstat(current);

      if (
        stats.isSymbolicLink() ||
        !stats.isDirectory()
      ) {
        throw new EnvironmentReporterError(
          'Unsafe report directory component.',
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
    }
  }
}

async function writeSecureReport(
  root,
  outputDirectory,
  filename,
  content
) {
  await ensureSafeOutputDirectory(
    root,
    outputDirectory
  );

  const destination = path.resolve(
    outputDirectory,
    filename
  );

  if (!isInsideDirectory(root, destination)) {
    throw new EnvironmentReporterError(
      'Report destination is outside the project root.',
      { code: 'PATH_TRAVERSAL_BLOCKED' }
    );
  }

  const temporaryPath = path.join(
    outputDirectory,
    `.${filename}.${crypto.randomUUID()}.tmp`
  );

  let handle;

  try {
    handle = await open(
      temporaryPath,
      'wx',
      0o600
    );

    await handle.writeFile(content, 'utf8');
    await handle.sync();
    await handle.close();

    handle = null;

    await rename(
      temporaryPath,
      destination
    );

    return destination;
  } catch (cause) {
    await handle?.close().catch(() => {});
    await unlink(temporaryPath).catch(() => {});

    throw new EnvironmentReporterError(
      'Unable to write audit report.',
      {
        code: 'REPORT_WRITE_FAILED',
        cause
      }
    );
  }
}

// =============================================================================
// MAIN REPORTER
// =============================================================================

export async function generateEnvironmentReport(options = {}) {
  const root = path.resolve(
    options.root || DEFAULT_PROJECT_ROOT
  );

  let rootRealPath;

  try {
    rootRealPath = await realpath(root);
  } catch (cause) {
    throw new EnvironmentReporterError(
      'Project root could not be resolved.',
      {
        code: 'PROJECT_ROOT_NOT_FOUND',
        cause
      }
    );
  }

  const outputDirectory = path.resolve(
    options.outputDirectory || DEFAULT_REPORT_DIRECTORY
  );

  if (!isInsideDirectory(rootRealPath, outputDirectory)) {
    throw new EnvironmentReporterError(
      'Report output must be inside the project root.',
      { code: 'OUTPUT_PATH_OUTSIDE_PROJECT' }
    );
  }

  const filenames = options.filenames
    ? options.filenames.map((filename) => {
        if (
          typeof filename !== 'string' ||
          filename.includes('/') ||
          filename.includes('\\') ||
          !ENVIRONMENT_FILENAME_PATTERN.test(filename) ||
          EXCLUDED_FILENAMES.has(filename)
        ) {
          throw new EnvironmentReporterError(
            'Invalid environment filename.',
            { code: 'INVALID_ENVIRONMENT_FILENAME' }
          );
        }

        return filename;
      })
    : await discoverEnvironmentFiles(rootRealPath);

  if (filenames.length > LIMITS.maxFiles) {
    throw new EnvironmentReporterError(
      'Environment file count exceeds the permitted limit.',
      { code: 'FILE_COUNT_LIMIT_EXCEEDED' }
    );
  }

  const fileResults = [];
  let totalBytes = 0;

  for (const filename of filenames) {
    const file = await readEnvironmentFile(
      rootRealPath,
      filename
    );

    totalBytes += file.sizeBytes;

    if (totalBytes > LIMITS.maxTotalBytes) {
      throw new EnvironmentReporterError(
        'Combined environment files exceed the permitted size.',
        { code: 'TOTAL_SIZE_LIMIT_EXCEEDED' }
      );
    }

    fileResults.push({
      filename,
      ...file,
      analysis: analyzeEnvironmentContent(file.content)
    });
  }

  const inventory = buildVariableInventory(fileResults);

  const requiredVariables = auditRequiredVariables(
    inventory
  );

  const permissions = auditPermissions(fileResults);

  const runtime = getRuntimeInformation();

  const packageMetadata = await readPackageMetadata(
    rootRealPath
  );

  const report = createAuditReport({
    root: rootRealPath,
    runtime,
    packageMetadata,
    fileResults,
    inventory,
    requiredVariables,
    permissions
  });

  const markdown = createMarkdownReport(report);

  if (options.write !== false) {
    const timestamp = createTimestamp();

    const jsonFilename =
      `environment-audit-${timestamp}.json`;

    const markdownFilename =
      `environment-audit-${timestamp}.md`;

    const jsonPath = await writeSecureReport(
      rootRealPath,
      outputDirectory,
      jsonFilename,
      `${JSON.stringify(report, null, 2)}\n`
    );

    const markdownPath = await writeSecureReport(
      rootRealPath,
      outputDirectory,
      markdownFilename,
      markdown
    );

    report.artifacts = {
      json: path.relative(rootRealPath, jsonPath),
      markdown: path.relative(rootRealPath, markdownPath)
    };
  }

  return {
    report,
    markdown
  };
}

// =============================================================================
// CLI
// =============================================================================

function parseArguments(args) {
  const options = {
    root: DEFAULT_PROJECT_ROOT,
    outputDirectory: DEFAULT_REPORT_DIRECTORY,
    write: true,
    strict: false,
    filenames: null
  };

  for (
    let index = 0;
    index < args.length;
    index += 1
  ) {
    const argument = args[index];

    if (argument === '--no-write') {
      options.write = false;
      continue;
    }

    if (argument === '--strict') {
      options.strict = true;
      continue;
    }

    if (
      argument === '--root' ||
      argument === '--output' ||
      argument === '--file'
    ) {
      const value = args[index + 1];

      if (!value || value.startsWith('--')) {
        throw new EnvironmentReporterError(
          `Missing value for ${argument}.`,
          { code: 'INVALID_ARGUMENT' }
        );
      }

      if (argument === '--root') {
        options.root = value;
      } else if (argument === '--output') {
        options.outputDirectory = path.resolve(
          options.root,
          value
        );
      } else {
        options.filenames = options.filenames || [];
        options.filenames.push(value);
      }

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

    throw new EnvironmentReporterError(
      `Unsupported argument: ${argument}`,
      { code: 'INVALID_ARGUMENT' }
    );
  }

  return options;
}

function printHelp() {
  process.stdout.write(`
MedOrbits Environment Audit Reporter

Usage:
  node tools/environment/environment-reporter.js [options]

Options:
  --root <directory>    Project root directory.
  --output <directory>  Report output directory.
  --file <filename>     Inspect a specific .env file. Repeatable.
  --no-write            Print summary without writing reports.
  --strict              Exit with failure for unhealthy reports.
  --help                Show help.

Generated reports:
  JSON and Markdown.

Security:
  Environment values are never printed or written to reports.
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

    const { report } = await generateEnvironmentReport(
      options
    );

    logInfo(`Audit status: ${report.status}`);
    logInfo(`Files scanned: ${report.summary.filesScanned}`);
    logInfo(`Variables discovered: ${report.summary.variablesDiscovered}`);
    logInfo(`Missing required variables: ${report.summary.missingRequiredVariables}`);
    logInfo(`Duplicate variables: ${report.summary.duplicateVariables}`);
    logInfo(`Errors: ${report.summary.errors}`);
    logInfo(`Warnings: ${report.summary.warnings}`);

    if (report.artifacts) {
      logInfo(`JSON report: ${report.artifacts.json}`);
      logInfo(`Markdown report: ${report.artifacts.markdown}`);
    }

    if (
      options.strict &&
      report.status !== 'healthy'
    ) {
      logError(
        'Strict environment audit failed.'
      );

      process.exitCode = 1;
    }
  } catch (cause) {
    const message =
      cause instanceof EnvironmentReporterError
        ? cause.message
        : 'Unexpected environment reporting failure.';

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
