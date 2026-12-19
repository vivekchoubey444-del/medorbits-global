'use strict';

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /migrations/scripts/validate.js
 * Version: 1.0.0
 *
 * PURPOSE
 *   - Validate migration repository structure.
 *   - Validate migration filename conventions.
 *   - Detect missing and duplicate migration versions.
 *   - Validate SQL file readability and content.
 *   - Validate transaction boundaries.
 *   - Detect unsupported psql commands.
 *   - Validate rollback file naming.
 *   - Generate SHA-256 checksums.
 *   - Produce human-readable and JSON reports.
 *
 * REQUIREMENTS
 *   - Node.js >= 20
 *   - No external dependencies.
 *
 * DIRECTORIES
 *   /migrations/
 *     001_*.sql
 *     ...
 *     020_*.sql
 *
 *     /versions/
 *       000001_initial_schema.sql
 *
 *     /rollback/
 *       000002_*.down.sql
 *       ...
 *       000021_*.down.sql
 *
 *     /scripts/
 *       migrate.js
 *       rollback.js
 *       status.js
 *       validate.js
 *
 * COMMANDS
 *   node migrations/scripts/validate.js
 *   node migrations/scripts/validate.js --strict
 *   node migrations/scripts/validate.js --json
 *   node migrations/scripts/validate.js --check-rollback
 *   node migrations/scripts/validate.js --help
 *
 * NOTE
 *   This is a static repository validator.
 *   It does not execute SQL or modify database objects.
 * =============================================================================
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

// =============================================================================
// 1. PATH CONFIGURATION
// =============================================================================

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MIGRATIONS_DIR = path.resolve(__dirname, '..');

const VERSIONS_DIR = path.join(
  MIGRATIONS_DIR,
  'versions'
);

const ROLLBACK_DIR = path.join(
  MIGRATIONS_DIR,
  'rollback'
);

const SCRIPTS_DIR = path.join(
  MIGRATIONS_DIR,
  'scripts'
);

const BOOTSTRAP_FILE = path.join(
  VERSIONS_DIR,
  '000001_initial_schema.sql'
);

// =============================================================================
// 2. VALIDATION CONFIGURATION
// =============================================================================

const EXPECTED_FIRST_MIGRATION = 1;

const EXPECTED_LAST_MIGRATION = Number.parseInt(
  process.env.MIGRATION_EXPECTED_LAST || '20',
  10
);

const REQUIRED_BOOTSTRAP_VERSION = '000001';

const ROOT_FILE_PATTERN = /^(\d{3})_([a-z0-9_-]+)\.sql$/i;

const VERSION_FILE_PATTERN = /^(\d{6})_([a-z0-9_-]+)\.sql$/i;

const ROLLBACK_FILE_PATTERN = /^(\d{6})_([a-z0-9_-]+)\.down\.sql$/i;

const REQUIRED_SCRIPT_FILES = [
  'migrate.js',
  'rollback.js',
  'status.js',
  'validate.js',
];

// =============================================================================
// 3. CLI ARGUMENTS
// =============================================================================

const args = process.argv.slice(2);

const FLAGS = Object.freeze({
  strict: args.includes('--strict'),
  json: args.includes('--json'),
  checkRollback: args.includes('--check-rollback'),
  help: args.includes('--help') || args.includes('-h'),
});

// =============================================================================
// 4. LOGGING
// =============================================================================

const COLORS = Object.freeze({
  reset: '\x1b[0m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
  gray: '\x1b[90m',
});

function log(level, message) {
  const colorMap = {
    INFO: COLORS.blue,
    SUCCESS: COLORS.green,
    WARN: COLORS.yellow,
    ERROR: COLORS.red,
  };

  const color = colorMap[level] || COLORS.reset;

  console.log(
    `${color}[MEDORBITS:VALIDATE] [${new Date().toISOString()}] [${level}]${COLORS.reset} ${message}`
  );
}

const info = (message) => log('INFO', message);
const success = (message) => log('SUCCESS', message);
const warn = (message) => log('WARN', message);
const error = (message) => log('ERROR', message);

// =============================================================================
// 5. VALIDATION RESULT MODEL
// =============================================================================

const issues = [];

const checkedFiles = [];

const migrationInventory = [];

const rollbackInventory = [];

function addIssue(
  severity,
  code,
  file,
  message,
  line = null
) {
  issues.push({
    severity,
    code,
    file: file || null,
    message,
    line,
    createdAt: new Date().toISOString(),
  });
}

function addError(code, file, message, line = null) {
  addIssue('error', code, file, message, line);
}

function addWarning(code, file, message, line = null) {
  addIssue('warning', code, file, message, line);
}

function addInfo(code, file, message) {
  addIssue('info', code, file, message);
}

function relativePath(filePath) {
  return path.relative(
    MIGRATIONS_DIR,
    filePath
  ).split(path.sep).join('/');
}

// =============================================================================
// 6. FILE SYSTEM UTILITIES
// =============================================================================

async function directoryExists(directory) {
  try {
    const stat = await fs.stat(directory);
    return stat.isDirectory();
  } catch {
    return false;
  }
}

async function fileExists(filePath) {
  try {
    const stat = await fs.stat(filePath);
    return stat.isFile();
  } catch {
    return false;
  }
}

async function readDirectory(directory) {
  try {
    return await fs.readdir(
      directory,
      { withFileTypes: true }
    );
  } catch (err) {
    addError(
      'DIRECTORY_READ_FAILED',
      relativePath(directory),
      err.message
    );

    return [];
  }
}

async function readSqlFile(filePath) {
  try {
    const buffer = await fs.readFile(filePath);

    return {
      buffer,
      content: buffer.toString('utf8'),
      checksum: crypto
        .createHash('sha256')
        .update(buffer)
        .digest('hex'),
      sizeBytes: buffer.length,
    };
  } catch (err) {
    addError(
      'FILE_READ_FAILED',
      relativePath(filePath),
      err.message
    );

    return null;
  }
}

// =============================================================================
// 7. DIRECTORY STRUCTURE VALIDATION
// =============================================================================

async function validateDirectoryStructure() {
  info('Validating migration directory structure.');

  const directories = [
    MIGRATIONS_DIR,
    VERSIONS_DIR,
    ROLLBACK_DIR,
    SCRIPTS_DIR,
  ];

  for (const directory of directories) {
    if (!(await directoryExists(directory))) {
      const required = directory !== ROLLBACK_DIR;

      if (required) {
        addError(
          'REQUIRED_DIRECTORY_MISSING',
          relativePath(directory),
          `Required directory does not exist: ${relativePath(directory)}`
        );
      } else {
        addWarning(
          'ROLLBACK_DIRECTORY_MISSING',
          relativePath(directory),
          'Rollback directory is not present. Rollback validation will be limited.'
        );
      }
    }
  }
}

// =============================================================================
// 8. REQUIRED SCRIPT VALIDATION
// =============================================================================

async function validateRequiredScripts() {
  info('Checking migration management scripts.');

  for (const fileName of REQUIRED_SCRIPT_FILES) {
    const filePath = path.join(
      SCRIPTS_DIR,
      fileName
    );

    if (!(await fileExists(filePath))) {
      addError(
        'REQUIRED_SCRIPT_MISSING',
        relativePath(filePath),
        `Required migration script is missing: ${fileName}`
      );

      continue;
    }

    const result = await readSqlFile(filePath);

    if (result) {
      checkedFiles.push({
        file: relativePath(filePath),
        type: 'script',
        sizeBytes: result.sizeBytes,
        checksum: result.checksum,
      });
    }
  }
}

// =============================================================================
// 9. BOOTSTRAP VALIDATION
// =============================================================================

async function validateBootstrap() {
  info('Validating initial schema bootstrap.');

  if (!(await fileExists(BOOTSTRAP_FILE))) {
    addError(
      'BOOTSTRAP_MISSING',
      'versions/000001_initial_schema.sql',
      'Required migration bootstrap file is missing.'
    );

    return null;
  }

  const file = await readSqlFile(BOOTSTRAP_FILE);

  if (!file) {
    return null;
  }

  const fileName = path.basename(BOOTSTRAP_FILE);

  const match = fileName.match(VERSION_FILE_PATTERN);

  if (!match) {
    addError(
      'BOOTSTRAP_FILENAME_INVALID',
      relativePath(BOOTSTRAP_FILE),
      'Bootstrap filename must use the six-digit version convention.'
    );
  } else if (match[1] !== REQUIRED_BOOTSTRAP_VERSION) {
    addError(
      'BOOTSTRAP_VERSION_INVALID',
      relativePath(BOOTSTRAP_FILE),
      `Expected bootstrap version ${REQUIRED_BOOTSTRAP_VERSION}.`
    );
  }

  const migration = {
    version: REQUIRED_BOOTSTRAP_VERSION,
    migrationName: 'initial_schema',
    fileName,
    filePath: BOOTSTRAP_FILE,
    relativePath: relativePath(BOOTSTRAP_FILE),
    checksum: file.checksum,
    sizeBytes: file.sizeBytes,
    type: 'bootstrap',
  };

  migrationInventory.push(migration);

  checkedFiles.push({
    file: migration.relativePath,
    type: 'bootstrap',
    sizeBytes: file.sizeBytes,
    checksum: file.checksum,
  });

  validateSqlContent(
    file.content,
    migration.relativePath,
    {
      requireTransaction: true,
      allowCreateExtension: true,
    }
  );

  return migration;
}

// =============================================================================
// 10. ROOT MIGRATION DISCOVERY
// =============================================================================

async function discoverRootMigrations() {
  info('Discovering root migration SQL files.');

  const entries = await readDirectory(
    MIGRATIONS_DIR
  );

  const candidates = entries
    .filter((entry) => entry.isFile())
    .filter((entry) => entry.name.endsWith('.sql'))
    .sort((a, b) => a.name.localeCompare(b.name));

  const migrations = [];

  for (const entry of candidates) {
    const match = entry.name.match(
      ROOT_FILE_PATTERN
    );

    if (!match) {
      addError(
        'MIGRATION_FILENAME_INVALID',
        entry.name,
        'Root SQL migration filename must follow NNN_descriptive_name.sql.'
      );

      continue;
    }

    const originalNumber = Number(match[1]);

    const migrationName = match[2];

    if (!Number.isSafeInteger(originalNumber) || originalNumber < 1) {
      addError(
        'MIGRATION_NUMBER_INVALID',
        entry.name,
        'Migration number must be a positive integer.'
      );

      continue;
    }

    const filePath = path.join(
      MIGRATIONS_DIR,
      entry.name
    );

    const file = await readSqlFile(filePath);

    if (!file) {
      continue;
    }

    const version = String(
      originalNumber + 1
    ).padStart(6, '0');

    const migration = {
      version,
      originalNumber,
      migrationName,
      fileName: entry.name,
      filePath,
      relativePath: relativePath(filePath),
      checksum: file.checksum,
      sizeBytes: file.sizeBytes,
      type: 'migration',
    };

    migrations.push(migration);

    migrationInventory.push(migration);

    checkedFiles.push({
      file: migration.relativePath,
      type: 'migration',
      sizeBytes: file.sizeBytes,
      checksum: file.checksum,
    });

    validateSqlContent(
      file.content,
      migration.relativePath,
      {
        requireTransaction: true,
        allowCreateExtension: false,
      }
    );
  }

  return migrations;
}

// =============================================================================
// 11. SQL COMMENT AND STRING MASKING
// =============================================================================

/**
 * Mask SQL comments and quoted strings without changing line positions.
 *
 * This is a lightweight lexical scanner, not a full PostgreSQL parser.
 * It prevents BEGIN/COMMIT words inside comments and string literals
 * from being counted as transaction statements.
 */

function maskSql(source) {
  let output = '';

  let index = 0;

  let state = 'normal';

  let dollarTag = null;

  while (index < source.length) {
    const char = source[index];
    const next = source[index + 1];

    if (state === 'normal') {
      if (char === '-' && next === '-') {
        output += '  ';
        index += 2;
        state = 'line_comment';
        continue;
      }

      if (char === '/' && next === '*') {
        output += '  ';
        index += 2;
        state = 'block_comment';
        continue;
      }

      if (char === "'") {
        output += ' ';
        index += 1;
        state = 'single_quote';
        continue;
      }

      if (char === '"') {
        output += ' ';
        index += 1;
        state = 'double_quote';
        continue;
      }

      if (char === '$') {
        const match = source
          .slice(index)
          .match(/^\$[a-zA-Z_][a-zA-Z0-9_]*\$|^\$\$/);

        if (match) {
          dollarTag = match[0];

          output += ' '.repeat(dollarTag.length);

          index += dollarTag.length;
          state = 'dollar_quote';
          continue;
        }
      }

      output += char;
      index += 1;
      continue;
    }

    if (state === 'line_comment') {
      if (char === '\n') {
        output += '\n';
        state = 'normal';
      } else {
        output += ' ';
      }

      index += 1;
      continue;
    }

    if (state === 'block_comment') {
      if (char === '*' && next === '/') {
        output += '  ';
        index += 2;
        state = 'normal';
      } else {
        output += char === '\n' ? '\n' : ' ';
        index += 1;
      }

      continue;
    }

    if (state === 'single_quote') {
      if (char === "'" && next === "'") {
        output += '  ';
        index += 2;
        continue;
      }

      if (char === "'") {
        output += ' ';
        index += 1;
        state = 'normal';
        continue;
      }

      output += char === '\n' ? '\n' : ' ';
      index += 1;
      continue;
    }

    if (state === 'double_quote') {
      if (char === '"' && next === '"') {
        output += '  ';
        index += 2;
        continue;
      }

      if (char === '"') {
        output += ' ';
        index += 1;
        state = 'normal';
        continue;
      }

      output += char === '\n' ? '\n' : ' ';
      index += 1;
      continue;
    }

    if (state === 'dollar_quote') {
      if (source.startsWith(dollarTag, index)) {
        output += ' '.repeat(dollarTag.length);
        index += dollarTag.length;
        state = 'normal';
        dollarTag = null;
      } else {
        output += char === '\n' ? '\n' : ' ';
        index += 1;
      }
    }
  }

  return {
    masked: output,
    finalState: state,
  };
}

// =============================================================================
// 12. SQL CONTENT VALIDATION
// =============================================================================

function getLineNumber(source, index) {
  return source.slice(0, index).split('\n').length;
}

function findStatements(source, pattern) {
  const matches = [];

  let match;

  while ((match = pattern.exec(source)) !== null) {
    matches.push({
      text: match[0],
      index: match.index,
      line: getLineNumber(source, match.index),
    });

    if (match.index === pattern.lastIndex) {
      pattern.lastIndex += 1;
    }
  }

  return matches;
}

function validateSqlContent(
  content,
  fileName,
  options = {}
) {
  const {
    requireTransaction = true,
    allowCreateExtension = false,
  } = options;

  if (!content || !content.trim()) {
    addError(
      'SQL_FILE_EMPTY',
      fileName,
      'SQL migration file is empty.'
    );

    return;
  }

  if (content.includes('\u0000')) {
    addError(
      'SQL_NULL_BYTE',
      fileName,
      'SQL file contains a null byte.'
    );
  }

  if (content.charCodeAt(0) === 0xFEFF) {
    addWarning(
      'SQL_BOM_PRESENT',
      fileName,
      'UTF-8 BOM detected. Prefer UTF-8 without BOM.'
    );
  }

  const { masked, finalState } = maskSql(content);

  if (finalState !== 'normal') {
    addError(
      'SQL_UNCLOSED_LITERAL_OR_COMMENT',
      fileName,
      `SQL lexical scanner ended in state: ${finalState}.`
    );
  }

  const transactionStarts = findStatements(
    masked,
    /^\s*(?:BEGIN(?:\s+WORK)?|START\s+TRANSACTION)\s*;/gim
  );

  const transactionCommits = findStatements(
    masked,
    /^\s*(?:COMMIT(?:\s+WORK)?|END(?:\s+WORK)?)\s*;/gim
  );

  const transactionRollbacks = findStatements(
    masked,
    /^\s*ROLLBACK(?:\s+WORK)?\s*;/gim
  );

  if (requireTransaction) {
    if (transactionStarts.length !== 1) {
      addError(
        'SQL_TRANSACTION_BEGIN_COUNT',
        fileName,
        `Expected exactly one transaction BEGIN; found ${transactionStarts.length}.`
      );
    }

    if (transactionCommits.length !== 1) {
      addError(
        'SQL_TRANSACTION_COMMIT_COUNT',
        fileName,
        `Expected exactly one transaction COMMIT; found ${transactionCommits.length}.`
      );
    }

    if (transactionRollbacks.length > 0) {
      addError(
        'SQL_TRANSACTION_ROLLBACK_FOUND',
        fileName,
        'Migration file contains an explicit ROLLBACK statement.',
        transactionRollbacks[0].line
      );
    }

    if (
      transactionStarts.length === 1 &&
      transactionCommits.length === 1 &&
      transactionStarts[0].index > transactionCommits[0].index
    ) {
      addError(
        'SQL_TRANSACTION_ORDER_INVALID',
        fileName,
        'COMMIT appears before BEGIN.'
      );
    }
  }

  // Reject psql meta-commands.
  const psqlCommands = findStatements(
    masked,
    /^\s*\\(?:i|ir|include|include_relative|connect|c|copy|set|echo)\b/gim
  );

  for (const command of psqlCommands) {
    addError(
      'SQL_PSQL_COMMAND_FOUND',
      fileName,
      'psql-only meta-command is not supported by the Node pg driver.',
      command.line
    );
  }

  // Check for common destructive SQL statements.
  const dangerousStatements = findStatements(
    masked,
    /\bDROP\s+(?:DATABASE|SCHEMA)\b/gi
  );

  for (const statement of dangerousStatements) {
    addWarning(
      'SQL_DESTRUCTIVE_STATEMENT',
      fileName,
      `Potentially destructive statement detected: ${statement.text.trim()}. Review manually.`,
      statement.line
    );
  }

  // CREATE EXTENSION is allowed only in bootstrap by default.
  if (!allowCreateExtension) {
    const extensionStatements = findStatements(
      masked,
      /\bCREATE\s+EXTENSION\b/gi
    );

    for (const statement of extensionStatements) {
      addWarning(
        'SQL_EXTENSION_OUTSIDE_BOOTSTRAP',
        fileName,
        'CREATE EXTENSION appears outside the bootstrap migration. Review extension ownership and deployment permissions.',
        statement.line
      );
    }
  }

  // Warn about common transaction-breaking commands.
  const transactionBreakingCommands = findStatements(
    masked,
    /^\s*(?:CREATE\s+DATABASE|DROP\s+DATABASE|VACUUM|CREATE\s+INDEX\s+CONCURRENTLY|DROP\s+INDEX\s+CONCURRENTLY)\b/gim
  );

  for (const statement of transactionBreakingCommands) {
    addError(
      'SQL_TRANSACTION_INCOMPATIBLE_COMMAND',
      fileName,
      `Command may not execute inside the migration transaction: ${statement.text.trim()}.`,
      statement.line
    );
  }

  // Require a PostgreSQL-oriented SQL file.
  const unsupportedCommands = findStatements(
    masked,
    /^\s*(?:DELIMITER|USE\s+\w+|AUTO_INCREMENT)\b/gim
  );

  for (const statement of unsupportedCommands) {
    addError(
      'SQL_NON_POSTGRESQL_SYNTAX',
      fileName,
      `Possible non-PostgreSQL syntax: ${statement.text.trim()}.`,
      statement.line
    );
  }
}

// =============================================================================
// 13. VERSION SEQUENCE VALIDATION
// =============================================================================

function validateMigrationSequence(migrations) {
  info('Validating migration sequence.');

  const seenVersions = new Map();

  for (const migration of migrations) {
    if (seenVersions.has(migration.version)) {
      addError(
        'DUPLICATE_MIGRATION_VERSION',
        migration.fileName,
        `Duplicate migration version ${migration.version}.`
      );
    } else {
      seenVersions.set(
        migration.version,
        migration.fileName
      );
    }
  }

  const root = migrations
    .filter((migration) => migration.type === 'migration')
    .sort((a, b) => a.originalNumber - b.originalNumber);

  for (let index = 0; index < root.length; index += 1) {
    const expected = index + EXPECTED_FIRST_MIGRATION;

    const actual = root[index].originalNumber;

    if (actual !== expected) {
      addError(
        'MIGRATION_SEQUENCE_GAP',
        root[index].fileName,
        `Expected migration number ${String(expected).padStart(3, '0')}, found ${String(actual).padStart(3, '0')}.`
      );
    }
  }

  if (root.length !== EXPECTED_LAST_MIGRATION) {
    addWarning(
      'MIGRATION_COUNT_MISMATCH',
      'migrations/',
      `Expected ${EXPECTED_LAST_MIGRATION} root migrations; discovered ${root.length}. Set MIGRATION_EXPECTED_LAST to change this expectation.`
    );
  }
}

// =============================================================================
// 14. MIGRATION DEPENDENCY VALIDATION
// =============================================================================

function validateMigrationDependencies(migrations) {
  info('Checking migration dependency references.');

  const availableFiles = new Set(
    migrations.map((migration) => migration.fileName)
  );

  for (const migration of migrations) {
    if (migration.type !== 'migration') {
      continue;
    }

    if (migration.originalNumber <= 1) {
      continue;
    }

    const expectedPrevious = String(
      migration.originalNumber - 1
    ).padStart(3, '0');

    const previousMigration = migrations.find(
      (item) =>
        item.type === 'migration' &&
        item.originalNumber === migration.originalNumber - 1
    );

    if (!previousMigration) {
      addError(
        'PREVIOUS_MIGRATION_MISSING',
        migration.fileName,
        `Previous migration ${expectedPrevious}_*.sql is missing.`
      );
    }

    if (!availableFiles.has(migration.fileName)) {
      addError(
        'MIGRATION_FILE_REFERENCE_INVALID',
        migration.fileName,
        'Migration file is not present in the migration inventory.'
      );
    }
  }
}

// =============================================================================
// 15. ROLLBACK FILE DISCOVERY
// =============================================================================

async function discoverRollbackFiles() {
  info('Discovering rollback SQL files.');

  if (!(await directoryExists(ROLLBACK_DIR))) {
    if (FLAGS.checkRollback) {
      addError(
        'ROLLBACK_DIRECTORY_REQUIRED',
        'rollback/',
        'Rollback directory is required when --check-rollback is enabled.'
      );
    }

    return [];
  }

  const entries = await readDirectory(
    ROLLBACK_DIR
  );

  const candidates = entries
    .filter((entry) => entry.isFile())
    .filter((entry) => entry.name.endsWith('.sql'))
    .sort((a, b) => a.name.localeCompare(b.name));

  const rollbacks = [];

  for (const entry of candidates) {
    const match = entry.name.match(
      ROLLBACK_FILE_PATTERN
    );

    if (!match) {
      addError(
        'ROLLBACK_FILENAME_INVALID',
        relativePath(path.join(ROLLBACK_DIR, entry.name)),
        'Rollback filename must follow NNNNNN_migration_name.down.sql.'
      );

      continue;
    }

    const version = match[1];

    const rollbackName = match[2];

    if (version === REQUIRED_BOOTSTRAP_VERSION) {
      addError(
        'BOOTSTRAP_ROLLBACK_PROHIBITED',
        relativePath(path.join(ROLLBACK_DIR, entry.name)),
        'The migration infrastructure bootstrap must not have a normal rollback file.'
      );

      continue;
    }

    const filePath = path.join(
      ROLLBACK_DIR,
      entry.name
    );

    const file = await readSqlFile(filePath);

    if (!file) {
      continue;
    }

    const rollback = {
      version,
      rollbackName,
      fileName: entry.name,
      filePath,
      relativePath: relativePath(filePath),
      checksum: file.checksum,
      sizeBytes: file.sizeBytes,
    };

    rollbacks.push(rollback);

    rollbackInventory.push(rollback);

    checkedFiles.push({
      file: rollback.relativePath,
      type: 'rollback',
      sizeBytes: file.sizeBytes,
      checksum: file.checksum,
    });

    validateSqlContent(
      file.content,
      rollback.relativePath,
      {
        requireTransaction: false,
      }
    );

    const masked = maskSql(file.content).masked;

    const transactionCommands = findStatements(
      masked,
      /^\s*(?:BEGIN(?:\s+WORK)?|START\s+TRANSACTION|COMMIT(?:\s+WORK)?|END(?:\s+WORK)?|ROLLBACK(?:\s+WORK)?)\s*;/gim
    );

    if (transactionCommands.length > 0) {
      addError(
        'ROLLBACK_TRANSACTION_CONTROL_FOUND',
        rollback.relativePath,
        'Rollback SQL must not contain BEGIN, COMMIT, or ROLLBACK statements. The rollback runner owns the transaction.',
        transactionCommands[0].line
      );
    }
  }

  return rollbacks;
}

// =============================================================================
// 16. ROLLBACK MAPPING VALIDATION
// =============================================================================

function expectedRollbackFileName(migration) {
  const name = migration.fileName.replace(
    /^\d{3}_/i,
    ''
  ).replace(/\.sql$/i, '');

  return `${migration.version}_${name}.down.sql`;
}

function validateRollbackMapping(migrations, rollbacks) {
  info('Validating rollback mappings.');

  const rollbackMap = new Map(
    rollbacks.map((rollback) => [
      rollback.version,
      rollback,
    ])
  );

  const rootMigrations = migrations.filter(
    (migration) => migration.type === 'migration'
  );

  for (const migration of rootMigrations) {
    const expectedName = expectedRollbackFileName(
      migration
    );

    const rollback = rollbackMap.get(
      migration.version
    );

    if (!rollback) {
      const severity = FLAGS.checkRollback
        ? 'error'
        : 'warning';

      addIssue(
        severity,
        'ROLLBACK_FILE_MISSING',
        migration.fileName,
        `No rollback file found. Expected ${expectedName}.`
      );

      continue;
    }

    if (rollback.fileName !== expectedName) {
      addError(
        'ROLLBACK_FILE_NAME_MISMATCH',
        rollback.relativePath,
        `Expected rollback filename ${expectedName}.`
      );
    }

    const normalizedRollbackName = rollback.rollbackName;

    if (
      normalizedRollbackName.toLowerCase() !==
      migration.migrationName.toLowerCase()
    ) {
      addError(
        'ROLLBACK_MIGRATION_NAME_MISMATCH',
        rollback.relativePath,
        `Rollback name does not match original migration ${migration.fileName}.`
      );
    }
  }

  for (const rollback of rollbacks) {
    const matchingMigration = rootMigrations.find(
      (migration) => migration.version === rollback.version
    );

    if (!matchingMigration) {
      addError(
        'ORPHANED_ROLLBACK_FILE',
        rollback.relativePath,
        `No matching original migration exists for version ${rollback.version}.`
      );
    }
  }
}

// =============================================================================
// 17. SCRIPT FILE VALIDATION
// =============================================================================

async function validateScriptFiles() {
  info('Validating migration scripts.');

  for (const fileName of REQUIRED_SCRIPT_FILES) {
    const filePath = path.join(
      SCRIPTS_DIR,
      fileName
    );

    if (!(await fileExists(filePath))) {
      continue;
    }

    const file = await readSqlFile(filePath);

    if (!file) {
      continue;
    }

    if (!file.content.trim()) {
      addError(
        'SCRIPT_FILE_EMPTY',
        relativePath(filePath),
        'Migration management script is empty.'
      );

      continue;
    }

    checkedFiles.push({
      file: relativePath(filePath),
      type: 'script',
      sizeBytes: file.sizeBytes,
      checksum: file.checksum,
    });
  }
}

// =============================================================================
// 18. BUILD VALIDATION REPORT
// =============================================================================

function buildReport() {
  const errorCount = issues.filter(
    (item) => item.severity === 'error'
  ).length;

  const warningCount = issues.filter(
    (item) => item.severity === 'warning'
  ).length;

  const infoCount = issues.filter(
    (item) => item.severity === 'info'
  ).length;

  const hasErrors = errorCount > 0;

  const hasWarnings = warningCount > 0;

  const passed = !hasErrors &&
    (!FLAGS.strict || !hasWarnings);

  return {
    application: 'MedOrbits Global',
    validator: 'migration-validator',
    validatorVersion: '1.0.0',
    generatedAt: new Date().toISOString(),

    configuration: {
      migrationsDirectory: relativePath(MIGRATIONS_DIR),
      versionsDirectory: relativePath(VERSIONS_DIR),
      rollbackDirectory: relativePath(ROLLBACK_DIR),
      scriptsDirectory: relativePath(SCRIPTS_DIR),
      expectedRootMigrationCount: EXPECTED_LAST_MIGRATION,
      strictMode: FLAGS.strict,
      rollbackCheck: FLAGS.checkRollback,
    },

    summary: {
      passed,
      status: passed ? 'passed' : 'failed',
      migrationFiles: migrationInventory.length,
      rollbackFiles: rollbackInventory.length,
      checkedFiles: checkedFiles.length,
      errors: errorCount,
      warnings: warningCount,
      information: infoCount,
    },

    migrations: migrationInventory,

    rollbacks: rollbackInventory,

    checkedFiles,

    issues,
  };
}

// =============================================================================
// 19. HUMAN-READABLE REPORT
// =============================================================================

function printReport(report) {
  console.log('');

  console.log(
    '============================================================'
  );

  console.log(
    ' MEDORBITS GLOBAL - MIGRATION VALIDATION'
  );

  console.log(
    '============================================================'
  );

  console.log('');

  console.log('VALIDATION CONFIGURATION');

  console.log('------------------------------------------------------------');

  console.log(
    `Migration directory : ${report.configuration.migrationsDirectory}`
  );

  console.log(
    `Versions directory  : ${report.configuration.versionsDirectory}`
  );

  console.log(
    `Rollback directory  : ${report.configuration.rollbackDirectory}`
  );

  console.log(
    `Scripts directory   : ${report.configuration.scriptsDirectory}`
  );

  console.log(
    `Expected migrations : ${report.configuration.expectedRootMigrationCount}`
  );

  console.log(
    `Strict mode         : ${report.configuration.strictMode}`
  );

  console.log(
    `Rollback check     : ${report.configuration.rollbackCheck}`
  );

  console.log('');

  console.log('VALIDATION SUMMARY');

  console.log('------------------------------------------------------------');

  console.log(
    `Migration files : ${report.summary.migrationFiles}`
  );

  console.log(
    `Rollback files  : ${report.summary.rollbackFiles}`
  );

  console.log(
    `Checked files   : ${report.summary.checkedFiles}`
  );

  console.log(
    `Errors          : ${report.summary.errors}`
  );

  console.log(
    `Warnings        : ${report.summary.warnings}`
  );

  console.log(
    `Information     : ${report.summary.information}`
  );

  console.log(
    `Result          : ${report.summary.status.toUpperCase()}`
  );

  console.log('');

  if (report.issues.length) {
    console.log('VALIDATION ISSUES');

    console.log('------------------------------------------------------------');

    for (const issue of report.issues) {
      const prefix =
        issue.severity.toUpperCase();

      const location = issue.line
        ? `${issue.file}:${issue.line}`
        : issue.file || 'repository';

      const message =
        `[${prefix}] ${issue.code} | ${location} | ${issue.message}`;

      if (issue.severity === 'error') {
        error(message);
      } else if (issue.severity === 'warning') {
        warn(message);
      } else {
        info(message);
      }
    }

    console.log('');
  } else {
    success('No validation issues detected.');
  }

  console.log(
    '============================================================'
  );

  console.log(
    ' END OF VALIDATION REPORT'
  );

  console.log(
    '============================================================'
  );

  console.log('');
}

// =============================================================================
// 20. JSON REPORT
// =============================================================================

function printJsonReport(report) {
  console.log(
    JSON.stringify(report, null, 2)
  );
}

// =============================================================================
// 21. HELP
// =============================================================================

function showHelp() {
  console.log(`
MEDORBITS GLOBAL - MIGRATION VALIDATOR

Usage:
  node migrations/scripts/validate.js [options]

Options:

  --strict
      Treat warnings as validation failures.

  --json
      Output machine-readable JSON.

  --check-rollback
      Require a rollback SQL file for every root migration.

  --help
      Display this help.

Examples:

  node migrations/scripts/validate.js

  node migrations/scripts/validate.js --strict

  node migrations/scripts/validate.js --json

  node migrations/scripts/validate.js --check-rollback

  node migrations/scripts/validate.js --strict --check-rollback

Environment:

  MIGRATION_EXPECTED_LAST=20

Notes:

  - Does not connect to PostgreSQL.
  - Does not execute SQL.
  - Does not modify migration files.
  - Does not create rollback files.
  - Performs static SQL checks only.
`);
}

// =============================================================================
// 22. MAIN VALIDATION WORKFLOW
// =============================================================================

async function main() {
  if (FLAGS.help) {
    showHelp();
    return;
  }

  info('Starting MedOrbits migration validation.');

  await validateDirectoryStructure();

  await validateRequiredScripts();

  const bootstrap = await validateBootstrap();

  const rootMigrations = await discoverRootMigrations();

  validateMigrationSequence(
    migrationInventory
  );

  validateMigrationDependencies(
    rootMigrations
  );

  const rollbackFiles = await discoverRollbackFiles();

  validateRollbackMapping(
    rootMigrations,
    rollbackFiles
  );

  await validateScriptFiles();

  const report = buildReport();

  if (FLAGS.json) {
    printJsonReport(report);
  } else {
    printReport(report);
  }

  if (!report.summary.passed) {
    process.exitCode = 1;

    return;
  }

  success('Migration repository validation completed successfully.');
}

// =============================================================================
// 23. PROCESS ERROR HANDLING
// =============================================================================

process.on('unhandledRejection', (reason) => {
  error(
    reason instanceof Error
      ? reason.message
      : String(reason)
  );

  process.exitCode = 1;
});

process.on('uncaughtException', (err) => {
  error(err.message);

  process.exit(1);
});

// =============================================================================
// 24. EXECUTION
// =============================================================================

main().catch((err) => {
  error(`Fatal validation error: ${err.message}`);

  process.exitCode = 1;
});
