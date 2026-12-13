#!/usr/bin/env node
"use strict";

/**
 * MedOrbits -- Database Migration Validator
 * File: scripts/validate-migrations.js
 *
 * Version: 3.0.0
 * Policy: MO-DB-MIGRATION-VALIDATION-001
 *
 * PURPOSE
 * - Discover database migration files.
 * - Validate migration naming conventions.
 * - Detect duplicate migration identifiers.
 * - Check numeric migration ordering.
 * - Perform conservative static SQL checks.
 * - Identify potentially destructive SQL for manual review.
 * - Detect filesystem and encoding problems.
 *
 * SAFETY
 * - Read-only operation.
 * - Never executes SQL or migration scripts.
 * - Never connects to a database.
 * - Never invokes a shell command.
 * - Never modifies migration files.
 * - Rejects symbolic links in migration paths.
 *
 * REQUIREMENTS
 * - Node.js >= 22.13.0
 * - No third-party dependencies.
 *
 * USAGE
 *   node scripts/validate-migrations.js
 *   node scripts/validate-migrations.js --strict
 *   node scripts/validate-migrations.js --dir database/postgresql/migrations
 *   node scripts/validate-migrations.js --json
 *   node scripts/validate-migrations.js --strict --json
 *   node scripts/validate-migrations.js --help
 */

const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(process.cwd());

const VERSION = "3.0.0";

const DEFAULT_DIRS = [
  "database/postgresql/migrations",
  "database/migrations",
  "db/migrations",
  "migrations",
  "prisma/migrations"
];

const MIGRATION_EXTENSIONS = new Set([
  ".sql",
  ".js",
  ".cjs",
  ".mjs",
  ".ts"
]);

const EXCLUDED_DIRS = new Set([
  ".git",
  "node_modules",
  "dist",
  "build",
  "coverage",
  ".next",
  ".cache",
  "vendor"
]);

const errors = [];
const warnings = [];
const reviewed = [];
const results = [];

let checkedFiles = 0;
let strictMode = false;
let jsonMode = false;

function output(message = "") {
  if (!jsonMode) {
    console.log(message);
  }
}

function error(message, file = null) {
  const item = {
    severity: "error",
    message,
    file
  };

  errors.push(item);

  if (!jsonMode) {
    console.error(`ERROR: ${message}`);
  }
}

function warn(message, file = null) {
  const item = {
    severity: "warning",
    message,
    file
  };

  warnings.push(item);

  if (!jsonMode) {
    console.warn(`WARN: ${message}`);
  }
}

function note(message, file = null) {
  const item = {
    severity: "review",
    message,
    file
  };

  reviewed.push(item);

  if (!jsonMode) {
    console.log(`REVIEW: ${message}`);
  }
}

function relative(file) {
  return path.relative(ROOT, file) || ".";
}

function usage() {
  console.log(`
MedOrbits Database Migration Validator v${VERSION}

Usage:
  node scripts/validate-migrations.js [options]

Options:
  --dir <path>   Migration directory relative to repository root
  --strict       Treat warnings as validation failures
  --json         Print machine-readable JSON output
  --help, -h     Display this help

Examples:
  node scripts/validate-migrations.js
  node scripts/validate-migrations.js --strict
  node scripts/validate-migrations.js --dir database/postgresql/migrations
  node scripts/validate-migrations.js --strict --json

Safety:
  - Static validation only.
  - No SQL execution.
  - No migration execution.
  - No database connection.
  - No source file modifications.
`);
}

function parseArguments(argv) {
  const options = {
    strict: false,
    json: false,
    help: false,
    directory: null
  };

  for (let index = 0; index < argv.length; index++) {
    const argument = argv[index];

    switch (argument) {
      case "--strict":
        options.strict = true;
        break;

      case "--json":
        options.json = true;
        break;

      case "--help":
      case "-h":
        options.help = true;
        break;

      case "--dir": {
        const value = argv[index + 1];

        if (!value || value.startsWith("--")) {
          throw new Error("--dir requires a directory path.");
        }

        if (options.directory !== null) {
          throw new Error("--dir may only be specified once.");
        }

        options.directory = value;
        index++;
        break;
      }

      default:
        throw new Error(`Unknown argument: ${argument}`);
    }
  }

  return options;
}

function validateNodeVersion() {
  const match = process.versions.node.match(
    /^(\d+)\.(\d+)\.(\d+)$/
  );

  if (!match) {
    error("Unable to determine the running Node.js version.");
    return false;
  }

  const [, major, minor, patch] = match.map(Number);

  const valid =
    major > 22 ||
    (major === 22 && minor > 13) ||
    (major === 22 && minor === 13 && patch >= 0);

  if (!valid) {
    error(
      `Node.js >= 22.13.0 is required. Current version: ${process.versions.node}`
    );
  }

  return valid;
}

function resolveSafeDirectory(input) {
  if (typeof input !== "string" || !input.trim()) {
    error("Migration directory must be a non-empty path.");
    return null;
  }

  if (path.isAbsolute(input)) {
    error("Absolute migration directory paths are not allowed.");
    return null;
  }

  const resolved = path.resolve(ROOT, input);
  const relativePath = path.relative(ROOT, resolved);

  if (
    relativePath === ".." ||
    relativePath.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relativePath)
  ) {
    error("Migration directory must remain inside the repository root.");
    return null;
  }

  if (resolved === ROOT) {
    error("The repository root cannot be used as a migration directory.");
    return null;
  }

  return resolved;
}

function rejectSymlinkComponents(target) {
  const relativePath = path.relative(ROOT, target);
  const components = relativePath.split(path.sep);

  let current = ROOT;

  try {
    const rootStat = fs.lstatSync(ROOT);

    if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) {
      error("Repository root is not a regular directory.");
      return false;
    }

    for (const component of components) {
      if (!component || component === ".") {
        continue;
      }

      current = path.join(current, component);

      if (!fs.existsSync(current)) {
        return true;
      }

      const stat = fs.lstatSync(current);

      if (stat.isSymbolicLink()) {
        error(`Symbolic link path component rejected: ${relative(current)}`);
        return false;
      }
    }

    return true;
  } catch (err) {
    error(`Cannot inspect migration path: ${err.message}`);
    return false;
  }
}

function inspectDirectory(directory) {
  if (!rejectSymlinkComponents(directory)) {
    return false;
  }

  try {
    const stat = fs.lstatSync(directory);

    if (stat.isSymbolicLink()) {
      error(`Symbolic link directory rejected: ${relative(directory)}`);
      return false;
    }

    if (!stat.isDirectory()) {
      error(`Migration path is not a directory: ${relative(directory)}`);
      return false;
    }

    return true;
  } catch (err) {
    error(`Cannot inspect directory ${relative(directory)}: ${err.message}`);
    return false;
  }
}

function findMigrationDirectories(customDirectory) {
  if (customDirectory !== null) {
    const resolved = resolveSafeDirectory(customDirectory);

    if (!resolved) {
      return [];
    }

    if (!fs.existsSync(resolved)) {
      error(`Migration directory does not exist: ${relative(resolved)}`);
      return [];
    }

    return inspectDirectory(resolved) ? [resolved] : [];
  }

  const found = [];

  for (const directory of DEFAULT_DIRS) {
    const resolved = path.resolve(ROOT, directory);

    if (!fs.existsSync(resolved)) {
      continue;
    }

    if (inspectDirectory(resolved)) {
      found.push(resolved);
    }
  }

  return [...new Set(found)];
}

function walk(directory, rootDirectory) {
  let entries;

  try {
    entries = fs.readdirSync(directory, {
      withFileTypes: true
    });
  } catch (err) {
    error(`Cannot read ${relative(directory)}: ${err.message}`);
    return [];
  }

  const files = [];

  for (const entry of entries) {
    if (entry.name.startsWith(".")) {
      continue;
    }

    if (entry.isDirectory() && EXCLUDED_DIRS.has(entry.name)) {
      continue;
    }

    const fullPath = path.join(directory, entry.name);

    if (entry.isSymbolicLink()) {
      warn(`Symbolic link skipped: ${relative(fullPath)}`);
      continue;
    }

    if (entry.isDirectory()) {
      files.push(...walk(fullPath, rootDirectory));
      continue;
    }

    if (!entry.isFile()) {
      continue;
    }

    const extension = path.extname(entry.name).toLowerCase();

    if (!MIGRATION_EXTENSIONS.has(extension)) {
      continue;
    }

    try {
      const stat = fs.lstatSync(fullPath);

      if (stat.isSymbolicLink() || !stat.isFile()) {
        warn(`Non-regular migration file skipped: ${relative(fullPath)}`);
        continue;
      }

      files.push(fullPath);
    } catch (err) {
      error(`Cannot inspect ${relative(fullPath)}: ${err.message}`);
    }
  }

  return files;
}

function getMigrationMetadata(file, migrationRoot) {
  const relativePath = path.relative(migrationRoot, file);
  const parts = relativePath.split(path.sep);
  const basename = path.basename(file);

  // Prisma migration layout:
  // prisma/migrations/20261027030000_create_users/migration.sql
  if (
    basename.toLowerCase() === "migration.sql" &&
    parts.length === 2
  ) {
    const folder = parts[0];

    const match = folder.match(/^(\d{8,14})_(.+)$/);

    if (match) {
      return {
        identifier: match[1],
        numericIdentifier: BigInt(match[1]),
        namingSystem: "prisma",
        valid: true
      };
    }

    return {
      identifier: folder,
      numericIdentifier: null,
      namingSystem: "prisma",
      valid: false
    };
  }

  const match = basename.match(
    /^(?:V)?(\d{1,14})(?:__|_|-)([a-zA-Z0-9][a-zA-Z0-9_.-]*)\.(sql|js|cjs|mjs|ts)$/i
  );

  if (!match) {
    return {
      identifier: null,
      numericIdentifier: null,
      namingSystem: null,
      valid: false
    };
  }

  return {
    identifier: match[1],
    numericIdentifier: BigInt(match[1]),
    namingSystem: "versioned",
    valid: true
  };
}

function readMigrationFile(file) {
  try {
    const stat = fs.lstatSync(file);

    if (stat.isSymbolicLink() || !stat.isFile()) {
      error(`Migration is not a regular file: ${relative(file)}`);
      return null;
    }

    if (stat.size === 0) {
      error(`Migration file is empty: ${relative(file)}`);
      return null;
    }

    const buffer = fs.readFileSync(file);

    if (buffer.includes(0)) {
      error(`Migration contains NUL bytes: ${relative(file)}`);
      return null;
    }

    let source;

    try {
      source = new TextDecoder("utf-8", {
        fatal: true
      }).decode(buffer);
    } catch {
      error(`Migration is not valid UTF-8: ${relative(file)}`);
      return null;
    }

    if (source.charCodeAt(0) === 0xFEFF) {
      source = source.slice(1);
    }

    return source;
  } catch (err) {
    error(`Cannot read ${relative(file)}: ${err.message}`);
    return null;
  }
}

/**
 * Masks SQL comments and quoted content while preserving character
 * positions and statement delimiters.
 *
 * Supported:
 * - Single-quoted strings.
 * - Double-quoted identifiers.
 * - Backtick-quoted identifiers.
 * - PostgreSQL dollar-quoted strings.
 * - Line comments.
 * - Nested block comments.
 *
 * This is a conservative lexical scanner, not a SQL parser.
 */
function maskSql(source, file) {
  const outputChars = source.split("");

  let index = 0;
  let state = "normal";
  let blockDepth = 0;
  let dollarDelimiter = null;

  function blank(position) {
    if (
      outputChars[position] !== "\n" &&
      outputChars[position] !== "\r"
    ) {
      outputChars[position] = " ";
    }
  }

  function blankRange(start, end) {
    for (let position = start; position < end; position++) {
      blank(position);
    }
  }

  while (index < source.length) {
    const char = source[index];
    const next = source[index + 1];

    if (state === "normal") {
      if (char === "-" && next === "-") {
        blankRange(index, index + 2);
        index += 2;
        state = "line-comment";
        continue;
      }

      if (char === "/" && next === "*") {
        blankRange(index, index + 2);
        index += 2;
        blockDepth = 1;
        state = "block-comment";
        continue;
      }

      if (char === "'") {
        blank(index);
        index++;
        state = "single-quote";
        continue;
      }

      if (char === '"' || char === "`") {
        blank(index);
        index++;
        state = char === '"' ? "double-quote" : "backtick";
        continue;
      }

      if (char === "$") {
        const match = source.slice(index).match(
          /^\$(?:[a-zA-Z_][a-zA-Z0-9_]*)?\$/
        );

        if (match) {
          dollarDelimiter = match[0];
          blankRange(index, index + dollarDelimiter.length);
          index += dollarDelimiter.length;
          state = "dollar-quote";
          continue;
        }
      }

      index++;
      continue;
    }

    if (state === "line-comment") {
      blank(index);

      if (char === "\n") {
        state = "normal";
      }

      index++;
      continue;
    }

    if (state === "block-comment") {
      if (char === "/" && next === "*") {
        blankRange(index, index + 2);
        blockDepth++;
        index += 2;
        continue;
      }

      if (char === "*" && next === "/") {
        blankRange(index, index + 2);
        blockDepth--;
        index += 2;

        if (blockDepth === 0) {
          state = "normal";
        }

        continue;
      }

      blank(index);
      index++;
      continue;
    }

    if (state === "single-quote") {
      blank(index);

      if (char === "'" && next === "'") {
        blank(index + 1);
        index += 2;
        continue;
      }

      if (char === "\\" && index + 1 < source.length) {
        blank(index + 1);
        index += 2;
        continue;
      }

      if (char === "'") {
        state = "normal";
      }

      index++;
      continue;
    }

    if (state === "double-quote" || state === "backtick") {
      const quote = state === "double-quote" ? '"' : "`";

      blank(index);

      if (char === quote && next === quote) {
        blank(index + 1);
        index += 2;
        continue;
      }

      if (char === quote) {
        state = "normal";
      }

      index++;
      continue;
    }

    if (state === "dollar-quote") {
      if (source.startsWith(dollarDelimiter, index)) {
        blankRange(index, index + dollarDelimiter.length);
        index += dollarDelimiter.length;
        state = "normal";
        dollarDelimiter = null;
        continue;
      }

      blank(index);
      index++;
    }
  }

  if (state !== "normal" && state !== "line-comment") {
    warn(
      `${relative(file)}: unterminated SQL comment or quoted expression; inspect manually.`,
      relative(file)
    );
  }

  return outputChars.join("");
}

function checkSql(file, source) {
  const name = relative(file);
  const masked = maskSql(source, file);

  if (!masked.trim()) {
    error(`${name}: no executable SQL statements were detected.`, name);
    return;
  }

  const singleQuotes = (source.match(/'/g) || []).length;

  // Avoid using raw quote counts as a validation failure.
  // The lexical scanner above handles escaped and dollar-quoted strings.
  if (singleQuotes > 0 && !masked.trim()) {
    warn(`${name}: inspect SQL string literal structure.`, name);
  }

  const destructivePatterns = [
    {
      pattern: /\bDROP\s+DATABASE\b/i,
      label: "DROP DATABASE"
    },
    {
      pattern: /\bDROP\s+SCHEMA\b/i,
      label: "DROP SCHEMA"
    },
    {
      pattern: /\bDROP\s+TABLE\b/i,
      label: "DROP TABLE"
    },
    {
      pattern: /\bDROP\s+TYPE\b/i,
      label: "DROP TYPE"
    },
    {
      pattern: /\bDROP\s+SEQUENCE\b/i,
      label: "DROP SEQUENCE"
    },
    {
      pattern: /\bDROP\s+COLUMN\b/i,
      label: "DROP COLUMN"
    },
    {
      pattern: /\bTRUNCATE\b/i,
      label: "TRUNCATE"
    },
    {
      pattern: /\bALTER\s+TABLE\b[\s\S]{0,300}\bDROP\b/i,
      label: "ALTER TABLE DROP"
    }
  ];

  for (const item of destructivePatterns) {
    if (item.pattern.test(masked)) {
      note(
        `${name}: potentially destructive SQL detected: ${item.label}.`,
        name
      );
    }
  }

  // Inspect DELETE statements without an apparent WHERE clause.
  const deletePattern =
    /\bDELETE\s+FROM\b[\s\S]*?(?=;|$)/gi;

  for (const match of masked.matchAll(deletePattern)) {
    const statement = match[0];

    if (!/\bWHERE\b/i.test(statement)) {
      note(
        `${name}: DELETE statement has no apparent WHERE clause.`,
        name
      );
    }
  }

  if (/\bBEGIN\b/i.test(masked) && !/\bCOMMIT\b/i.test(masked)) {
    note(
      `${name}: BEGIN appears without an apparent COMMIT.`,
      name
    );
  }

  if (/\bCOMMIT\b/i.test(masked) && !/\bBEGIN\b/i.test(masked)) {
    note(
      `${name}: COMMIT appears without an apparent BEGIN.`,
      name
    );
  }

  if (
    /\bCREATE\s+(?:UNIQUE\s+)?INDEX\b/i.test(masked) &&
    !/\bCONCURRENTLY\b/i.test(masked)
  ) {
    note(
      `${name}: review index creation locking and deployment impact.`,
      name
    );
  }

  if (/\bALTER\s+TABLE\b/i.test(masked)) {
    note(
      `${name}: review ALTER TABLE locking and table rewrite implications.`,
      name
    );
  }

  if (/\bNOT\s+NULL\b/i.test(masked) && /\bADD\s+COLUMN\b/i.test(masked)) {
    note(
      `${name}: review NOT NULL column additions for existing-row compatibility.`,
      name
    );
  }
}

function checkScript(file, source) {
  const name = relative(file);

  if (!source.trim()) {
    error(`${name}: migration script is empty.`, name);
    return;
  }

  if (/\b(?:TODO|FIXME|PLACEHOLDER)\b/i.test(source)) {
    warn(`${name}: contains TODO/FIXME/PLACEHOLDER markers.`, name);
  }

  if (/\b(?:DROP\s+TABLE|DROP\s+DATABASE|TRUNCATE)\b/i.test(source)) {
    note(
      `${name}: contains potentially destructive SQL text; inspect manually.`,
      name
    );
  }

  if (
    /\b(?:require\s*\(\s*["']child_process["']\s*\)|from\s+["']node:child_process["'])/.test(source)
  ) {
    note(
      `${name}: imports child_process; review migration execution behavior.`,
      name
    );
  }

  if (/\b(?:eval|new\s+Function)\s*\(/.test(source)) {
    note(
      `${name}: dynamic code execution pattern detected; review manually.`,
      name
    );
  }
}

function validateOrdering(metadataEntries, directoryName) {
  const numericEntries = metadataEntries
    .filter((entry) => entry.metadata.numericIdentifier !== null)
    .sort((a, b) => {
      if (
        a.metadata.numericIdentifier <
        b.metadata.numericIdentifier
      ) {
        return -1;
      }

      if (
        a.metadata.numericIdentifier >
        b.metadata.numericIdentifier
      ) {
        return 1;
      }

      return a.file.localeCompare(b.file);
    });

  for (let index = 1; index < numericEntries.length; index++) {
    const previous = numericEntries[index - 1];
    const current = numericEntries[index];

    if (
      previous.metadata.numericIdentifier ===
      current.metadata.numericIdentifier
    ) {
      continue;
    }

    if (
      previous.metadata.numericIdentifier >
      current.metadata.numericIdentifier
    ) {
      error(
        `${directoryName}: migration ordering is inconsistent.`,
        relative(current.file)
      );
    }
  }

  // Do not assume every migration system requires consecutive numbers.
  // Gaps are not treated as errors.
}

function validateDirectory(migrationRoot) {
  output(`\nMigration directory: ${relative(migrationRoot)}`);

  const files = walk(migrationRoot, migrationRoot).sort((a, b) =>
    a.localeCompare(b)
  );

  if (files.length === 0) {
    warn(
      `${relative(migrationRoot)}: no migration files found.`,
      relative(migrationRoot)
    );
    return;
  }

  const identifiers = new Map();
  const metadataEntries = [];

  for (const file of files) {
    checkedFiles++;

    const name = relative(file);
    const metadata = getMigrationMetadata(file, migrationRoot);

    if (!metadata.valid) {
      warn(
        `${name}: filename does not match a recognized migration naming convention.`,
        name
      );
    }

    if (metadata.identifier !== null) {
      const identifierKey = metadata.numericIdentifier !== null
        ? metadata.numericIdentifier.toString()
        : metadata.identifier;

      const previous = identifiers.get(identifierKey);

      if (previous) {
        error(
          `${name}: duplicate migration identifier "${metadata.identifier}" also used by ${relative(previous)}.`,
          name
        );
      } else {
        identifiers.set(identifierKey, file);
      }

      metadataEntries.push({
        file,
        metadata
      });
    }

    const source = readMigrationFile(file);

    if (source === null) {
      continue;
    }

    const extension = path.extname(file).toLowerCase();

    if (extension === ".sql") {
      checkSql(file, source);
    } else {
      checkScript(file, source);
    }

    results.push({
      file: name,
      identifier: metadata.identifier,
      namingSystem: metadata.namingSystem,
      status: "checked"
    });

    output(`CHECKED: ${name}`);
  }

  validateOrdering(metadataEntries, relative(migrationRoot));
}

function createSummary() {
  return {
    tool: "MedOrbits Database Migration Validator",
    version: VERSION,
    policy: "MO-DB-MIGRATION-VALIDATION-001",
    mode: "read-only-static-analysis",
    nodeVersion: process.versions.node,
    repositoryRoot: ROOT,
    summary: {
      checkedFiles,
      errors: errors.length,
      warnings: warnings.length,
      manualReviewNotes: reviewed.length,
      status: errors.length > 0
        ? "failed"
        : strictMode && warnings.length > 0
          ? "failed"
          : "passed"
    },
    results,
    errors,
    warnings,
    manualReview: reviewed
  };
}

function main() {
  let options;

  try {
    options = parseArguments(process.argv.slice(2));
  } catch (err) {
    console.error(`Configuration error: ${err.message}`);
    return 2;
  }

  strictMode = options.strict;
  jsonMode = options.json;

  if (options.help) {
    usage();
    return 0;
  }

  if (!validateNodeVersion()) {
    return 2;
  }

  output(`MedOrbits Database Migration Validator v${VERSION}`);
  output("Static checks only -- no database connection or SQL execution.");

  const directories = findMigrationDirectories(options.directory);

  if (errors.length > 0) {
    return finish(2);
  }

  if (directories.length === 0) {
    warn(
      "No migration directory found. Use --dir <path> to specify the migration directory."
    );

    return finish(strictMode ? 1 : 0);
  }

  for (const directory of directories) {
    validateDirectory(directory);
  }

  return finish(errors.length > 0 || (strictMode && warnings.length > 0) ? 1 : 0);
}

function finish(exitCode) {
  const summary = createSummary();

  if (jsonMode) {
    console.log(JSON.stringify(summary, null, 2));
  } else {
    console.log("\nMigration Validation Summary");
    console.log("-----------------------------");
    console.log(`Migration files checked: ${summary.summary.checkedFiles}`);
    console.log(`Errors: ${summary.summary.errors}`);
    console.log(`Warnings: ${summary.summary.warnings}`);
    console.log(`Manual review notes: ${summary.summary.manualReviewNotes}`);
    console.log(`Status: ${summary.summary.status.toUpperCase()}`);

    if (exitCode === 0) {
      console.log("\nMigration static validation completed.");
    } else {
      console.error("\nMigration validation failed.");
    }
  }

  return exitCode;
}

process.exitCode = main();
