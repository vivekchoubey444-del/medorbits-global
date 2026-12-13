#!/usr/bin/env node
"use strict";

/**
 * MedOrbits -- Advanced JSON Validation Utility
 * File: scripts/validate-json.js
 * Version: 2.0.0
 *
 * Purpose:
 *   Validate repository JSON files without modifying them.
 *
 * Features:
 *   - Recursive JSON discovery.
 *   - UTF-8 BOM handling.
 *   - Empty-file detection.
 *   - Accurate line and column diagnostics.
 *   - Duplicate object-key detection.
 *   - Nested duplicate-key detection.
 *   - Configurable directory exclusions.
 *   - Symbolic-link protection.
 *   - Configurable maximum file size.
 *   - Strict validation mode.
 *   - Machine-readable JSON output.
 *   - Optional JSON report generation.
 *   - CI-compatible exit codes.
 *   - No dependencies or network access.
 *
 * Usage:
 *   node scripts/validate-json.js
 *   node scripts/validate-json.js --strict
 *   node scripts/validate-json.js --dir api/schemas
 *   node scripts/validate-json.js --json
 *   node scripts/validate-json.js --report
 *   node scripts/validate-json.js --max-size=5242880
 *   node scripts/validate-json.js --help
 *
 * Exit codes:
 *   0 = Validation passed.
 *   1 = JSON validation failed.
 *   2 = Invalid arguments or execution error.
 *
 * Safety:
 *   - Never modifies JSON source files.
 *   - Never deletes repository files.
 *   - Never executes JSON content.
 *   - Never follows symbolic links.
 *   - Never accesses the network.
 */

const fs = require("node:fs");
const path = require("node:path");

const VERSION = "2.0.0";

const ROOT_DIR = path.resolve(__dirname, "..");

const DEFAULT_MAX_SIZE = 2 * 1024 * 1024;

const MAX_FILES = 100000;

const EXCLUDED_DIRS = new Set([
  ".git",
  ".hg",
  ".svn",
  "node_modules",
  ".next",
  ".nuxt",
  ".output",
  ".turbo",
  ".cache",
  ".parcel-cache",
  "dist",
  "build",
  "coverage",
  ".wrangler",
  ".venv",
  "venv",
  "__pycache__",
  ".pytest_cache",
  ".mypy_cache",
  ".ruff_cache",
  ".repair-backups",
]);

const EXCLUDED_FILES = new Set([
  "package-lock.json",
  "npm-shrinkwrap.json",
]);

const JSON_EXTENSIONS = new Set([
  ".json",
]);

const DEFAULT_REPORT_DIR = path.join(
  ROOT_DIR,
  "reports",
  "json-validation"
);

// ------------------------------------------------------------
// CLI
// ------------------------------------------------------------

function parseArguments(argv) {
  const options = {
    strict: false,
    json: false,
    report: false,
    help: false,
    directory: ROOT_DIR,
    maxSize: DEFAULT_MAX_SIZE,
    excludeDirs: new Set(EXCLUDED_DIRS),
    excludeFiles: new Set(EXCLUDED_FILES),
  };

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];

    if (argument === "--strict") {
      options.strict = true;
    } else if (argument === "--json") {
      options.json = true;
    } else if (argument === "--report") {
      options.report = true;
    } else if (argument === "--help" || argument === "-h") {
      options.help = true;
    } else if (argument === "--dir") {
      const value = argv[++index];

      if (!value || value.startsWith("--")) {
        throw new Error("--dir requires a directory path.");
      }

      options.directory = path.resolve(ROOT_DIR, value);
    } else if (argument.startsWith("--dir=")) {
      const value = argument.slice(6);

      if (!value.trim()) {
        throw new Error("--dir requires a directory path.");
      }

      options.directory = path.resolve(ROOT_DIR, value);
    } else if (argument.startsWith("--max-size=")) {
      const value = argument.slice("--max-size=".length);

      if (!/^\d+$/.test(value)) {
        throw new Error("--max-size must be a positive integer.");
      }

      options.maxSize = Number(value);

      if (
        !Number.isSafeInteger(options.maxSize) ||
        options.maxSize < 1
      ) {
        throw new Error("--max-size must be greater than zero.");
      }
    } else if (argument.startsWith("--exclude-dir=")) {
      const value = argument.slice("--exclude-dir=".length);

      if (!value.trim()) {
        throw new Error("--exclude-dir requires a directory name.");
      }

      options.excludeDirs.add(value);
    } else if (argument.startsWith("--exclude-file=")) {
      const value = argument.slice("--exclude-file=".length);

      if (!value.trim()) {
        throw new Error("--exclude-file requires a filename.");
      }

      options.excludeFiles.add(value);
    } else {
      throw new Error(`Unknown argument: ${argument}`);
    }
  }

  return options;
}

function showHelp() {
  console.log(`
MedOrbits Advanced JSON Validator v${VERSION}

Usage:
  node scripts/validate-json.js [options]

Options:
  --dir <path>          Validate a repository directory.
  --strict              Detect duplicate keys and suspicious structures.
  --json                Output machine-readable JSON.
  --report              Write a JSON validation report.
  --max-size=N          Maximum file size in bytes.
  --exclude-dir=NAME    Exclude an additional directory.
  --exclude-file=NAME   Exclude an additional filename.
  --help, -h            Display help.

Examples:
  node scripts/validate-json.js
  node scripts/validate-json.js --strict
  node scripts/validate-json.js --dir assets/data
  node scripts/validate-json.js --json
  node scripts/validate-json.js --report --strict
  node scripts/validate-json.js --max-size=5242880

Safety:
  Source files are never modified.
  No dependencies or network access are required.
`);
}

// ------------------------------------------------------------
// Utilities
// ------------------------------------------------------------

function isInsideRoot(target) {
  const relative = path.relative(ROOT_DIR, target);

  return (
    relative === "" ||
    (
      relative !== ".." &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative)
    )
  );
}

function displayPath(file) {
  return path.relative(ROOT_DIR, file).split(path.sep).join("/");
}

function locatePosition(source, position) {
  const safePosition = Math.max(
    0,
    Math.min(position, source.length)
  );

  const preceding = source.slice(0, safePosition);

  const lines = preceding.split(/\r\n|\r|\n/);

  return {
    line: lines.length,
    column: lines[lines.length - 1].length + 1,
  };
}

function extractErrorPosition(message) {
  const match = String(message).match(
    /(?:position|at position)\s+(\d+)/i
  );

  return match ? Number(match[1]) : null;
}

function printContext(source, position) {
  const start = Math.max(0, position - 50);
  const end = Math.min(source.length, position + 50);

  console.error(
    `  Context: ${JSON.stringify(source.slice(start, end))}`
  );
}

function createResult() {
  return {
    filesDiscovered: 0,
    filesValidated: 0,
    filesPassed: 0,
    filesFailed: 0,
    filesSkipped: 0,
    duplicateKeys: 0,
    findings: [],
  };
}

// ------------------------------------------------------------
// Recursive JSON discovery
// ------------------------------------------------------------

function collectJsonFiles(
  directory,
  options,
  results = [],
  state = { stopped: false }
) {
  if (state.stopped) {
    return results;
  }

  let entries;

  try {
    entries = fs.readdirSync(directory, {
      withFileTypes: true,
    });
  } catch (error) {
    results.push({
      type: "discovery-error",
      file: displayPath(directory),
      message: error.message,
    });

    return results;
  }

  entries.sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    if (state.stopped) break;

    const fullPath = path.join(directory, entry.name);

    if (entry.isSymbolicLink()) {
      continue;
    }

    if (entry.isDirectory()) {
      if (options.excludeDirs.has(entry.name)) {
        continue;
      }

      collectJsonFiles(
        fullPath,
        options,
        results,
        state
      );

      continue;
    }

    if (!entry.isFile()) {
      continue;
    }

    if (options.excludeFiles.has(entry.name)) {
      continue;
    }

    if (
      JSON_EXTENSIONS.has(
        path.extname(entry.name).toLowerCase()
      )
    ) {
      results.push(fullPath);

      if (results.length >= MAX_FILES) {
        results.push({
          type: "scan-limit",
          message: `Maximum scan limit reached: ${MAX_FILES}.`,
        });

        state.stopped = true;
      }
    }
  }

  return results;
}

// ------------------------------------------------------------
// Duplicate JSON key scanner
// ------------------------------------------------------------

/**
 * Scans JSON syntax without executing or evaluating content.
 *
 * JSON.parse remains the authoritative syntax validator.
 * This secondary parser detects duplicate object keys,
 * including nested objects.
 */

class DuplicateKeyScanner {
  constructor(source) {
    this.source = source;
    this.position = 0;
    this.duplicates = [];
    this.errors = [];
  }

  current() {
    return this.source[this.position];
  }

  skipWhitespace() {
    while (
      this.position < this.source.length &&
      /\s/.test(this.current())
    ) {
      this.position += 1;
    }
  }

  readString() {
    const start = this.position;

    if (this.current() !== '"') {
      throw new Error("Expected a JSON string.");
    }

    this.position += 1;

    while (this.position < this.source.length) {
      const character = this.current();

      if (character === "\\") {
        this.position += 2;
        continue;
      }

      if (character === '"') {
        this.position += 1;

        const raw = this.source.slice(
          start,
          this.position
        );

        return {
          value: JSON.parse(raw),
          position: start,
        };
      }

      if (character.charCodeAt(0) < 0x20) {
        throw new Error("Invalid control character in string.");
      }

      this.position += 1;
    }

    throw new Error("Unterminated JSON string.");
  }

  readObject() {
    this.position += 1;

    this.skipWhitespace();

    const keys = new Set();

    if (this.current() === "}") {
      this.position += 1;
      return;
    }

    while (this.position < this.source.length) {
      this.skipWhitespace();

      const key = this.readString();

      if (keys.has(key.value)) {
        const location = locatePosition(
          this.source,
          key.position
        );

        this.duplicates.push({
          key: key.value,
          position: key.position,
          line: location.line,
          column: location.column,
        });
      }

      keys.add(key.value);

      this.skipWhitespace();

      if (this.current() !== ":") {
        throw new Error("Expected ':' after object key.");
      }

      this.position += 1;

      this.readValue();

      this.skipWhitespace();

      if (this.current() === "}") {
        this.position += 1;
        return;
      }

      if (this.current() !== ",") {
        throw new Error("Expected ',' or '}' in object.");
      }

      this.position += 1;
    }

    throw new Error("Unterminated JSON object.");
  }

  readArray() {
    this.position += 1;

    this.skipWhitespace();

    if (this.current() === "]") {
      this.position += 1;
      return;
    }

    while (this.position < this.source.length) {
      this.readValue();

      this.skipWhitespace();

      if (this.current() === "]") {
        this.position += 1;
        return;
      }

      if (this.current() !== ",") {
        throw new Error("Expected ',' or ']' in array.");
      }

      this.position += 1;
    }

    throw new Error("Unterminated JSON array.");
  }

  readPrimitive() {
    const start = this.position;

    while (
      this.position < this.source.length &&
      !/[\s,\]}]/.test(this.current())
    ) {
      this.position += 1;
    }

    if (start === this.position) {
      throw new Error("Invalid JSON value.");
    }
  }

  readValue() {
    this.skipWhitespace();

    const character = this.current();

    if (character === "{") {
      this.readObject();
      return;
    }

    if (character === "[") {
      this.readArray();
      return;
    }

    if (character === '"') {
      this.readString();
      return;
    }

    this.readPrimitive();
  }

  scan() {
    try {
      this.skipWhitespace();
      this.readValue();
      this.skipWhitespace();

      if (this.position !== this.source.length) {
        this.errors.push({
          message: "Unexpected content after JSON value.",
          position: this.position,
        });
      }
    } catch (error) {
      this.errors.push({
        message: error.message,
        position: this.position,
      });
    }

    return {
      duplicates: this.duplicates,
      errors: this.errors,
    };
  }
}

// ------------------------------------------------------------
// Optional strict semantic checks
// ------------------------------------------------------------

function strictSemanticChecks(data, filePath) {
  const findings = [];

  if (
    data === null ||
    typeof data !== "object"
  ) {
    findings.push({
      severity: "WARNING",
      code: "TOP_LEVEL_PRIMITIVE",
      message: "Top-level JSON value is not an object or array.",
      file: displayPath(filePath),
    });
  }

  if (Array.isArray(data)) {
    findings.push({
      severity: "WARNING",
      code: "TOP_LEVEL_ARRAY",
      message: "Top-level JSON value is an array.",
      file: displayPath(filePath),
    });
  }

  return findings;
}

// ------------------------------------------------------------
// File validation
// ------------------------------------------------------------

function validateJsonFile(filePath, options) {
  const file = displayPath(filePath);

  const result = {
    file,
    valid: false,
    size: 0,
    bomRemoved: false,
    duplicateKeys: [],
    findings: [],
  };

  let source;

  try {
    const stat = fs.lstatSync(filePath);

    if (stat.isSymbolicLink() || !stat.isFile()) {
      result.findings.push({
        severity: "ERROR",
        code: "UNSAFE_FILE_TYPE",
        message: "Expected a regular, non-symlink file.",
      });

      return result;
    }

    if (stat.size > options.maxSize) {
      result.findings.push({
        severity: "ERROR",
        code: "FILE_SIZE_LIMIT",
        message:
          `File exceeds configured size limit of ${options.maxSize} bytes.`,
      });

      return result;
    }

    source = fs.readFileSync(filePath, "utf8");

    result.size = stat.size;
  } catch (error) {
    result.findings.push({
      severity: "ERROR",
      code: "FILE_READ_ERROR",
      message: error.message,
    });

    return result;
  }

  if (source.charCodeAt(0) === 0xFEFF) {
    source = source.slice(1);
    result.bomRemoved = true;
  }

  if (source.trim().length === 0) {
    result.findings.push({
      severity: "ERROR",
      code: "EMPTY_FILE",
      message: "JSON file is empty.",
    });

    return result;
  }

  let data;

  try {
    data = JSON.parse(source);
  } catch (error) {
    const position = extractErrorPosition(error.message);

    let location = null;

    if (position !== null) {
      location = locatePosition(source, position);
    }

    result.findings.push({
      severity: "ERROR",
      code: "INVALID_JSON",
      message: error.message,
      position,
      line: location?.line ?? null,
      column: location?.column ?? null,
      context:
        position !== null
          ? source.slice(
              Math.max(0, position - 50),
              Math.min(source.length, position + 50)
            )
          : null,
    });

    return result;
  }

  if (options.strict) {
    const scanner = new DuplicateKeyScanner(source);
    const duplicateResult = scanner.scan();

    result.duplicateKeys = duplicateResult.duplicates;

    for (const duplicate of duplicateResult.duplicates) {
      result.findings.push({
        severity: "ERROR",
        code: "DUPLICATE_OBJECT_KEY",
        message: `Duplicate JSON object key: ${duplicate.key}`,
        line: duplicate.line,
        column: duplicate.column,
        key: duplicate.key,
      });
    }

    for (const finding of strictSemanticChecks(data, filePath)) {
      result.findings.push(finding);
    }
  }

  result.valid = !result.findings.some(
    (finding) => finding.severity === "ERROR"
  );

  return result;
}

// ------------------------------------------------------------
// Reporting
// ------------------------------------------------------------

function summarize(results) {
  const summary = {
    total: results.length,
    passed: 0,
    failed: 0,
    warnings: 0,
    duplicateKeys: 0,
    bomFiles: 0,
    skipped: 0,
  };

  for (const result of results) {
    if (result.type === "discovery-error") {
      summary.failed += 1;
      continue;
    }

    if (result.type === "scan-limit") {
      summary.warnings += 1;
      continue;
    }

    if (result.valid) {
      summary.passed += 1;
    } else {
      summary.failed += 1;
    }

    summary.duplicateKeys += result.duplicateKeys.length;

    if (result.bomRemoved) {
      summary.bomFiles += 1;
    }

    summary.warnings += result.findings.filter(
      (finding) => finding.severity === "WARNING"
    ).length;
  }

  return summary;
}

function buildReport(results, options) {
  const summary = summarize(results);

  const failed = summary.failed > 0;

  const strictWarnings = (
    options.strict &&
    summary.warnings > 0
  );

  return {
    application: "MedOrbits",
    tool: "Advanced JSON Validator",
    version: VERSION,
    generatedAt: new Date().toISOString(),

    root: ROOT_DIR,
    directory: displayPath(options.directory),

    options: {
      strict: options.strict,
      maxSize: options.maxSize,
    },

    summary: {
      ...summary,
      ok: !failed && !strictWarnings,
    },

    results,
  };
}

function writeReport(report) {
  fs.mkdirSync(DEFAULT_REPORT_DIR, {
    recursive: true,
  });

  const reportPath = path.join(
    DEFAULT_REPORT_DIR,
    "json-validation-report.json"
  );

  const temporaryPath = path.join(
    DEFAULT_REPORT_DIR,
    `.json-validation-${process.pid}.tmp`
  );

  try {
    fs.writeFileSync(
      temporaryPath,
      JSON.stringify(report, null, 2) + "\n",
      {
        encoding: "utf8",
        mode: 0o600,
        flag: "wx",
      }
    );

    fs.renameSync(temporaryPath, reportPath);
  } catch (error) {
    try {
      fs.unlinkSync(temporaryPath);
    } catch {
      // Temporary file may not exist.
    }

    throw error;
  }

  return reportPath;
}

// ------------------------------------------------------------
// Output
// ------------------------------------------------------------

function printHumanResult(result) {
  if (result.type === "discovery-error") {
    console.error(
      `ERROR ${result.file}: ${result.message}`
    );
    return;
  }

  if (result.type === "scan-limit") {
    console.warn(`WARNING: ${result.message}`);
    return;
  }

  const status = result.valid ? "PASS" : "FAIL";

  console.log(`${status} ${result.file}`);

  for (const finding of result.findings) {
    const position = finding.line
      ? `:${finding.line}:${finding.column || 1}`
      : "";

    console.error(
      `  ${finding.severity} ${finding.code}${position}: ${finding.message}`
    );

    if (finding.context) {
      console.error(
        `  Context: ${JSON.stringify(finding.context)}`
      );
    }
  }

  for (const duplicate of result.duplicateKeys) {
    console.error(
      `  DUPLICATE KEY: "${duplicate.key}" ` +
      `at ${duplicate.line}:${duplicate.column}`
    );
  }

  if (result.bomRemoved) {
    console.log(
      "  INFO: UTF-8 BOM detected and ignored for validation."
    );
  }
}

function printHumanSummary(report, reportPath) {
  const summary = report.summary;

  console.log("");
  console.log("MedOrbits JSON Validation Summary");
  console.log("---------------------------------");

  console.log(`Total:          ${summary.total}`);
  console.log(`Passed:         ${summary.passed}`);
  console.log(`Failed:         ${summary.failed}`);
  console.log(`Warnings:       ${summary.warnings}`);
  console.log(`Duplicate keys: ${summary.duplicateKeys}`);
  console.log(`BOM files:      ${summary.bomFiles}`);

  if (reportPath) {
    console.log(`Report:         ${reportPath}`);
  }

  console.log("");

  console.log(
    summary.ok
      ? "All JSON validation checks passed."
      : "JSON validation failed."
  );
}

// ------------------------------------------------------------
// Main
// ------------------------------------------------------------

function main() {
  let options;

  try {
    options = parseArguments(process.argv.slice(2));
  } catch (error) {
    console.error(`ERROR: ${error.message}`);
    return 2;
  }

  if (options.help) {
    showHelp();
    return 0;
  }

  if (!isInsideRoot(options.directory)) {
    console.error(
      "ERROR: --dir must point inside the repository."
    );

    return 2;
  }

  let directoryStat;

  try {
    directoryStat = fs.lstatSync(options.directory);
  } catch {
    console.error(
      `ERROR: Directory not found: ${displayPath(options.directory)}`
    );

    return 2;
  }

  if (
    !directoryStat.isDirectory() ||
    directoryStat.isSymbolicLink()
  ) {
    console.error(
      "ERROR: --dir must point to a real repository directory."
    );

    return 2;
  }

  const discovered = collectJsonFiles(
    options.directory,
    options
  );

  const discoveryResults = discovered.filter(
    (item) =>
      item &&
      typeof item === "object" &&
      item.type
  );

  const files = discovered.filter(
    (item) => typeof item === "string"
  );

  const results = [];

  for (const item of discoveryResults) {
    results.push(item);
  }

  console.log(
    `Validating ${files.length} JSON file(s)...\n`
  );

  for (const file of files) {
    const result = validateJsonFile(file, options);

    results.push(result);

    if (!options.json) {
      printHumanResult(result);
    }
  }

  const report = buildReport(results, options);

  let reportPath = null;

  if (options.report) {
    try {
      reportPath = writeReport(report);
    } catch (error) {
      console.error(
        `ERROR: Could not write validation report: ${error.message}`
      );

      return 2;
    }
  }

  if (options.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    printHumanSummary(report, reportPath);
  }

  if (!report.summary.ok) {
    return 1;
  }

  return 0;
}

if (require.main === module) {
  process.exitCode = main();
}

module.exports = {
  VERSION,
  EXCLUDED_DIRS,
  EXCLUDED_FILES,
  DuplicateKeyScanner,
  collectJsonFiles,
  locatePosition,
  parseArguments,
  validateJsonFile,
  buildReport,
  summarize,
  main,
};
