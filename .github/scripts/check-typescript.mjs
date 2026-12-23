#!/usr/bin/env node

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * TYPESCRIPT VALIDATION ENGINE
 * =============================================================================
 *
 * File: .github/scripts/check-typescript.mjs
 * Policy: MO-CI-TYPESCRIPT-001
 * Version: 3.0.0
 * Status: ACTIVE
 *
 * PURPOSE
 *   Validate TypeScript project inputs without producing false TS18003
 *   failures in JavaScript-only repositories.
 *
 * BEHAVIOR
 *   1. Validate Node.js runtime.
 *   2. Verify repository root.
 *   3. Discover TypeScript files recursively.
 *   4. Exclude dependencies, generated files and build directories.
 *   5. Ignore symbolic links.
 *   6. Skip successfully when no TypeScript inputs exist.
 *   7. Require tsconfig.json when TypeScript inputs exist.
 *   8. Require the locally installed TypeScript compiler.
 *   9. Execute tsc with --noEmit.
 *  10. Report compiler diagnostics.
 *  11. Publish GitHub Actions annotations and job summary.
 *
 * REQUIREMENTS
 *   - Node.js >= 22.0.0
 *   - TypeScript development dependency when TypeScript files exist.
 *
 * SECURITY
 *   - No shell command interpolation.
 *   - No source-file modifications.
 *   - No application source execution by this script.
 *   - Symbolic links are not traversed.
 *   - Compiler execution has a timeout and output limit.
 *
 * EXIT CODES
 *   0 = Validation successful or no TypeScript inputs.
 *   1 = TypeScript compilation failure.
 *   2 = Configuration or execution failure.
 * 130 = Interrupted.
 *
 * =============================================================================
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

// =============================================================================
// 01. CONFIGURATION
// =============================================================================

const VERSION = "3.0.0";

const POLICY = "MO-CI-TYPESCRIPT-001";

const MINIMUM_NODE_VERSION = Object.freeze({
  major: 22,
  minor: 0,
  patch: 0,
});

const SCRIPT_DIRECTORY = path.dirname(
  fileURLToPath(import.meta.url)
);

const ROOT = path.resolve(
  SCRIPT_DIRECTORY,
  "../.."
);

const CONFIG = path.join(
  ROOT,
  "tsconfig.json"
);

const TYPESCRIPT_PACKAGE = path.join(
  ROOT,
  "node_modules",
  "typescript"
);

const TYPESCRIPT_COMPILER = path.join(
  TYPESCRIPT_PACKAGE,
  "bin",
  "tsc"
);

const EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".mts",
  ".cts",
]);

const EXCLUDED = new Set([
  ".git",
  ".venv",
  "venv",
  "env",
  "node_modules",
  "vendor",
  "dist",
  "build",
  "coverage",
  ".next",
  ".nuxt",
  ".output",
  ".vercel",
  ".turbo",
  ".cache",
  "generated",
  "tmp",
  "temp",
  "mobile",
  "__pycache__",
]);

const MAX_COMPILER_OUTPUT = 32 * 1024 * 1024;

const COMPILER_TIMEOUT = 10 * 60 * 1000;

const EXIT_CODES = Object.freeze({
  SUCCESS: 0,
  VALIDATION_FAILURE: 1,
  CONFIGURATION_ERROR: 2,
  INTERRUPTED: 130,
});

// =============================================================================
// 02. LOGGING
// =============================================================================

function log(message = "") {
  console.log(message);
}

function warn(message) {
  console.warn(`[WARNING] ${message}`);
}

function escapeAnnotation(value) {
  return String(value)
    .replaceAll("%", "%25")
    .replaceAll("\r", "%0D")
    .replaceAll("\n", "%0A")
    .replaceAll(":", "%3A")
    .replaceAll(",", "%2C");
}

function reportError(message, file = undefined) {
  const safeMessage = escapeAnnotation(message);

  if (file) {
    const safeFile = escapeAnnotation(file);

    console.error(
      `::error file=${safeFile}::${safeMessage}`
    );

    return;
  }

  console.error(
    `::error::${safeMessage}`
  );
}

function reportWarning(message, file = undefined) {
  const safeMessage = escapeAnnotation(message);

  if (file) {
    const safeFile = escapeAnnotation(file);

    console.warn(
      `::warning file=${safeFile}::${safeMessage}`
    );

    return;
  }

  console.warn(
    `::warning::${safeMessage}`
  );
}

// =============================================================================
// 03. RUNTIME VALIDATION
// =============================================================================

function parseNodeVersion(version) {
  const match = /^v?(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/.exec(
    version
  );

  if (!match) {
    throw new Error(
      `Unable to parse Node.js version: ${version}`
    );
  }

  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
  };
}

function isSupportedNodeVersion(version) {
  const actual = parseNodeVersion(version);

  const required = MINIMUM_NODE_VERSION;

  if (actual.major !== required.major) {
    return actual.major > required.major;
  }

  if (actual.minor !== required.minor) {
    return actual.minor > required.minor;
  }

  return actual.patch >= required.patch;
}

function validateRuntime() {
  if (!isSupportedNodeVersion(process.version)) {
    throw new Error(
      `Unsupported Node.js version ${process.version}. ` +
      `Required: Node.js >= ${MINIMUM_NODE_VERSION.major}.` +
      `${MINIMUM_NODE_VERSION.minor}.` +
      `${MINIMUM_NODE_VERSION.patch}.`
    );
  }
}

// =============================================================================
// 04. REPOSITORY VALIDATION
// =============================================================================

function validateRepositoryRoot() {
  let information;

  try {
    information = fs.lstatSync(ROOT);
  } catch (error) {
    throw new Error(
      `Cannot inspect repository root ${ROOT}: ${error.message}`
    );
  }

  if (information.isSymbolicLink()) {
    throw new Error(
      "Repository root cannot be a symbolic link."
    );
  }

  if (!information.isDirectory()) {
    throw new Error(
      `Repository root is not a directory: ${ROOT}`
    );
  }

  try {
    const realRoot = fs.realpathSync(ROOT);

    if (path.resolve(realRoot) !== path.resolve(ROOT)) {
      throw new Error(
        "Repository root resolves to an unexpected location."
      );
    }
  } catch (error) {
    throw new Error(
      `Cannot resolve repository root: ${error.message}`
    );
  }
}

// =============================================================================
// 05. PATH UTILITIES
// =============================================================================

function isExcluded(directoryName) {
  return EXCLUDED.has(directoryName);
}

function toRepositoryPath(filename) {
  return path.relative(
    ROOT,
    filename
  ).split(path.sep).join("/");
}

function isInsideRepository(filename) {
  const relative = path.relative(
    ROOT,
    filename
  );

  return (
    relative !== ".." &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative)
  );
}

function isRegularFile(filename) {
  try {
    const information = fs.lstatSync(filename);

    return (
      information.isFile() &&
      !information.isSymbolicLink()
    );
  } catch {
    return false;
  }
}

// =============================================================================
// 06. TYPESCRIPT SOURCE DISCOVERY
// =============================================================================

/**
 * Recursively discover TypeScript source files.
 *
 * Directory entries are inspected without following symbolic links.
 * Files outside the repository root are rejected.
 *
 * @param {string} directory
 * @param {string[]} results
 * @returns {string[]}
 */
function discover(directory, results = []) {
  if (!isInsideRepository(directory)) {
    throw new Error(
      `Discovery path escapes repository root: ${directory}`
    );
  }

  let entries;

  try {
    entries = fs.readdirSync(directory, {
      withFileTypes: true,
    });
  } catch (error) {
    throw new Error(
      `Cannot inspect directory ${directory}: ${error.message}`
    );
  }

  entries.sort((left, right) =>
    left.name.localeCompare(right.name)
  );

  for (const entry of entries) {
    const absolute = path.join(
      directory,
      entry.name
    );

    if (entry.isSymbolicLink()) {
      continue;
    }

    if (entry.isDirectory()) {
      if (isExcluded(entry.name)) {
        continue;
      }

      discover(
        absolute,
        results
      );

      continue;
    }

    if (!entry.isFile()) {
      continue;
    }

    const extension = path.extname(
      entry.name
    ).toLowerCase();

    if (!EXTENSIONS.has(extension)) {
      continue;
    }

    if (!isInsideRepository(absolute)) {
      throw new Error(
        `Discovered file escapes repository root: ${absolute}`
      );
    }

    results.push(absolute);
  }

  return results;
}

function discoverTypeScriptFiles() {
  const files = discover(ROOT);

  // Defensive deduplication and deterministic ordering.
  return [
    ...new Set(files),
  ].sort((left, right) =>
    toRepositoryPath(left).localeCompare(
      toRepositoryPath(right)
    )
  );
}

// =============================================================================
// 07. CONFIGURATION VALIDATION
// =============================================================================

function validateConfiguration() {
  let information;

  try {
    information = fs.lstatSync(CONFIG);
  } catch (error) {
    if (error.code === "ENOENT") {
      throw new Error(
        "TypeScript source files exist, but tsconfig.json is missing."
      );
    }

    throw new Error(
      `Cannot inspect tsconfig.json: ${error.message}`
    );
  }

  if (information.isSymbolicLink()) {
    throw new Error(
      "tsconfig.json cannot be a symbolic link."
    );
  }

  if (!information.isFile()) {
    throw new Error(
      "tsconfig.json is not a regular file."
    );
  }

  if (information.size === 0) {
    throw new Error(
      "tsconfig.json is empty."
    );
  }

  try {
    const contents = fs.readFileSync(
      CONFIG,
      "utf8"
    );

    if (!contents.trim()) {
      throw new Error(
        "tsconfig.json contains no configuration."
      );
    }
  } catch (error) {
    throw new Error(
      `Cannot read tsconfig.json: ${error.message}`
    );
  }

  /*
   * Do not parse tsconfig.json using JSON.parse.
   *
   * TypeScript configuration supports JSONC syntax, including
   * comments and trailing commas. The TypeScript compiler itself
   * must interpret the configuration.
   */
}

// =============================================================================
// 08. LOCAL TYPESCRIPT COMPILER
// =============================================================================

function getCompiler() {
  let information;

  try {
    information = fs.lstatSync(
      TYPESCRIPT_COMPILER
    );
  } catch (error) {
    if (error.code === "ENOENT") {
      throw new Error(
        "Local TypeScript compiler not found. " +
        "Install TypeScript as a development dependency: " +
        "npm install --save-dev typescript"
      );
    }

    throw new Error(
      `Cannot inspect TypeScript compiler: ${error.message}`
    );
  }

  if (information.isSymbolicLink()) {
    throw new Error(
      "TypeScript compiler entry cannot be a symbolic link."
    );
  }

  if (!information.isFile()) {
    throw new Error(
      "Local TypeScript compiler is not a regular file."
    );
  }

  return TYPESCRIPT_COMPILER;
}

// =============================================================================
// 09. COMPILER EXECUTION
// =============================================================================

/**
 * Execute the locally installed TypeScript compiler.
 *
 * process.execPath avoids shell interpolation and platform-specific
 * executable wrapper behavior.
 *
 * @param {string} compiler
 * @returns {number}
 */
function runTypeScriptCompiler(compiler) {
  log("");
  log("Running TypeScript compiler...");
  log("--------------------------------");

  const result = spawnSync(
    process.execPath,
    [
      compiler,
      "--noEmit",
      "--pretty",
      "false",
      "--project",
      CONFIG,
    ],
    {
      cwd: ROOT,

      encoding: "utf8",

      stdio: [
        "ignore",
        "pipe",
        "pipe",
      ],

      windowsHide: true,

      shell: false,

      timeout: COMPILER_TIMEOUT,

      maxBuffer: MAX_COMPILER_OUTPUT,
    }
  );

  if (result.error) {
    if (result.error.code === "ETIMEDOUT") {
      throw new Error(
        `TypeScript compiler exceeded the ` +
        `${COMPILER_TIMEOUT / 1000}-second timeout.`
      );
    }

    throw new Error(
      `Unable to execute TypeScript compiler: ` +
      `${result.error.message}`
    );
  }

  if (result.stdout) {
    log(result.stdout.trimEnd());
  }

  if (result.stderr) {
    console.error(
      result.stderr.trimEnd()
    );
  }

  if (result.signal) {
    throw new Error(
      `TypeScript compiler terminated by signal: ${result.signal}`
    );
  }

  if (!Number.isInteger(result.status)) {
    throw new Error(
      "TypeScript compiler returned no valid exit status."
    );
  }

  if (result.status !== EXIT_CODES.SUCCESS) {
    return EXIT_CODES.VALIDATION_FAILURE;
  }

  return EXIT_CODES.SUCCESS;
}

// =============================================================================
// 10. GITHUB SUMMARY
// =============================================================================

function escapeMarkdown(value) {
  return String(value)
    .replaceAll("\\", "\\\\")
    .replaceAll("|", "\\|")
    .replaceAll("\r", " ")
    .replaceAll("\n", " ")
    .replaceAll("`", "\\`");
}

/**
 * Append a job summary.
 *
 * Existing summary files must be regular files, not symbolic links.
 * Summary failures are warnings and do not change the compiler result.
 */
function publishSummary({
  discovered,
  status,
  message,
  durationMs = 0,
}) {
  const summaryFile = process.env.GITHUB_STEP_SUMMARY;

  const summary = [
    "",
    "## MedOrbits - TypeScript Validation",
    "",
    "| Metric | Result |",
    "|---|---|",
    `| Policy | ${POLICY} |`,
    `| Version | ${VERSION} |`,
    `| Node.js | ${escapeMarkdown(process.version)} |`,
    `| Source files discovered | ${discovered} |`,
    `| Compiler | Local TypeScript |`,
    `| Compiler output | No emitted files requested |`,
    `| Duration | ${durationMs} ms |`,
    `| Status | ${escapeMarkdown(status)} |`,
    `| Result | ${escapeMarkdown(message)} |`,
    "",
  ].join("\n");

  if (!summaryFile) {
    log(summary);
    return;
  }

  const absolute = path.resolve(summaryFile);

  let information;

  try {
    information = fs.lstatSync(absolute);
  } catch (error) {
    throw new Error(
      `Cannot inspect GitHub summary file: ${error.message}`
    );
  }

  if (information.isSymbolicLink()) {
    throw new Error(
      "GitHub summary destination cannot be a symbolic link."
    );
  }

  if (!information.isFile()) {
    throw new Error(
      "GitHub summary destination is not a regular file."
    );
  }

  fs.appendFileSync(
    absolute,
    summary,
    {
      encoding: "utf8",
      flag: "a",
    }
  );
}

// =============================================================================
// 11. SUMMARY WRAPPER
// =============================================================================

function publishSummarySafely(options) {
  try {
    publishSummary(options);
  } catch (error) {
    reportWarning(
      `Unable to publish GitHub Actions summary: ${error.message}`
    );
  }
}

// =============================================================================
// 12. MAIN VALIDATION WORKFLOW
// =============================================================================

function main() {
  const startedAt = Date.now();

  log("");
  log("====================================================");
  log("MEDORBITS - TYPESCRIPT VALIDATION");
  log("====================================================");

  log(`Policy: ${POLICY}`);
  log(`Version: ${VERSION}`);
  log(`Repository: ${ROOT}`);
  log(`Node.js: ${process.version}`);
  log("");

  // Step 1: Runtime.
  validateRuntime();

  // Step 2: Repository.
  validateRepositoryRoot();

  // Step 3: Discovery.
  const files = discoverTypeScriptFiles();

  log(
    `Discovered TypeScript files: ${files.length}`
  );

  /*
   * No TypeScript inputs:
   *
   * This is an intentional successful skip.
   * Do not invoke tsc because a JavaScript-only repository
   * may otherwise produce TS18003.
   */
  if (files.length === 0) {
    log("");
    log("No TypeScript source files found.");
    log("JavaScript-only repository detected.");
    log("TypeScript compilation skipped.");
    log("Result: PASS (no TypeScript inputs).");

    publishSummarySafely({
      discovered: 0,
      status: "SKIPPED",
      message: "PASS - no TypeScript inputs",
      durationMs: Date.now() - startedAt,
    });

    return EXIT_CODES.SUCCESS;
  }

  log("");
  log("Discovered source files:");

  for (const file of files) {
    log(
      `  - ${toRepositoryPath(file)}`
    );
  }

  /*
   * TypeScript inputs exist:
   * Both project configuration and compiler are required.
   */
  validateConfiguration();

  const compiler = getCompiler();

  const compilerStatus = runTypeScriptCompiler(
    compiler
  );

  const durationMs = Date.now() - startedAt;

  if (compilerStatus !== EXIT_CODES.SUCCESS) {
    reportError(
      "TypeScript compilation failed. Review compiler diagnostics."
    );

    publishSummarySafely({
      discovered: files.length,
      status: "FAILED",
      message: "TypeScript compiler reported errors",
      durationMs,
    });

    return EXIT_CODES.VALIDATION_FAILURE;
  }

  log("");
  log("====================================================");
  log("TYPESCRIPT VALIDATION PASSED");
  log("====================================================");

  log(
    `Validated project inputs: ${files.length}`
  );

  publishSummarySafely({
    discovered: files.length,
    status: "PASSED",
    message: "TypeScript compilation successful",
    durationMs,
  });

  return EXIT_CODES.SUCCESS;
}

// =============================================================================
// 13. APPLICATION ENTRY POINT
// =============================================================================

try {
  process.exitCode = main();

} catch (error) {
  const message = (
    error instanceof Error
      ? error.message
      : String(error)
  );

  reportError(message);

  publishSummarySafely({
    discovered: 0,
    status: "FAILED",
    message,
    durationMs: 0,
  });

  process.exitCode = (
    error?.code === "SIGINT"
      ? EXIT_CODES.INTERRUPTED
      : EXIT_CODES.CONFIGURATION_ERROR
  );
}

// =============================================================================
// END OF MEDORBITS TYPESCRIPT VALIDATION ENGINE
// POLICY  : MO-CI-TYPESCRIPT-001
// VERSION : 3.0.0
// =============================================================================
