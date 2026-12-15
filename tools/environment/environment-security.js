
/**
 * =============================================================================
 * MEDORBITS GLOBAL | ENVIRONMENT SECURITY AUDIT ENGINE
 * =============================================================================
 *
 * File:
 *   /tools/environment/environment-security.js
 *
 * Policy:
 *   MO-ENVIRONMENT-SECURITY-001
 *
 * Version:
 *   1.0.0
 *
 * Runtime:
 *   Node.js >=22.19.0
 *
 * PURPOSE
 *   - Audit environment configuration security.
 *   - Detect exposed or inadequately protected environment files.
 *   - Check file permissions and symbolic links.
 *   - Detect weak, empty and placeholder credentials.
 *   - Identify potentially unsafe production configuration.
 *   - Verify environment-file exclusions in .gitignore.
 *   - Detect duplicate environment declarations.
 *   - Generate sanitized security reports.
 *   - Support strict CI security enforcement.
 *
 * SECURITY
 *   - Never prints or stores environment variable values.
 *   - Does not modify environment configuration.
 *   - Does not generate or rotate credentials.
 *   - Does not execute environment files.
 *   - Does not follow symbolic links.
 *   - Does not transmit configuration data.
 *
 * OUTPUT
 *   reports/environment/security/
 *
 * =============================================================================
 */

import {
  constants
} from 'node:fs';

import {
  lstat,
  open,
  readdir,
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

// =============================================================================
// POLICY
// =============================================================================

const POLICY = Object.freeze({
  id: 'MO-ENVIRONMENT-SECURITY-001',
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
  'reports/environment/security'
);

// =============================================================================
// LIMITS
// =============================================================================

const LIMITS = Object.freeze({
  maxFiles: 200,
  maxFileBytes: 2 * 1024 * 1024,
  maxTotalBytes: 30 * 1024 * 1024,
  maxDirectoryEntries: 30000,
  maxLineLength: 64 * 1024,
  minimumSecretLength: 32
});

// =============================================================================
// FILE DISCOVERY POLICY
// =============================================================================

const ENVIRONMENT_FILENAME_PATTERN =
  /^\.env(?:\.[A-Za-z0-9_-]+)*$/;

const TEMPLATE_FILENAMES = new Set([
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
// SECURITY CLASSIFICATION
// =============================================================================

const SECRET_NAME_PATTERN =
  /(?:SECRET|PASSWORD|PASSWD|TOKEN|PRIVATE|API_KEY|ACCESS_KEY|CREDENTIAL|DATABASE_URL|CONNECTION_STRING|AUTH|DSN|SIGNING_KEY|ENCRYPTION_KEY)/i;

const HIGH_RISK_NAME_PATTERN =
  /(?:SESSION_SECRET|JWT_SECRET|DATABASE_URL|PRIVATE_KEY|ENCRYPTION_KEY|RAZORPAY_KEY_SECRET|RAZORPAY_WEBHOOK_SECRET|STRIPE_SECRET_KEY|STRIPE_WEBHOOK_SECRET|SMTP_PASSWORD)/i;

const PLACEHOLDER_PATTERN =
  /^(?:change[-_ ]?me|replace[-_ ]?me|your[-_ ].*|example|placeholder|todo|xxx+|<.*>|\$\{.*\}|insert[-_ ].*|enter[-_ ].*)$/i;

const WEAK_SECRET_PATTERN =
  /^(?:password|admin|secret|changeme|123456|12345678|qwerty|test|development|default|sample)$/i;

const PRODUCTION_FORBIDDEN_VALUES = new Map([
  ['NODE_ENV', new Set(['development', 'test'])],
  ['DEBUG', new Set(['true', '1', 'yes', 'on'])]
]);

// =============================================================================
// ERRORS
// =============================================================================

export class EnvironmentSecurityError extends Error {
  constructor(message, options = {}) {
    super(message, options);

    this.name = 'EnvironmentSecurityError';
    this.code = options.code || 'ENVIRONMENT_SECURITY_ERROR';
  }
}

// =============================================================================
// LOGGING
// =============================================================================

function logInfo(message) {
  process.stdout.write(
    `[ENV-SECURITY] INFO: ${message}\n`
  );
}

function logWarning(message) {
  process.stderr.write(
    `[ENV-SECURITY] WARNING: ${message}\n`
  );
}

function logError(message) {
  process.stderr.write(
    `[ENV-SECURITY] ERROR: ${message}\n`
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

function timestamp() {
  return new Date()
    .toISOString()
    .replace(/[:.]/g, '-');
}

function hash(content) {
  return crypto
    .createHash('sha256')
    .update(content)
    .digest('hex');
}

function isEnvironmentFilename(filename) {
  return ENVIRONMENT_FILENAME_PATTERN.test(filename);
}

function isTemplateFilename(filename) {
  return TEMPLATE_FILENAMES.has(filename);
}

function isSensitiveVariable(name) {
  return SECRET_NAME_PATTERN.test(name);
}

function isHighRiskVariable(name) {
  return HIGH_RISK_NAME_PATTERN.test(name);
}

// =============================================================================
// SAFE PATH VALIDATION
// =============================================================================

function resolveProjectPath(root, relativePath) {
  if (
    typeof relativePath !== 'string' ||
    relativePath.length === 0 ||
    relativePath.includes('\0') ||
    path.isAbsolute(relativePath)
  ) {
    throw new EnvironmentSecurityError(
      'Invalid project-relative path.',
      { code: 'INVALID_PATH' }
    );
  }

  const resolved = path.resolve(root, relativePath);

  if (!isInsideDirectory(root, resolved)) {
    throw new EnvironmentSecurityError(
      'Path traversal outside the project root is prohibited.',
      { code: 'PATH_TRAVERSAL_BLOCKED' }
    );
  }

  return resolved;
}

// =============================================================================
// SAFE FILE READING
// =============================================================================

async function readRegularFile(
  root,
  relativePath,
  maximumBytes
) {
  const absolutePath = resolveProjectPath(
    root,
    relativePath
  );

  let initialStats;

  try {
    initialStats = await lstat(absolutePath);
  } catch (cause) {
    if (cause.code === 'ENOENT') {
      return {
        found: false,
        relativePath
      };
    }

    throw new EnvironmentSecurityError(
      'Unable to inspect configuration file.',
      {
        code: 'FILE_STAT_FAILED',
        cause
      }
    );
  }

  if (initialStats.isSymbolicLink()) {
    return {
      found: true,
      blocked: true,
      relativePath,
      reason: 'SYMBOLIC_LINK'
    };
  }

  if (!initialStats.isFile()) {
    return {
      found: false,
      relativePath
    };
  }

  if (initialStats.size > maximumBytes) {
    return {
      found: true,
      blocked: true,
      relativePath,
      reason: 'FILE_SIZE_LIMIT_EXCEEDED'
    };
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
      return {
        found: true,
        blocked: true,
        relativePath,
        reason: 'INVALID_FILE_TYPE'
      };
    }

    if (stats.size > maximumBytes) {
      return {
        found: true,
        blocked: true,
        relativePath,
        reason: 'FILE_SIZE_LIMIT_EXCEEDED'
      };
    }

    const buffer = await handle.readFile();

    if (buffer.length > maximumBytes) {
      return {
        found: true,
        blocked: true,
        relativePath,
        reason: 'FILE_SIZE_LIMIT_EXCEEDED'
      };
    }

    return {
      found: true,
      blocked: false,
      relativePath,
      content: buffer.toString('utf8').replace(/^\uFEFF/, ''),
      sizeBytes: buffer.length,
      mode: stats.mode & 0o777,
      modifiedAt: stats.mtime.toISOString(),
      hash: hash(buffer)
    };
  } catch (cause) {
    if (
      cause.code === 'ELOOP' ||
      cause.code === 'EMLINK'
    ) {
      return {
        found: true,
        blocked: true,
        relativePath,
        reason: 'SYMBOLIC_LINK'
      };
    }

    throw new EnvironmentSecurityError(
      'Unable to safely read configuration file.',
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
// ENVIRONMENT FILE DISCOVERY
// =============================================================================

async function discoverEnvironmentFiles(root) {
  const pending = [''];
  const files = [];
  const blockedPaths = [];

  let visitedEntries = 0;

  while (pending.length > 0) {
    const relativeDirectory = pending.pop();

    const directory = relativeDirectory
      ? resolveProjectPath(root, relativeDirectory)
      : root;

    let entries;

    try {
      entries = await readdir(
        directory,
        { withFileTypes: true }
      );
    } catch {
      continue;
    }

    for (const entry of entries) {
      visitedEntries += 1;

      if (visitedEntries > LIMITS.maxDirectoryEntries) {
        throw new EnvironmentSecurityError(
          'Directory discovery limit exceeded.',
          { code: 'DISCOVERY_LIMIT_EXCEEDED' }
        );
      }

      const relativePath = path.join(
        relativeDirectory,
        entry.name
      );

      if (entry.isSymbolicLink()) {
        if (isEnvironmentFilename(entry.name)) {
          blockedPaths.push({
            path: relativePath,
            reason: 'SYMBOLIC_LINK'
          });
        }

        continue;
      }

      if (
        entry.isDirectory() &&
        !IGNORED_DIRECTORIES.has(entry.name)
      ) {
        pending.push(relativePath);
        continue;
      }

      if (
        entry.isFile() &&
        isEnvironmentFilename(entry.name)
      ) {
        files.push(relativePath);

        if (files.length > LIMITS.maxFiles) {
          throw new EnvironmentSecurityError(
            'Environment file count limit exceeded.',
            { code: 'FILE_COUNT_LIMIT_EXCEEDED' }
          );
        }
      }
    }
  }

  return {
    files: files.sort(),
    blockedPaths
  };
}

// =============================================================================
// ENVIRONMENT VALUE ANALYSIS
// =============================================================================

function normalizeValue(rawValue) {
  let value = rawValue.trim();

  if (
    value.startsWith('"') ||
    value.startsWith("'") ||
    value.startsWith('`')
  ) {
    const quote = value[0];

    if (
      value.length >= 2 &&
      value.endsWith(quote)
    ) {
      value = value.slice(1, -1);
    }
  } else {
    value = value.replace(/\s+#.*$/, '').trim();
  }

  return value;
}

function inspectVariableValue(name, value, profile) {
  const issues = [];

  const normalized = normalizeValue(value);

  const sensitive = isSensitiveVariable(name);
  const highRisk = isHighRiskVariable(name);

  if (sensitive && normalized.length === 0) {
    issues.push({
      code: 'EMPTY_SENSITIVE_VARIABLE',
      severity: highRisk ? 'high' : 'medium',
      variable: name
    });
  }

  if (
    sensitive &&
    PLACEHOLDER_PATTERN.test(normalized)
  ) {
    issues.push({
      code: 'PLACEHOLDER_SECRET',
      severity: 'high',
      variable: name
    });
  }

  if (
    sensitive &&
    WEAK_SECRET_PATTERN.test(normalized)
  ) {
    issues.push({
      code: 'WEAK_SECRET_VALUE',
      severity: 'high',
      variable: name
    });
  }

  if (
    sensitive &&
    normalized.length > 0 &&
    normalized.length < LIMITS.minimumSecretLength &&
    !PLACEHOLDER_PATTERN.test(normalized)
  ) {
    issues.push({
      code: 'SHORT_SECRET_VALUE',
      severity: highRisk ? 'high' : 'medium',
      variable: name,
      observedLength: normalized.length
    });
  }

  if (profile === 'production') {
    const forbiddenValues =
      PRODUCTION_FORBIDDEN_VALUES.get(name);

    if (
      forbiddenValues &&
      forbiddenValues.has(normalized.toLowerCase())
    ) {
      issues.push({
        code: 'UNSAFE_PRODUCTION_VALUE',
        severity: 'high',
        variable: name
      });
    }

    if (
      name === 'NODE_ENV' &&
      normalized !== 'production'
    ) {
      issues.push({
        code: 'NODE_ENV_NOT_PRODUCTION',
        severity: 'high',
        variable: name
      });
    }
  }

  return issues;
}

// =============================================================================
// ENVIRONMENT FILE PARSER
// =============================================================================

function parseEnvironmentFile(content, profile) {
  const lines = content.split(/\r?\n/);

  const declarations = new Map();
  const issues = [];

  for (
    let index = 0;
    index < lines.length;
    index += 1
  ) {
    const lineNumber = index + 1;
    const line = lines[index];

    if (line.length > LIMITS.maxLineLength) {
      issues.push({
        code: 'LINE_TOO_LONG',
        severity: 'medium',
        line: lineNumber
      });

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
        code: 'MALFORMED_ENVIRONMENT_DECLARATION',
        severity: 'medium',
        line: lineNumber
      });

      continue;
    }

    const name = normalized
      .slice(0, separator)
      .trim();

    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) {
      issues.push({
        code: 'INVALID_VARIABLE_NAME',
        severity: 'medium',
        line: lineNumber
      });

      continue;
    }

    const value = normalized.slice(separator + 1);

    if (declarations.has(name)) {
      issues.push({
        code: 'DUPLICATE_VARIABLE',
        severity: 'medium',
        variable: name,
        line: lineNumber,
        firstLine: declarations.get(name).line
      });

      continue;
    }

    declarations.set(name, {
      line: lineNumber,
      sensitive: isSensitiveVariable(name)
    });

    issues.push(
      ...inspectVariableValue(name, value, profile).map(
        (issue) => ({
          ...issue,
          line: lineNumber
        })
      )
    );
  }

  return {
    lineCount: lines.length,
    declarationCount: declarations.size,
    variableNames: [...declarations.keys()],
    issues
  };
}

// =============================================================================
// FILE PERMISSION AUDIT
// =============================================================================

function inspectPermissions(file) {
  const mode = file.mode;

  const groupReadable = (mode & 0o040) !== 0;
  const groupWritable = (mode & 0o020) !== 0;
  const groupExecutable = (mode & 0o010) !== 0;

  const otherReadable = (mode & 0o004) !== 0;
  const otherWritable = (mode & 0o002) !== 0;
  const otherExecutable = (mode & 0o001) !== 0;

  const insecureRead =
    groupReadable || otherReadable;

  const insecureWrite =
    groupWritable || otherWritable;

  const insecureExecute =
    groupExecutable || otherExecutable;

  const issues = [];

  if (insecureWrite) {
    issues.push({
      code: 'ENVIRONMENT_FILE_WRITABLE_BY_OTHERS',
      severity: 'critical'
    });
  }

  if (otherReadable) {
    issues.push({
      code: 'ENVIRONMENT_FILE_WORLD_READABLE',
      severity: 'high'
    });
  } else if (groupReadable) {
    issues.push({
      code: 'ENVIRONMENT_FILE_GROUP_READABLE',
      severity: 'medium'
    });
  }

  if (insecureExecute) {
    issues.push({
      code: 'ENVIRONMENT_FILE_EXECUTABLE',
      severity: 'medium'
    });
  }

  return {
    mode: `0${mode.toString(8).padStart(3, '0')}`,
    groupReadable,
    groupWritable,
    otherReadable,
    otherWritable,
    executable: insecureExecute,
    status: issues.length === 0 ? 'secure' : 'review_required',
    issues
  };
}

// =============================================================================
// GITIGNORE AUDIT
// =============================================================================

function normalizeGitignoreLine(line) {
  return line
    .trim()
    .replace(/^\\#/, '#');
}

function auditGitignore(content) {
  const lines = content
    .split(/\r?\n/)
    .map(normalizeGitignoreLine)
    .filter(
      (line) => line.length > 0 && !line.startsWith('#')
    );

  const exactPatterns = new Set(lines);

  const hasRootEnvIgnore =
    exactPatterns.has('.env') ||
    exactPatterns.has('.env.*');

  const hasGeneralEnvIgnore =
    exactPatterns.has('*.env') ||
    exactPatterns.has('.env*');

  const hasExceptionForExample =
    lines.some(
      (line) =>
        line === '!.env.example' ||
        line === '!.env.*.example'
    );

  const issues = [];

  if (!hasRootEnvIgnore && !hasGeneralEnvIgnore) {
    issues.push({
      code: 'ENVIRONMENT_FILES_NOT_EXCLUDED',
      severity: 'high'
    });
  }

  if (
    hasRootEnvIgnore &&
    !hasExceptionForExample
  ) {
    issues.push({
      code: 'ENVIRONMENT_TEMPLATE_EXCEPTION_MISSING',
      severity: 'low'
    });
  }

  return {
    available: true,
    environmentFilesExcluded:
      hasRootEnvIgnore || hasGeneralEnvIgnore,
    templateExceptionPresent: hasExceptionForExample,
    issues
  };
}

// =============================================================================
// ENVIRONMENT FILE EXPOSURE AUDIT
// =============================================================================

function inspectFileClassification(relativePath) {
  const filename = path.basename(relativePath);

  if (isTemplateFilename(filename)) {
    return {
      classification: 'template',
      productionRisk: false
    };
  }

  if (filename === '.env') {
    return {
      classification: 'default_environment',
      productionRisk: true
    };
  }

  if (filename.endsWith('.local')) {
    return {
      classification: 'local_environment',
      productionRisk: true
    };
  }

  if (
    filename.includes('production') ||
    filename.includes('staging')
  ) {
    return {
      classification: 'deployment_environment',
      productionRisk: true
    };
  }

  return {
    classification: 'environment_configuration',
    productionRisk: true
  };
}

// =============================================================================
// PACKAGE AND RUNTIME AUDIT
// =============================================================================

async function inspectPackageMetadata(root) {
  const file = await readRegularFile(
    root,
    'package.json',
    1024 * 1024
  );

  if (!file.found || file.blocked) {
    return {
      available: false
    };
  }

  try {
    const packageJson = JSON.parse(file.content);

    return {
      available: true,
      name: packageJson.name || null,
      version: packageJson.version || null,
      nodeEngine: packageJson.engines?.node || null,
      npmEngine: packageJson.engines?.npm || null,
      packageManager: packageJson.packageManager || null
    };
  } catch {
    return {
      available: false,
      invalidJson: true
    };
  }
}

function inspectRuntime(packageMetadata) {
  const major = Number(
    process.versions.node.split('.')[0]
  );

  const supportedMajors = new Set([
    22,
    24,
    26
  ]);

  return {
    nodeVersion: process.versions.node,
    nodeMajor: major,
    nodeMajorSupported: supportedMajors.has(major),
    platform: process.platform,
    architecture: process.arch,
    packageNodeEngine:
      packageMetadata.nodeEngine || null,
    packageNpmEngine:
      packageMetadata.npmEngine || null
  };
}

// =============================================================================
// SECURITY SCORE
// =============================================================================

function calculateSecurityScore(issues) {
  const weights = {
    critical: 25,
    high: 12,
    medium: 5,
    low: 1
  };

  const deductions = issues.reduce(
    (total, issue) =>
      total + (weights[issue.severity] || 0),
    0
  );

  return Math.max(0, 100 - deductions);
}

function determineSecurityStatus(issues, score) {
  if (
    issues.some(
      (issue) => issue.severity === 'critical'
    )
  ) {
    return 'critical';
  }

  if (
    issues.some(
      (issue) => issue.severity === 'high'
    )
  ) {
    return 'high_risk';
  }

  if (score < 85) {
    return 'warning';
  }

  return 'healthy';
}

// =============================================================================
// SANITIZED REPORT
// =============================================================================

function buildReport({
  root,
  profile,
  files,
  blockedPaths,
  gitignore,
  packageMetadata,
  runtime
}) {
  const allIssues = [];

  const fileReports = files.map((file) => {
    const classification = inspectFileClassification(
      file.relativePath
    );

    const permission = inspectPermissions(file);

    const fileIssues = [
      ...file.parsed.issues,
      ...permission.issues
    ].map((issue) => ({
      file: file.relativePath,
      ...issue
    }));

    if (
      classification.productionRisk &&
      !file.ignoredByGitignore
    ) {
      fileIssues.push({
        file: file.relativePath,
        code: 'ENVIRONMENT_FILE_NOT_CONFIRMED_IGNORED',
        severity: 'high'
      });
    }

    allIssues.push(...fileIssues);

    return {
      path: file.relativePath,
      classification: classification.classification,
      sizeBytes: file.sizeBytes,
      sha256: file.hash,
      modifiedAt: file.modifiedAt,
      permissions: permission,
      variableCount: file.parsed.declarationCount,
      lineCount: file.parsed.lineCount,
      issueCount: fileIssues.length,
      variableNames: file.parsed.variableNames,
      issues: fileIssues
    };
  });

  for (const blocked of blockedPaths) {
    allIssues.push({
      file: blocked.path,
      code: blocked.reason,
      severity: 'high'
    });
  }

  allIssues.push(...gitignore.issues);

  if (!runtime.nodeMajorSupported) {
    allIssues.push({
      code: 'NODE_RUNTIME_OUTSIDE_PROJECT_POLICY',
      severity: 'high'
    });
  }

  if (packageMetadata.invalidJson) {
    allIssues.push({
      code: 'PACKAGE_JSON_INVALID',
      severity: 'medium'
    });
  }

  const score = calculateSecurityScore(allIssues);

  const status = determineSecurityStatus(
    allIssues,
    score
  );

  return {
    policy: POLICY,
    reportType: 'environment-security-audit',
    generatedAt: new Date().toISOString(),
    status,
    securityScore: score,
    profile,
    securityGuarantees: {
      secretValuesIncluded: false,
      credentialsPrinted: false,
      environmentFilesModified: false,
      environmentValuesExecuted: false,
      symbolicLinksFollowed: false,
      externalTransmission: false
    },
    project: {
      directory: path.basename(root),
      package: packageMetadata
    },
    runtime,
    summary: {
      filesScanned: files.length,
      blockedPaths: blockedPaths.length,
      totalVariables: fileReports.reduce(
        (sum, file) => sum + file.variableCount,
        0
      ),
      totalIssues: allIssues.length,
      critical: allIssues.filter(
        (issue) => issue.severity === 'critical'
      ).length,
      high: allIssues.filter(
        (issue) => issue.severity === 'high'
      ).length,
      medium: allIssues.filter(
        (issue) => issue.severity === 'medium'
      ).length,
      low: allIssues.filter(
        (issue) => issue.severity === 'low'
      ).length
    },
    gitignore,
    files: fileReports,
    issues: allIssues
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
    '# MedOrbits Global -- Environment Security Audit',
    '',
    `- **Policy:** ${report.policy.id}`,
    `- **Version:** ${report.policy.version}`,
    `- **Generated:** ${report.generatedAt}`,
    `- **Status:** ${report.status}`,
    `- **Security score:** ${report.securityScore}/100`,
    `- **Profile:** ${report.profile}`,
    '',
    '## Security Guarantees',
    '',
    '- Secret values included: No',
    '- Credentials printed: No',
    '- Environment files modified: No',
    '- Environment values executed: No',
    '- Symbolic links followed: No',
    '- External transmission: No',
    '',
    '## Summary',
    '',
    '| Metric | Count |',
    '|---|---:|',
    `| Files scanned | ${report.summary.filesScanned} |`,
    `| Blocked paths | ${report.summary.blockedPaths} |`,
    `| Variables discovered | ${report.summary.totalVariables} |`,
    `| Total findings | ${report.summary.totalIssues} |`,
    `| Critical | ${report.summary.critical} |`,
    `| High | ${report.summary.high} |`,
    `| Medium | ${report.summary.medium} |`,
    `| Low | ${report.summary.low} |`,
    '',
    '## Runtime',
    '',
    `- Node.js: ${report.runtime.nodeVersion}`,
    `- Node major supported: ${report.runtime.nodeMajorSupported ? 'Yes' : 'No'}`,
    `- Platform: ${report.runtime.platform}`,
    `- Architecture: ${report.runtime.architecture}`,
    '',
    '## Git Ignore',
    '',
    `- Environment files excluded: ${report.gitignore.environmentFilesExcluded ? 'Yes' : 'No'}`,
    `- Template exception present: ${report.gitignore.templateExceptionPresent ? 'Yes' : 'No'}`,
    '',
    '## Environment Files',
    '',
    '| File | Classification | Permissions | Variables | Findings |',
    '|---|---|---|---:|---:|',
    ...report.files.map(
      (file) =>
        `| ${markdownEscape(file.path)} | ${file.classification} | ${file.permissions.mode} | ${file.variableCount} | ${file.issueCount} |`
    ),
    '',
    '## Findings',
    ''
  ];

  if (report.issues.length === 0) {
    lines.push('No security findings detected.');
  } else {
    lines.push(
      '| File | Finding | Severity | Variable |',
      '|---|---|---|---|'
    );

    for (const issue of report.issues) {
      lines.push(
        `| ${markdownEscape(issue.file || 'Project')} | ${markdownEscape(issue.code)} | ${markdownEscape(issue.severity)} | ${markdownEscape(issue.variable || '--')} |`
      );
    }
  }

  lines.push(
    '',
    '## Important Limitations',
    '',
    '- This audit does not prove that a credential has not previously been exposed.',
    '- It does not verify whether an environment file is tracked by Git.',
    '- It does not inspect deployment-platform secret stores.',
    '- It does not test whether credentials are valid or have been revoked.',
    '- The security score is a policy-weighted indicator, not a formal security certification.',
    '',
    'Do not share this report publicly without reviewing its file paths and variable names.',
    ''
  );

  return lines.join('\n');
}

// =============================================================================
// SECURE REPORT OUTPUT
// =============================================================================

async function ensureOutputDirectory(root, directory) {
  if (!isInsideDirectory(root, directory)) {
    throw new EnvironmentSecurityError(
      'Report directory must be inside project root.',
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
        throw new EnvironmentSecurityError(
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

async function writeReportFile(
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
    throw new EnvironmentSecurityError(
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

    await rename(
      temporary,
      destination
    );

    await chmod(destination, 0o600);

    return destination;
  } catch (cause) {
    await handle?.close().catch(() => {});
    await unlink(temporary).catch(() => {});

    throw new EnvironmentSecurityError(
      'Unable to securely write security report.',
      {
        code: 'REPORT_WRITE_FAILED',
        cause
      }
    );
  }
}

// =============================================================================
// MAIN SECURITY AUDIT
// =============================================================================

export async function auditEnvironmentSecurity(options = {}) {
  const projectRoot = path.resolve(
    options.root || DEFAULT_PROJECT_ROOT
  );

  let root;

  try {
    root = await realpath(projectRoot);
  } catch (cause) {
    throw new EnvironmentSecurityError(
      'Project root could not be resolved.',
      {
        code: 'PROJECT_ROOT_NOT_FOUND',
        cause
      }
    );
  }

  const profile = options.profile ||
    process.env.NODE_ENV ||
    'development';

  if (
    !['development', 'test', 'staging', 'production'].includes(profile)
  ) {
    throw new EnvironmentSecurityError(
      'Unsupported environment profile.',
      { code: 'INVALID_PROFILE' }
    );
  }

  const discovery = await discoverEnvironmentFiles(root);

  const files = [];
  let totalBytes = 0;

  for (const relativePath of discovery.files) {
    const result = await readRegularFile(
      root,
      relativePath,
      LIMITS.maxFileBytes
    );

    if (!result.found) {
      continue;
    }

    if (result.blocked) {
      discovery.blockedPaths.push({
        path: relativePath,
        reason: result.reason
      });

      continue;
    }

    totalBytes += result.sizeBytes;

    if (totalBytes > LIMITS.maxTotalBytes) {
      throw new EnvironmentSecurityError(
        'Combined environment files exceed the permitted size.',
        { code: 'TOTAL_SIZE_LIMIT_EXCEEDED' }
      );
    }

    const classification = inspectFileClassification(
      relativePath
    );

    const parsed = parseEnvironmentFile(
      result.content,
      profile
    );

    const ignoredByGitignore = false;

    files.push({
      relativePath,
      ...result,
      classification,
      parsed,
      ignoredByGitignore
    });
  }

  const gitignoreFile = await readRegularFile(
    root,
    '.gitignore',
    1024 * 1024
  );

  const gitignore = gitignoreFile.found &&
    !gitignoreFile.blocked
    ? auditGitignore(gitignoreFile.content)
    : {
        available: false,
        environmentFilesExcluded: false,
        templateExceptionPresent: false,
        issues: [{
          code: gitignoreFile.blocked
            ? 'GITIGNORE_UNSAFE'
            : 'GITIGNORE_MISSING',
          severity: 'high'
        }]
      };

  // A conservative check: the reporter does not implement the full
  // Git ignore matching algorithm. A positive result from the simple
  // pattern check is not proof that every nested file is ignored.
  for (const file of files) {
    if (isTemplateFilename(path.basename(file.relativePath))) {
      file.ignoredByGitignore = false;
      continue;
    }

    file.ignoredByGitignore =
      gitignore.environmentFilesExcluded;
  }

  const packageMetadata = await inspectPackageMetadata(root);

  const runtime = inspectRuntime(packageMetadata);

  const report = buildReport({
    root,
    profile,
    files,
    blockedPaths: discovery.blockedPaths,
    gitignore,
    packageMetadata,
    runtime
  });

  const markdown = createMarkdownReport(report);

  if (options.writeReport !== false) {
    const outputDirectory = path.resolve(
      root,
      options.outputDirectory ||
        path.relative(root, DEFAULT_REPORT_DIRECTORY)
    );

    if (!isInsideDirectory(root, outputDirectory)) {
      throw new EnvironmentSecurityError(
        'Report directory is outside project root.',
        { code: 'OUTPUT_PATH_OUTSIDE_PROJECT' }
      );
    }

    const suffix = timestamp();

    const jsonFilename =
      `environment-security-${suffix}.json`;

    const markdownFilename =
      `environment-security-${suffix}.md`;

    const jsonPath = await writeReportFile(
      root,
      outputDirectory,
      jsonFilename,
      `${JSON.stringify(report, null, 2)}\n`
    );

    const markdownPath = await writeReportFile(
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
// CLI
// =============================================================================

function parseArguments(args) {
  const options = {
    root: DEFAULT_PROJECT_ROOT,
    outputDirectory: null,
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
      argument === '--output' ||
      argument === '--profile'
    ) {
      const value = args[index + 1];

      if (!value || value.startsWith('--')) {
        throw new EnvironmentSecurityError(
          `Missing value for ${argument}.`,
          { code: 'INVALID_ARGUMENT' }
        );
      }

      if (argument === '--root') {
        options.root = value;
      } else if (argument === '--output') {
        options.outputDirectory = value;
      } else {
        options.profile = value;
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

    throw new EnvironmentSecurityError(
      `Unsupported argument: ${argument}`,
      { code: 'INVALID_ARGUMENT' }
    );
  }

  return options;
}

function printHelp() {
  process.stdout.write(`
MedOrbits Environment Security Audit

Usage:
  node tools/environment/environment-security.js [options]

Options:
  --root <directory>    Project root.
  --output <directory>  Report output directory.
  --profile <name>      development, test, staging, production.
  --strict              Fail on high or critical security findings.
  --no-report           Do not write JSON or Markdown reports.
  --help                Show help.

Security:
  - Secret values are never printed.
  - Environment files are never modified.
  - Credentials are never generated.
  - Symbolic links are never followed.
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

    const { report } = await auditEnvironmentSecurity(
      options
    );

    logInfo(`Security status: ${report.status}`);
    logInfo(`Security score: ${report.securityScore}/100`);
    logInfo(`Files scanned: ${report.summary.filesScanned}`);
    logInfo(`Variables discovered: ${report.summary.totalVariables}`);
    logInfo(`Critical findings: ${report.summary.critical}`);
    logInfo(`High findings: ${report.summary.high}`);
    logInfo(`Medium findings: ${report.summary.medium}`);
    logInfo(`Low findings: ${report.summary.low}`);

    if (report.artifacts) {
      logInfo(`JSON report: ${report.artifacts.json}`);
      logInfo(`Markdown report: ${report.artifacts.markdown}`);
    }

    if (
      options.strict &&
      ['critical', 'high_risk'].includes(report.status)
    ) {
      logError(
        'Strict environment security audit failed.'
      );

      process.exitCode = 1;
    }
  } catch (cause) {
    const message =
      cause instanceof EnvironmentSecurityError
        ? cause.message
        : 'Unexpected environment security audit failure.';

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
