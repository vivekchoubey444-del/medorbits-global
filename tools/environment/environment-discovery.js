
/**
 * =============================================================================
 * MEDORBITS GLOBAL | ENVIRONMENT DISCOVERY ENGINE
 * =============================================================================
 *
 * File:
 *   /tools/environment/environment-discovery.js
 *
 * Policy:
 *   MO-ENVIRONMENT-DISCOVERY-001
 *
 * Version:
 *   1.0.0
 *
 * Runtime:
 *   Node.js >=22.19.0
 *
 * PURPOSE
 *   - Discover environment configuration files.
 *   - Inspect runtime and package environment requirements.
 *   - Identify missing required environment variables.
 *   - Identify duplicate variable declarations.
 *   - Identify potentially exposed credentials without displaying values.
 *   - Inspect environment file permissions.
 *   - Detect conflicting environment configuration files.
 *   - Generate sanitized JSON discovery reports.
 *   - Support CI-friendly strict mode and dry-run execution.
 *
 * SECURITY
 *   - Never prints environment variable values.
 *   - Never includes secret values in reports.
 *   - Does not execute discovered scripts.
 *   - Does not follow symbolic links.
 *   - Does not modify environment configuration files.
 *   - Excludes dependencies, build output and backup directories.
 *
 * USAGE
 *   node tools/environment/environment-discovery.js
 *   node tools/environment/environment-discovery.js --dry-run
 *   node tools/environment/environment-discovery.js --strict
 *   node tools/environment/environment-discovery.js --root /path/to/project
 *   node tools/environment/environment-discovery.js --json
 *
 * OPTIONAL ENVIRONMENT
 *   MEDORBITS_ENV_DISCOVERY_ROOT
 *   MEDORBITS_ENV_DISCOVERY_OUTPUT
 *   MEDORBITS_ENV_DISCOVERY_MAX_FILES
 *
 * =============================================================================
 */

import {
  createHash
} from 'node:crypto';

import {
  access,
  mkdir,
  open,
  readdir,
  stat
} from 'node:fs/promises';

import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

// =============================================================================
// CONSTANTS
// =============================================================================

const POLICY = Object.freeze({
  id: 'MO-ENVIRONMENT-DISCOVERY-001',
  version: '1.0.0',
  reportVersion: '1.0.0'
});

const SCRIPT_DIRECTORY = path.dirname(
  fileURLToPath(import.meta.url)
);

const DEFAULT_PROJECT_ROOT = path.resolve(
  SCRIPT_DIRECTORY,
  '../..'
);

const DEFAULT_REPORT_DIRECTORY = path.resolve(
  SCRIPT_DIRECTORY,
  '../../reports/environment'
);

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const MAX_TOTAL_BYTES = 20 * 1024 * 1024;

const DEFAULT_MAX_FILES = 500;

const EXCLUDED_DIRECTORIES = new Set([
  '.git',
  '.hg',
  '.svn',
  'node_modules',
  'vendor',
  'dist',
  'build',
  'coverage',
  '.next',
  '.nuxt',
  '.output',
  '.cache',
  '.turbo',
  '.vercel',
  '.netlify',
  '.medorbits-backups',
  'backups',
  'backup'
]);

const ENVIRONMENT_FILENAMES = new Set([
  '.env',
  '.env.local',
  '.env.development',
  '.env.development.local',
  '.env.test',
  '.env.test.local',
  '.env.production',
  '.env.production.local',
  '.env.staging',
  '.env.staging.local',
  '.env.example',
  '.env.sample',
  '.env.template',
  '.env.defaults',
  '.env.dist'
]);

const EXCLUDED_ENVIRONMENT_SUFFIXES = [
  '.example',
  '.sample',
  '.template',
  '.defaults',
  '.dist'
];

const SECRET_NAME_PATTERN =
  /(?:SECRET|PASSWORD|PASSWD|TOKEN|PRIVATE[_-]?KEY|API[_-]?KEY|ACCESS[_-]?KEY|CLIENT[_-]?SECRET|CREDENTIAL|DATABASE[_-]?URL|CONNECTION[_-]?STRING|WEBHOOK[_-]?SECRET)/i;

const PLACEHOLDER_PATTERN =
  /^(?:YOUR_|CHANGE_ME|CHANGEME|REPLACE_ME|REPLACE_WITH_|<.*>|\$\{.*\})/i;

const VALID_VARIABLE_NAME =
  /^[A-Za-z_][A-Za-z0-9_]*$/;

// =============================================================================
// ERRORS
// =============================================================================

class EnvironmentDiscoveryError extends Error {
  constructor(message, options = {}) {
    super(message, options);
    this.name = 'EnvironmentDiscoveryError';
    this.code = options.code || 'ENV_DISCOVERY_ERROR';
  }
}

// =============================================================================
// LOGGING
// =============================================================================

function info(message) {
  process.stdout.write(`[ENV-DISCOVERY] INFO: ${message}\n`);
}

function warning(message) {
  process.stderr.write(`[ENV-DISCOVERY] WARNING: ${message}\n`);
}

function error(message) {
  process.stderr.write(`[ENV-DISCOVERY] ERROR: ${message}\n`);
}

// =============================================================================
// ARGUMENT PARSING
// =============================================================================

function parseArguments(argv) {
  const options = {
    root:
      process.env.MEDORBITS_ENV_DISCOVERY_ROOT ||
      DEFAULT_PROJECT_ROOT,

    output:
      process.env.MEDORBITS_ENV_DISCOVERY_OUTPUT ||
      DEFAULT_REPORT_DIRECTORY,

    maxFiles: DEFAULT_MAX_FILES,
    dryRun: false,
    strict: false,
    json: false,
    help: false
  };

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];

    if (argument === '--dry-run') {
      options.dryRun = true;
      continue;
    }

    if (argument === '--strict') {
      options.strict = true;
      continue;
    }

    if (argument === '--json') {
      options.json = true;
      continue;
    }

    if (argument === '--help' || argument === '-h') {
      options.help = true;
      continue;
    }

    if (
      argument === '--root' ||
      argument === '--output' ||
      argument === '--max-files'
    ) {
      const value = argv[index + 1];

      if (!value || value.startsWith('--')) {
        throw new EnvironmentDiscoveryError(
          `Missing value for ${argument}.`,
          { code: 'INVALID_ARGUMENT' }
        );
      }

      if (argument === '--root') {
        options.root = value;
      } else if (argument === '--output') {
        options.output = value;
      } else {
        const parsed = Number(value);

        if (
          !Number.isSafeInteger(parsed) ||
          parsed < 1 ||
          parsed > 10000
        ) {
          throw new EnvironmentDiscoveryError(
            '--max-files must be between 1 and 10000.',
            { code: 'INVALID_ARGUMENT' }
          );
        }

        options.maxFiles = parsed;
      }

      index += 1;
      continue;
    }

    throw new EnvironmentDiscoveryError(
      `Unsupported argument: ${argument}`,
      { code: 'INVALID_ARGUMENT' }
    );
  }

  options.root = path.resolve(options.root);
  options.output = path.resolve(options.output);

  return options;
}

// =============================================================================
// HELP
// =============================================================================

function printHelp() {
  process.stdout.write(`
MedOrbits Environment Discovery Engine

Usage:
  node tools/environment/environment-discovery.js [options]

Options:
  --root <directory>       Project root.
  --output <directory>     JSON report directory.
  --max-files <number>     Maximum files to inspect.
  --dry-run                Do not write a report.
  --strict                 Fail on required configuration issues.
  --json                   Print sanitized JSON report.
  --help, -h               Display help.

Security:
  Secret values are never displayed or written to reports.
`);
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

function shouldExcludeDirectory(name) {
  return EXCLUDED_DIRECTORIES.has(name);
}

function isEnvironmentFile(filename) {
  if (!filename.startsWith('.env')) {
    return false;
  }

  if (EXCLUDED_ENVIRONMENT_SUFFIXES.some(
    (suffix) => filename.endsWith(suffix)
  )) {
    return ENVIRONMENT_FILENAMES.has(filename);
  }

  return (
    filename === '.env' ||
    filename.startsWith('.env.')
  );
}

// =============================================================================
// HASHING
// =============================================================================

function sha256(value) {
  return createHash('sha256')
    .update(value)
    .digest('hex');
}

// =============================================================================
// RUNTIME DISCOVERY
// =============================================================================

function discoverRuntime() {
  return {
    node: {
      version: process.version,
      major: Number(process.versions.node.split('.')[0]),
      supported: Number(process.versions.node.split('.')[0]) >= 22
    },
    npm: {
      version: process.env.npm_config_user_agent
        ?.match(/npm\/([0-9.]+)/)?.[1] || null
    },
    platform: process.platform,
    architecture: process.arch,
    operatingSystem: os.type(),
    operatingSystemRelease: os.release(),
    processId: process.pid,
    timezone: Intl.DateTimeFormat()
      .resolvedOptions()
      .timeZone
  };
}

// =============================================================================
// PACKAGE DISCOVERY
// =============================================================================

async function readJsonFile(filePath) {
  let content;

  try {
    content = await open(filePath, 'r');
    const buffer = await content.readFile();

    return JSON.parse(buffer.toString('utf8'));
  } catch (cause) {
    throw new EnvironmentDiscoveryError(
      `Unable to read or parse JSON configuration: ${path.basename(filePath)}`,
      {
        code: 'JSON_READ_FAILED',
        cause
      }
    );
  } finally {
    await content?.close().catch(() => {});
  }
}

async function discoverPackageConfiguration(root) {
  const packagePath = path.join(root, 'package.json');

  try {
    await access(packagePath);
  } catch {
    return {
      found: false,
      engines: null,
      packageManager: null,
      packageName: null,
      packageVersion: null,
      issues: ['PACKAGE_JSON_NOT_FOUND']
    };
  }

  const packageData = await readJsonFile(packagePath);

  return {
    found: true,
    packageName:
      typeof packageData.name === 'string'
        ? packageData.name
        : null,
    packageVersion:
      typeof packageData.version === 'string'
        ? packageData.version
        : null,
    engines:
      packageData.engines &&
      typeof packageData.engines === 'object'
        ? packageData.engines
        : null,
    packageManager:
      typeof packageData.packageManager === 'string'
        ? packageData.packageManager
        : null,
    issues: []
  };
}

// =============================================================================
// ENVIRONMENT DECLARATION PARSER
// =============================================================================

function parseEnvironmentContent(content) {
  const declarations = [];
  const issues = [];

  const lines = content.split(/\r?\n/);
  const seen = new Map();

  for (let index = 0; index < lines.length; index += 1) {
    const originalLine = lines[index];
    const trimmed = originalLine.trim();

    if (
      trimmed === '' ||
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
        code: 'INVALID_ENVIRONMENT_DECLARATION',
        line: index + 1
      });
      continue;
    }

    const variableName = normalized
      .slice(0, separator)
      .trim();

    if (!VALID_VARIABLE_NAME.test(variableName)) {
      issues.push({
        code: 'INVALID_VARIABLE_NAME',
        line: index + 1
      });
      continue;
    }

    const previousLine = seen.get(variableName);

    if (previousLine !== undefined) {
      issues.push({
        code: 'DUPLICATE_VARIABLE',
        variable: variableName,
        firstLine: previousLine,
        duplicateLine: index + 1
      });
    } else {
      seen.set(variableName, index + 1);
    }

    const rawValue = normalized
      .slice(separator + 1)
      .trim();

    const isEmpty = rawValue.length === 0;

    const isPlaceholder =
      PLACEHOLDER_PATTERN.test(rawValue);

    declarations.push({
      name: variableName,
      line: index + 1,
      empty: isEmpty,
      placeholder: isPlaceholder,
      sensitive: SECRET_NAME_PATTERN.test(variableName)
    });
  }

  return {
    declarations,
    issues
  };
}

// =============================================================================
// REQUIRED VARIABLE POLICY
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
  'SMTP_PORT',
  'SMTP_USER',
  'SMTP_PASSWORD',
  'SENTRY_DSN'
]);

function buildVariableInventory(fileResults) {
  const names = new Map();

  for (const file of fileResults) {
    for (const declaration of file.declarations) {
      if (!names.has(declaration.name)) {
        names.set(declaration.name, {
          name: declaration.name,
          occurrences: 0,
          files: [],
          sensitive: declaration.sensitive
        });
      }

      const item = names.get(declaration.name);

      item.occurrences += 1;
      item.files.push(file.path);
    }
  }

  const inventory = [...names.values()]
    .sort((a, b) => a.name.localeCompare(b.name));

  const declaredNames = new Set(
    inventory.map((item) => item.name)
  );

  return {
    variables: inventory,
    required: REQUIRED_VARIABLES.map((name) => ({
      name,
      declared: declaredNames.has(name),
      classification: 'required'
    })),
    optional: OPTIONAL_VARIABLES.map((name) => ({
      name,
      declared: declaredNames.has(name),
      classification: 'optional'
    }))
  };
}

// =============================================================================
// FILE DISCOVERY
// =============================================================================

async function discoverFiles(root, output, maxFiles) {
  const results = [];
  let totalBytes = 0;

  async function walk(directory) {
    const entries = await readdir(directory, {
      withFileTypes: true
    });

    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      const absolutePath = path.join(directory, entry.name);

      if (entry.isSymbolicLink()) {
        continue;
      }

      if (entry.isDirectory()) {
        if (shouldExcludeDirectory(entry.name)) {
          continue;
        }

        if (isPathInside(absolutePath, output)) {
          continue;
        }

        await walk(absolutePath);
        continue;
      }

      if (
        !entry.isFile() ||
        !isEnvironmentFile(entry.name)
      ) {
        continue;
      }

      const fileStats = await stat(absolutePath);

      if (!fileStats.isFile()) {
        continue;
      }

      if (fileStats.size > MAX_FILE_BYTES) {
        throw new EnvironmentDiscoveryError(
          `Environment file exceeds size limit: ${path.relative(root, absolutePath)}`,
          { code: 'FILE_SIZE_LIMIT_EXCEEDED' }
        );
      }

      totalBytes += fileStats.size;

      if (totalBytes > MAX_TOTAL_BYTES) {
        throw new EnvironmentDiscoveryError(
          'Total environment file size exceeds the discovery limit.',
          { code: 'TOTAL_SIZE_LIMIT_EXCEEDED' }
        );
      }

      results.push({
        absolutePath,
        relativePath: path.relative(root, absolutePath),
        size: fileStats.size,
        mode: fileStats.mode & 0o777,
        modifiedAt: fileStats.mtime.toISOString()
      });

      if (results.length > maxFiles) {
        throw new EnvironmentDiscoveryError(
          'Maximum environment file count exceeded.',
          { code: 'FILE_COUNT_LIMIT_EXCEEDED' }
        );
      }
    }
  }

  await walk(root);

  return results.sort((a, b) =>
    a.relativePath.localeCompare(b.relativePath)
  );
}

// =============================================================================
// ENVIRONMENT FILE INSPECTION
// =============================================================================

async function inspectEnvironmentFile(file, root) {
  let handle;

  try {
    handle = await open(file.absolutePath, 'r');

    const fileStats = await handle.stat();

    if (!fileStats.isFile()) {
      throw new Error('Not a regular file.');
    }

    if (fileStats.size > MAX_FILE_BYTES) {
      throw new Error('File exceeds permitted size.');
    }

    const content = await handle.readFile();

    const text = content.toString('utf8');

    const parsed = parseEnvironmentContent(text);

    const relativePath = path.relative(
      root,
      file.absolutePath
    ).split(path.sep).join('/');

    const isExample = EXCLUDED_ENVIRONMENT_SUFFIXES.some(
      (suffix) => file.absolutePath.endsWith(suffix)
    );

    const permissionIssues = [];

    if (
      process.platform !== 'win32' &&
      !isExample &&
      (fileStats.mode & 0o077) !== 0
    ) {
      permissionIssues.push({
        code: 'ENVIRONMENT_FILE_TOO_PERMISSIVE',
        mode: (fileStats.mode & 0o777)
          .toString(8)
          .padStart(3, '0')
      });
    }

    return {
      path: relativePath,
      name: path.basename(file.absolutePath),
      sizeBytes: content.length,
      checksumSha256: sha256(content),
      modifiedAt: fileStats.mtime.toISOString(),
      permissions: {
        octal: (fileStats.mode & 0o777)
          .toString(8)
          .padStart(3, '0'),
        secure: permissionIssues.length === 0
      },
      fileType: isExample ? 'template' : 'environment',
      declarationCount: parsed.declarations.length,
      declarations: parsed.declarations,
      issues: [
        ...parsed.issues,
        ...permissionIssues
      ]
    };
  } catch (cause) {
    throw new EnvironmentDiscoveryError(
      `Unable to inspect environment file: ${file.relativePath}`,
      {
        code: 'ENVIRONMENT_FILE_INSPECTION_FAILED',
        cause
      }
    );
  } finally {
    await handle?.close().catch(() => {});
  }
}

// =============================================================================
// DISCOVERY ANALYSIS
// =============================================================================

function analyzeDiscovery(fileResults, inventory) {
  const issues = [];

  const actualFiles = fileResults.filter(
    (file) => file.fileType === 'environment'
  );

  if (actualFiles.length === 0) {
    issues.push({
      severity: 'warning',
      code: 'NO_ACTIVE_ENVIRONMENT_FILES'
    });
  }

  for (const file of fileResults) {
    for (const fileIssue of file.issues) {
      issues.push({
        severity:
          fileIssue.code === 'ENVIRONMENT_FILE_TOO_PERMISSIVE'
            ? 'high'
            : 'warning',
        file: file.path,
        ...fileIssue
      });
    }
  }

  for (const variable of inventory.required) {
    if (!variable.declared) {
      issues.push({
        severity: 'high',
        code: 'REQUIRED_VARIABLE_NOT_DECLARED',
        variable: variable.name
      });
    }
  }

  for (const file of actualFiles) {
    for (const declaration of file.declarations) {
      if (
        declaration.sensitive &&
        declaration.empty
      ) {
        issues.push({
          severity: 'high',
          code: 'SENSITIVE_VARIABLE_EMPTY',
          file: file.path,
          variable: declaration.name
        });
      }

      if (
        declaration.sensitive &&
        declaration.placeholder
      ) {
        issues.push({
          severity: 'medium',
          code: 'SENSITIVE_VARIABLE_PLACEHOLDER',
          file: file.path,
          variable: declaration.name
        });
      }
    }
  }

  return {
    issueCount: issues.length,
    high: issues.filter(
      (issue) => issue.severity === 'high'
    ).length,
    medium: issues.filter(
      (issue) => issue.severity === 'medium'
    ).length,
    warnings: issues.filter(
      (issue) => issue.severity === 'warning'
    ).length,
    issues
  };
}

// =============================================================================
// SANITIZED REPORT
// =============================================================================

function createReport({
  root,
  runtime,
  packageConfiguration,
  fileResults,
  inventory,
  analysis
}) {
  return {
    reportId: `MO-ENV-DISCOVERY-${Date.now()}`,
    policy: POLICY,
    generatedAt: new Date().toISOString(),
    project: {
      root,
      package: packageConfiguration
    },
    runtime,
    summary: {
      environmentFilesDiscovered: fileResults.length,
      environmentVariablesDiscovered:
        inventory.variables.length,
      requiredVariablesDeclared:
        inventory.required.filter((item) => item.declared).length,
      requiredVariablesMissing:
        inventory.required.filter((item) => !item.declared).length,
      issues: analysis.issueCount,
      highSeverityIssues: analysis.high,
      mediumSeverityIssues: analysis.medium,
      warnings: analysis.warnings
    },
    files: fileResults,
    variableInventory: inventory,
    analysis,
    security: {
      secretValuesIncluded: false,
      environmentValuesExported: false,
      symbolicLinksFollowed: false,
      scriptsExecuted: false,
      filesModified: false
    }
  };
}

// =============================================================================
// REPORT WRITER
// =============================================================================

async function writeReport(outputDirectory, report) {
  await mkdir(outputDirectory, {
    recursive: true,
    mode: 0o700
  });

  const filename =
    `environment-discovery-${Date.now()}.json`;

  const destination = path.join(
    outputDirectory,
    filename
  );

  const temporary = `${destination}.tmp`;

  const content = JSON.stringify(report, null, 2);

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

    const { rename } = await import('node:fs/promises');

    await rename(temporary, destination);

    return destination;
  } catch (cause) {
    await handle?.close().catch(() => {});

    throw new EnvironmentDiscoveryError(
      'Unable to write environment discovery report.',
      {
        code: 'REPORT_WRITE_FAILED',
        cause
      }
    );
  }
}

// =============================================================================
// MAIN DISCOVERY ENGINE
// =============================================================================

async function runDiscovery(options) {
  const rootStats = await stat(options.root);

  if (!rootStats.isDirectory()) {
    throw new EnvironmentDiscoveryError(
      'Project root must be a directory.',
      { code: 'INVALID_ROOT' }
    );
  }

  if (options.output === options.root) {
    throw new EnvironmentDiscoveryError(
      'Report directory cannot be the project root.',
      { code: 'INVALID_OUTPUT_DIRECTORY' }
    );
  }

  info(`Project root: ${options.root}`);

  const runtime = discoverRuntime();

  const packageConfiguration =
    await discoverPackageConfiguration(options.root);

  const discoveredFiles = await discoverFiles(
    options.root,
    options.output,
    options.maxFiles
  );

  info(`Environment files discovered: ${discoveredFiles.length}`);

  const fileResults = [];

  for (const file of discoveredFiles) {
    const result = await inspectEnvironmentFile(
      file,
      options.root
    );

    fileResults.push(result);

    info(
      `Inspected ${result.path}: ${result.declarationCount} declarations`
    );
  }

  const inventory = buildVariableInventory(
    fileResults.filter(
      (file) => file.fileType === 'environment'
    )
  );

  const analysis = analyzeDiscovery(
    fileResults,
    inventory
  );

  const report = createReport({
    root: options.root,
    runtime,
    packageConfiguration,
    fileResults,
    inventory,
    analysis
  });

  if (options.json) {
    process.stdout.write(
      `${JSON.stringify(report, null, 2)}\n`
    );
  }

  if (options.dryRun) {
    info('Dry run completed. No report file was created.');
  } else {
    const reportPath = await writeReport(
      options.output,
      report
    );

    info(`Discovery report created: ${reportPath}`);
  }

  info(`High severity issues: ${analysis.high}`);
  info(`Medium severity issues: ${analysis.medium}`);
  info(`Warnings: ${analysis.warnings}`);

  if (options.strict && analysis.high > 0) {
    throw new EnvironmentDiscoveryError(
      'Strict discovery failed due to high-severity configuration issues.',
      { code: 'STRICT_DISCOVERY_FAILED' }
    );
  }

  return report;
}

// =============================================================================
// MAIN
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

    await runDiscovery(options);
  } catch (cause) {
    const message =
      cause instanceof EnvironmentDiscoveryError
        ? cause.message
        : 'Unexpected environment discovery failure.';

    error(message);

    process.exitCode = 1;
  }
}

// =============================================================================
// DIRECT EXECUTION GUARD
// =============================================================================

const isDirectExecution =
  process.argv[1] &&
  path.resolve(process.argv[1]) ===
    fileURLToPath(import.meta.url);

if (isDirectExecution) {
  await main();
}

// =============================================================================
// MODULE EXPORTS
// =============================================================================

export {
  POLICY,
  EnvironmentDiscoveryError,
  analyzeDiscovery,
  buildVariableInventory,
  createReport,
  discoverFiles,
  discoverPackageConfiguration,
  discoverRuntime,
  inspectEnvironmentFile,
  isEnvironmentFile,
  parseArguments,
  parseEnvironmentContent,
  runDiscovery
};
