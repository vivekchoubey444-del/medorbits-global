
/**
 * =============================================================================
 * MEDORBITS GLOBAL | ENVIRONMENT CONFIGURATION REPAIR ENGINE
 * =============================================================================
 *
 * File:
 *   /tools/environment/environment-repair.js
 *
 * Policy:
 *   MO-ENVIRONMENT-REPAIR-001
 *
 * Version:
 *   1.0.0
 *
 * Runtime:
 *   Node.js >=22.19.0
 *
 * PURPOSE
 *   - Audit environment configuration files.
 *   - Detect malformed declarations.
 *   - Detect duplicate environment variables.
 *   - Detect invalid variable names.
 *   - Detect missing assignment operators.
 *   - Detect unterminated quoted values.
 *   - Detect empty assignments.
 *   - Produce sanitized repair reports.
 *   - Generate repaired files without exposing secret values.
 *   - Preserve original files through timestamped backups.
 *
 * DEFAULT BEHAVIOR
 *   - Dry-run enabled.
 *   - No source file modifications.
 *   - No secret values printed.
 *   - No automatic deletion of duplicate declarations.
 *   - No automatic generation of credentials.
 *
 * APPLY MODE
 *   --apply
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
  readdir,
  unlink
} from 'node:fs/promises';

import path from 'node:path';
import process from 'node:process';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

// =============================================================================
// POLICY
// =============================================================================

const POLICY = Object.freeze({
  id: 'MO-ENVIRONMENT-REPAIR-001',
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
  'reports/environment/repair'
);

const DEFAULT_BACKUP_DIRECTORY = path.resolve(
  DEFAULT_PROJECT_ROOT,
  '.medorbits-backups/environment-repair'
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
// VALIDATION
// =============================================================================

const VARIABLE_NAME_PATTERN =
  /^[A-Za-z_][A-Za-z0-9_]*$/;

const ENVIRONMENT_FILENAME_PATTERN =
  /^\.env(?:\.[A-Za-z0-9_-]+)*$/;

const EXCLUDED_FILENAMES = new Set([
  '.env.example',
  '.env.sample',
  '.env.template',
  '.env.defaults',
  '.env.dist'
]);

const SENSITIVE_NAME_PATTERN =
  /(?:SECRET|PASSWORD|PASSWD|TOKEN|PRIVATE|API_KEY|ACCESS_KEY|CREDENTIAL|DATABASE_URL|CONNECTION_STRING|AUTH)/i;

// =============================================================================
// ERRORS
// =============================================================================

export class EnvironmentRepairError extends Error {
  constructor(message, options = {}) {
    super(message, options);

    this.name = 'EnvironmentRepairError';
    this.code = options.code || 'ENVIRONMENT_REPAIR_ERROR';
  }
}

// =============================================================================
// LOGGING
// =============================================================================

function logInfo(message) {
  process.stdout.write(
    `[ENV-REPAIR] INFO: ${message}\n`
  );
}

function logWarning(message) {
  process.stderr.write(
    `[ENV-REPAIR] WARNING: ${message}\n`
  );
}

function logError(message) {
  process.stderr.write(
    `[ENV-REPAIR] ERROR: ${message}\n`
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

function createHash(value) {
  return crypto
    .createHash('sha256')
    .update(value)
    .digest('hex');
}

function validateEnvironmentFilename(filename) {
  if (
    typeof filename !== 'string' ||
    !ENVIRONMENT_FILENAME_PATTERN.test(filename) ||
    filename.includes('..') ||
    filename.includes('/') ||
    filename.includes('\\') ||
    EXCLUDED_FILENAMES.has(filename)
  ) {
    throw new EnvironmentRepairError(
      'Invalid or excluded environment filename.',
      { code: 'INVALID_ENVIRONMENT_FILENAME' }
    );
  }

  return filename;
}

function isEnvironmentFilename(filename) {
  return (
    ENVIRONMENT_FILENAME_PATTERN.test(filename) &&
    !EXCLUDED_FILENAMES.has(filename)
  );
}

function isSensitiveVariable(name) {
  return SENSITIVE_NAME_PATTERN.test(name);
}

// =============================================================================
// PROFILE AND FILE DISCOVERY
// =============================================================================

async function discoverEnvironmentFiles(root) {
  const entries = await readdir(
    root,
    { withFileTypes: true }
  );

  const files = [];

  for (const entry of entries) {
    if (!isEnvironmentFilename(entry.name)) {
      continue;
    }

    if (entry.isSymbolicLink() || !entry.isFile()) {
      continue;
    }

    files.push(entry.name);

    if (files.length > LIMITS.maxFiles) {
      throw new EnvironmentRepairError(
        'Environment file discovery limit exceeded.',
        { code: 'FILE_COUNT_LIMIT_EXCEEDED' }
      );
    }
  }

  return files.sort();
}

// =============================================================================
// SECURE FILE READING
// =============================================================================

async function readEnvironmentFile(filePath, root) {
  const absolutePath = path.resolve(filePath);

  if (!isInsideDirectory(root, absolutePath)) {
    throw new EnvironmentRepairError(
      'Environment file is outside the project root.',
      { code: 'PATH_TRAVERSAL_BLOCKED' }
    );
  }

  let stats;

  try {
    stats = await lstat(absolutePath);
  } catch (cause) {
    throw new EnvironmentRepairError(
      'Unable to inspect environment file.',
      {
        code: 'FILE_STAT_FAILED',
        cause
      }
    );
  }

  if (stats.isSymbolicLink()) {
    throw new EnvironmentRepairError(
      'Symbolic-link environment files are not permitted.',
      { code: 'SYMLINK_BLOCKED' }
    );
  }

  if (!stats.isFile()) {
    throw new EnvironmentRepairError(
      'Environment path is not a regular file.',
      { code: 'INVALID_FILE_TYPE' }
    );
  }

  if (stats.size > LIMITS.maxFileBytes) {
    throw new EnvironmentRepairError(
      'Environment file exceeds the size limit.',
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

    const openedStats = await handle.stat();

    if (!openedStats.isFile()) {
      throw new EnvironmentRepairError(
        'Opened environment path is not a regular file.',
        { code: 'INVALID_FILE_TYPE' }
      );
    }

    if (openedStats.size > LIMITS.maxFileBytes) {
      throw new EnvironmentRepairError(
        'Environment file exceeds the size limit.',
        { code: 'FILE_SIZE_LIMIT_EXCEEDED' }
      );
    }

    const buffer = await handle.readFile();

    if (buffer.length > LIMITS.maxFileBytes) {
      throw new EnvironmentRepairError(
        'Environment file exceeds the size limit.',
        { code: 'FILE_SIZE_LIMIT_EXCEEDED' }
      );
    }

    return {
      content: buffer.toString('utf8').replace(/^\uFEFF/, ''),
      mode: openedStats.mode & 0o777,
      sizeBytes: buffer.length,
      modifiedAt: openedStats.mtime.toISOString()
    };
  } catch (cause) {
    if (cause instanceof EnvironmentRepairError) {
      throw cause;
    }

    throw new EnvironmentRepairError(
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
// DOTENV LINE ANALYSIS
// =============================================================================

function getAssignment(line) {
  const trimmed = line.trim();

  if (
    trimmed.length === 0 ||
    trimmed.startsWith('#')
  ) {
    return {
      type: 'ignored'
    };
  }

  const normalized = trimmed.startsWith('export ')
    ? trimmed.slice(7).trim()
    : trimmed;

  const separator = normalized.indexOf('=');

  if (separator === -1) {
    return {
      type: 'missing_assignment'
    };
  }

  const name = normalized
    .slice(0, separator)
    .trim();

  if (!VARIABLE_NAME_PATTERN.test(name)) {
    return {
      type: 'invalid_name',
      name: null
    };
  }

  return {
    type: 'assignment',
    name,
    rawValue: normalized.slice(separator + 1)
  };
}

function inspectQuotedValue(rawValue) {
  const value = rawValue.trim();

  if (value.length === 0) {
    return {
      valid: true,
      empty: true,
      quoted: false
    };
  }

  const quote = value[0];

  if (
    quote !== '"' &&
    quote !== "'" &&
    quote !== '`'
  ) {
    return {
      valid: true,
      empty: value.replace(/\s+#.*$/, '').trim().length === 0,
      quoted: false
    };
  }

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
      const trailing = value.slice(index + 1).trim();

      if (
        trailing.length > 0 &&
        !trailing.startsWith('#')
      ) {
        return {
          valid: false,
          empty: false,
          quoted: true
        };
      }

      return {
        valid: true,
        empty: value.slice(1, index).length === 0,
        quoted: true
      };
    }

    escaped = false;
  }

  return {
    valid: false,
    empty: false,
    quoted: true
  };
}

// =============================================================================
// FILE ANALYSIS
// =============================================================================

export function analyzeEnvironmentContent(content) {
  if (typeof content !== 'string') {
    throw new EnvironmentRepairError(
      'Environment content must be a string.',
      { code: 'INVALID_CONTENT' }
    );
  }

  const lines = content.split(/\r?\n/);

  const issues = [];
  const variables = new Map();

  let totalDeclarations = 0;
  let ignoredLines = 0;

  let multilineVariable = null;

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
        severity: 'error',
        line: lineNumber
      });

      continue;
    }

    if (multilineVariable) {
      const combined = `${multilineVariable.raw}\n${line}`;

      const inspected = inspectQuotedValue(combined);

      if (inspected.valid) {
        multilineVariable = null;
      } else {
        multilineVariable.raw = combined;
      }

      continue;
    }

    const assignment = getAssignment(line);

    if (assignment.type === 'ignored') {
      ignoredLines += 1;
      continue;
    }

    if (assignment.type === 'missing_assignment') {
      issues.push({
        code: 'MISSING_ASSIGNMENT_OPERATOR',
        severity: 'error',
        line: lineNumber
      });

      continue;
    }

    if (assignment.type === 'invalid_name') {
      issues.push({
        code: 'INVALID_VARIABLE_NAME',
        severity: 'error',
        line: lineNumber
      });

      continue;
    }

    totalDeclarations += 1;

    const {
      name,
      rawValue
    } = assignment;

    if (variables.has(name)) {
      issues.push({
        code: 'DUPLICATE_VARIABLE',
        severity: 'warning',
        variable: name,
        line: lineNumber,
        firstLine: variables.get(name).line
      });
    } else {
      variables.set(name, {
        line: lineNumber,
        sensitive: isSensitiveVariable(name)
      });
    }

    const inspected = inspectQuotedValue(rawValue);

    if (!inspected.valid) {
      multilineVariable = {
        name,
        line: lineNumber,
        raw: rawValue
      };

      continue;
    }

    if (inspected.empty) {
      issues.push({
        code: 'EMPTY_VALUE',
        severity: 'warning',
        variable: name,
        line: lineNumber,
        sensitive: isSensitiveVariable(name)
      });
    }
  }

  if (multilineVariable) {
    issues.push({
      code: 'UNTERMINATED_QUOTED_VALUE',
      severity: 'error',
      variable: multilineVariable.name,
      line: multilineVariable.line
    });
  }

  return {
    lineCount: lines.length,
    totalDeclarations,
    uniqueVariables: variables.size,
    ignoredLines,
    variables: [...variables.entries()].map(
      ([name, metadata]) => ({
        name,
        ...metadata
      })
    ),
    issues,
    issueCounts: {
      errors: issues.filter(
        (issue) => issue.severity === 'error'
      ).length,
      warnings: issues.filter(
        (issue) => issue.severity === 'warning'
      ).length
    }
  };
}

// =============================================================================
// REPAIR PLANNING
// =============================================================================

export function createRepairPlan(content) {
  const analysis = analyzeEnvironmentContent(content);

  const lines = content.split(/\r?\n/);

  const actions = [];

  for (const issue of analysis.issues) {
    switch (issue.code) {
      case 'DUPLICATE_VARIABLE':
        actions.push({
          action: 'manual_review',
          reason: 'Duplicate declarations may have different intended values.',
          line: issue.line,
          variable: issue.variable
        });
        break;

      case 'EMPTY_VALUE':
        actions.push({
          action: 'manual_review',
          reason: 'An empty value cannot be safely replaced without configuration context.',
          line: issue.line,
          variable: issue.variable
        });
        break;

      case 'INVALID_VARIABLE_NAME':
        actions.push({
          action: 'manual_review',
          reason: 'The intended variable name cannot be inferred safely.',
          line: issue.line
        });
        break;

      case 'MISSING_ASSIGNMENT_OPERATOR':
        actions.push({
          action: 'manual_review',
          reason: 'The intended assignment value is unknown.',
          line: issue.line
        });
        break;

      case 'UNTERMINATED_QUOTED_VALUE':
        actions.push({
          action: 'manual_review',
          reason: 'Automatically closing a quote could change the intended value.',
          line: issue.line,
          variable: issue.variable
        });
        break;

      case 'LINE_TOO_LONG':
        actions.push({
          action: 'manual_review',
          reason: 'Line exceeds the configured maximum length.',
          line: issue.line
        });
        break;

      default:
        actions.push({
          action: 'manual_review',
          reason: 'Unrecognized repair condition.',
          line: issue.line
        });
    }
  }

  return {
    policy: POLICY,
    totalLines: lines.length,
    issuesFound: analysis.issues.length,
    automaticRepairs: 0,
    manualReviewRequired: actions.length,
    actions
  };
}

// =============================================================================
// BACKUP CREATION
// =============================================================================

async function createSecureDirectory(directoryPath) {
  await mkdir(directoryPath, {
    recursive: true,
    mode: 0o700
  });

  const stats = await lstat(directoryPath);

  if (
    stats.isSymbolicLink() ||
    !stats.isDirectory()
  ) {
    throw new EnvironmentRepairError(
      'Backup or report directory is not a safe directory.',
      { code: 'UNSAFE_OUTPUT_DIRECTORY' }
    );
  }

  await import('node:fs/promises').then(
    ({ chmod }) => chmod(directoryPath, 0o700)
  );
}

async function createBackup(
  sourcePath,
  backupDirectory,
  filename
) {
  await createSecureDirectory(backupDirectory);

  const backupFilename =
    `${filename}.${createTimestamp()}.${crypto.randomUUID()}.bak`;

  const backupPath = path.join(
    backupDirectory,
    backupFilename
  );

  await copyFile(
    sourcePath,
    backupPath,
    constants.COPYFILE_EXCL
  );

  const { chmod } = await import('node:fs/promises');

  await chmod(backupPath, 0o600);

  return backupPath;
}

// =============================================================================
// ATOMIC FILE WRITING
// =============================================================================

async function writeFileAtomically(
  destinationPath,
  content,
  mode = 0o600
) {
  const directory = path.dirname(destinationPath);

  await createSecureDirectory(directory);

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
  } catch (cause) {
    await handle?.close().catch(() => {});
    await unlink(temporaryPath).catch(() => {});

    throw new EnvironmentRepairError(
      'Unable to write repair output atomically.',
      {
        code: 'ATOMIC_WRITE_FAILED',
        cause
      }
    );
  }
}

// =============================================================================
// SANITIZED REPORT
// =============================================================================

function createRepairReport(fileResults, options) {
  const issues = fileResults.flatMap(
    (result) => result.analysis.issues.map(
      (issue) => ({
        file: result.filename,
        ...issue
      })
    )
  );

  return {
    policy: POLICY,
    generatedAt: new Date().toISOString(),
    mode: options.apply ? 'apply' : 'dry-run',
    projectRoot: options.includeRoot
      ? options.root
      : undefined,
    summary: {
      filesScanned: fileResults.length,
      filesWithIssues: fileResults.filter(
        (result) => result.analysis.issues.length > 0
      ).length,
      totalIssues: issues.length,
      errors: issues.filter(
        (issue) => issue.severity === 'error'
      ).length,
      warnings: issues.filter(
        (issue) => issue.severity === 'warning'
      ).length,
      automaticRepairs: 0,
      manualReviewRequired: issues.length
    },
    files: fileResults.map((result) => ({
      filename: result.filename,
      sizeBytes: result.sizeBytes,
      sha256: result.sha256,
      lineCount: result.analysis.lineCount,
      totalDeclarations: result.analysis.totalDeclarations,
      uniqueVariables: result.analysis.uniqueVariables,
      issueCount: result.analysis.issues.length,
      backup: result.backup
        ? path.basename(result.backup)
        : null,
      repairPlan: result.plan
    })),
    issues
  };
}

// =============================================================================
// MAIN REPAIR ENGINE
// =============================================================================

export async function repairEnvironment(options = {}) {
  const root = path.resolve(
    options.root || DEFAULT_PROJECT_ROOT
  );

  let rootRealPath;

  try {
    rootRealPath = await realpath(root);
  } catch (cause) {
    throw new EnvironmentRepairError(
      'Project root could not be resolved.',
      {
        code: 'PROJECT_ROOT_NOT_FOUND',
        cause
      }
    );
  }

  const apply = options.apply === true;

  const reportDirectory = path.resolve(
    options.reportDirectory || DEFAULT_REPORT_DIRECTORY
  );

  const backupDirectory = path.resolve(
    options.backupDirectory || DEFAULT_BACKUP_DIRECTORY
  );

  if (
    !isInsideDirectory(rootRealPath, reportDirectory) ||
    !isInsideDirectory(rootRealPath, backupDirectory)
  ) {
    throw new EnvironmentRepairError(
      'Report and backup directories must remain inside the project root.',
      { code: 'OUTPUT_PATH_OUTSIDE_PROJECT' }
    );
  }

  const filenames = options.filenames
    ? options.filenames.map(validateEnvironmentFilename)
    : await discoverEnvironmentFiles(rootRealPath);

  if (filenames.length > LIMITS.maxFiles) {
    throw new EnvironmentRepairError(
      'Environment file count exceeds the permitted limit.',
      { code: 'FILE_COUNT_LIMIT_EXCEEDED' }
    );
  }

  const results = [];

  let totalBytes = 0;

  for (const filename of filenames) {
    const filePath = path.resolve(
      rootRealPath,
      filename
    );

    const file = await readEnvironmentFile(
      filePath,
      rootRealPath
    );

    totalBytes += file.sizeBytes;

    if (totalBytes > LIMITS.maxTotalBytes) {
      throw new EnvironmentRepairError(
        'Combined environment files exceed the permitted size.',
        { code: 'TOTAL_SIZE_LIMIT_EXCEEDED' }
      );
    }

    const analysis = analyzeEnvironmentContent(
      file.content
    );

    const plan = createRepairPlan(
      file.content
    );

    const result = {
      filename,
      filePath,
      sizeBytes: file.sizeBytes,
      mode: file.mode,
      sha256: createHash(file.content),
      analysis,
      plan,
      backup: null
    };

    if (
      apply &&
      analysis.issues.length > 0
    ) {
      result.backup = await createBackup(
        filePath,
        backupDirectory,
        filename
      );

      // No automatic content mutation is performed.
      // Every detected issue requires semantic review.
    }

    results.push(result);
  }

  const report = createRepairReport(
    results,
    {
      apply,
      root: rootRealPath,
      includeRoot: options.includeRoot === true
    }
  );

  if (options.writeReport !== false) {
    const reportName =
      `environment-repair-${createTimestamp()}.json`;

    const reportPath = path.join(
      reportDirectory,
      reportName
    );

    await writeFileAtomically(
      reportPath,
      `${JSON.stringify(report, null, 2)}\n`,
      0o600
    );

    report.reportPath = reportName;
  }

  return report;
}

// =============================================================================
// CLI
// =============================================================================

function parseArguments(args) {
  const options = {
    root: DEFAULT_PROJECT_ROOT,
    apply: false,
    writeReport: true,
    includeRoot: false,
    filenames: null
  };

  for (
    let index = 0;
    index < args.length;
    index += 1
  ) {
    const argument = args[index];

    if (argument === '--apply') {
      options.apply = true;
      continue;
    }

    if (argument === '--dry-run') {
      options.apply = false;
      continue;
    }

    if (argument === '--no-report') {
      options.writeReport = false;
      continue;
    }

    if (argument === '--include-root') {
      options.includeRoot = true;
      continue;
    }

    if (
      argument === '--root' ||
      argument === '--file'
    ) {
      const value = args[index + 1];

      if (!value || value.startsWith('--')) {
        throw new EnvironmentRepairError(
          `Missing value for ${argument}.`,
          { code: 'INVALID_ARGUMENT' }
        );
      }

      if (argument === '--root') {
        options.root = value;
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

    throw new EnvironmentRepairError(
      `Unsupported argument: ${argument}`,
      { code: 'INVALID_ARGUMENT' }
    );
  }

  return options;
}

function printHelp() {
  process.stdout.write(`
MedOrbits Environment Repair Engine

Usage:
  node tools/environment/environment-repair.js [options]

Options:
  --root <directory>   Project root directory.
  --file <filename>    Inspect a specific .env file. Repeatable.
  --dry-run            Analyze without creating backups.
  --apply              Create backups before repair workflow.
  --no-report          Do not write a JSON report.
  --include-root       Include project root in the report.
  --help               Show this help.

Safety:
  - No automatic secret generation.
  - No automatic duplicate deletion.
  - No automatic replacement of empty values.
  - No source file modifications.
  - No environment values in reports or logs.

Note:
  --apply currently enables backup creation for files with issues.
  It does not automatically rewrite environment files.
`);
}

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
    logInfo(`Mode: ${options.apply ? 'apply with backup' : 'dry-run'}`);

    const report = await repairEnvironment(options);

    logInfo(`Files scanned: ${report.summary.filesScanned}`);
    logInfo(`Files with issues: ${report.summary.filesWithIssues}`);
    logInfo(`Total issues: ${report.summary.totalIssues}`);
    logInfo(`Errors: ${report.summary.errors}`);
    logInfo(`Warnings: ${report.summary.warnings}`);

    if (report.reportPath) {
      logInfo(`Report created: ${report.reportPath}`);
    }

    if (options.apply) {
      logWarning(
        'No environment file contents were automatically modified.'
      );
    }

    if (report.summary.errors > 0) {
      process.exitCode = 1;
    }
  } catch (cause) {
    const message =
      cause instanceof EnvironmentRepairError
        ? cause.message
        : 'Unexpected environment repair failure.';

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
