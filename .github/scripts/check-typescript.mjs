#!/usr/bin/env node

/**
 * =============================================================================
 * MEDORBITS -- TYPESCRIPT VALIDATION ENGINE
 * =============================================================================
 *
 * File: .github/scripts/check-typescript.mjs
 * Policy: MO-CI-TYPESCRIPT-001
 * Version: 2.0.0
 *
 * Purpose:
 *   Validate TypeScript source files without generating false TS18003
 *   failures in JavaScript-only repositories.
 *
 * Behavior:
 *   1. Discover TypeScript source files recursively.
 *   2. Ignore dependencies, generated files and build directories.
 *   3. Skip compilation successfully when no TypeScript inputs exist.
 *   4. Require tsconfig.json when TypeScript inputs exist.
 *   5. Run the locally installed TypeScript compiler.
 *   6. Report compiler failures and GitHub Actions annotations.
 *   7. Publish a GitHub Actions job summary.
 *
 * Requirements:
 *   - Node.js 22+
 *   - TypeScript development dependency when TS files exist.
 *
 * Security:
 *   - No shell command interpolation.
 *   - No source-file modifications.
 *   - No application source execution.
 *
 * =============================================================================
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const VERSION = "2.0.0";

const SCRIPT_DIRECTORY = path.dirname(
  fileURLToPath(import.meta.url)
);

const ROOT = path.resolve(
  SCRIPT_DIRECTORY,
  "../.."
);

const CONFIG = path.join(ROOT, "tsconfig.json");

const TYPESCRIPT_COMPILER = path.join(
  ROOT,
  "node_modules",
  "typescript",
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

const EXIT_CODES = {
  SUCCESS: 0,
  VALIDATION_FAILURE: 1,
  CONFIGURATION_ERROR: 2,
};

function log(message = "") {
  console.log(message);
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
  if (file) {
    console.error(
      `::error file=${escapeAnnotation(file)}::` +
      escapeAnnotation(message)
    );
    return;
  }

  console.error(
    `::error::${escapeAnnotation(message)}`
  );
}

function isExcluded(directoryName) {
  return EXCLUDED.has(directoryName);
}

/**
 * Recursively discover TypeScript source files.
 *
 * Symbolic links are ignored to prevent traversal outside the repository.
 */
function discover(directory, results = []) {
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

      discover(absolute, results);
      continue;
    }

    if (!entry.isFile()) {
      continue;
    }

    if (
      EXTENSIONS.has(
        path.extname(entry.name).toLowerCase()
      )
    ) {
      results.push(absolute);
    }
  }

  return results;
}

/**
 * Check whether a path is a regular file.
 */
function isRegularFile(filename) {
  try {
    return fs.lstatSync(filename).isFile();
  } catch {
    return false;
  }
}

/**
 * Resolve the locally installed TypeScript compiler.
 */
function getCompiler() {
  if (!isRegularFile(TYPESCRIPT_COMPILER)) {
    throw new Error(
      "Local TypeScript compiler not found. " +
      "Install TypeScript as a development dependency: " +
      "npm install --save-dev typescript"
    );
  }

  return TYPESCRIPT_COMPILER;
}

/**
 * Validate the TypeScript project configuration.
 */
function validateConfiguration() {
  if (!isRegularFile(CONFIG)) {
    throw new Error(
      "TypeScript source files exist, but tsconfig.json " +
      "is missing or is not a regular file."
    );
  }

  try {
    const contents = fs.readFileSync(
      CONFIG,
      "utf8"
    );

    if (!contents.trim()) {
      throw new Error("tsconfig.json is empty.");
    }
  } catch (error) {
    throw new Error(
      `Cannot read tsconfig.json: ${error.message}`
    );
  }
}

/**
 * Execute the local TypeScript compiler.
 *
 * Using process.execPath avoids shell interpolation and .cmd
 * compatibility issues on Windows.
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
      maxBuffer: 16 * 1024 * 1024,
    }
  );

  if (result.error) {
    throw new Error(
      `Unable to execute TypeScript compiler: ${result.error.message}`
    );
  }

  if (result.stdout) {
    log(result.stdout.trimEnd());
  }

  if (result.stderr) {
    console.error(result.stderr.trimEnd());
  }

  if (result.signal) {
    throw new Error(
      `TypeScript compiler terminated by signal: ${result.signal}`
    );
  }

  if (result.status !== 0) {
    return result.status ?? EXIT_CODES.VALIDATION_FAILURE;
  }

  return EXIT_CODES.SUCCESS;
}

/**
 * Write GitHub Actions summary.
 */
function publishSummary({
  discovered,
  status,
  message,
}) {
  const summaryFile = process.env.GITHUB_STEP_SUMMARY;

  const summary = [
    "",
    "## MedOrbits -- TypeScript Validation",
    "",
    "| Metric | Result |",
    "|---|---|",
    `| Policy | MO-CI-TYPESCRIPT-001 |`,
    `| Version | ${VERSION} |`,
    `| Source files discovered | ${discovered} |`,
    `| Status | ${status} |`,
    `| Result | ${message} |`,
    "",
  ].join("\n");

  if (!summaryFile) {
    log(summary);
    return;
  }

  fs.appendFileSync(
    summaryFile,
    summary,
    "utf8"
  );
}

/**
 * Main validation workflow.
 */
function main() {
  log("");
  log("====================================================");
  log("MEDORBITS -- TYPESCRIPT VALIDATION");
  log("====================================================");
  log(`Policy: MO-CI-TYPESCRIPT-001`);
  log(`Version: ${VERSION}`);
  log(`Repository: ${ROOT}`);
  log(`Node.js: ${process.version}`);
  log("");

  if (!fs.existsSync(ROOT)) {
    throw new Error(
      `Repository root does not exist: ${ROOT}`
    );
  }

  const files = discover(ROOT);

  log(`Discovered TypeScript files: ${files.length}`);

  /*
   * JavaScript-only repository:
   * Do not invoke tsc. This prevents TS18003 when no
   * TypeScript source files are present.
   */
  if (files.length === 0) {
    log("");
    log("No TypeScript source files found.");
    log("JavaScript-only repository detected.");
    log("TypeScript compilation skipped.");
    log("Result: PASS (no TypeScript inputs).");

    publishSummary({
      discovered: 0,
      status: "SKIPPED",
      message: "PASS -- no TypeScript inputs",
    });

    return EXIT_CODES.SUCCESS;
  }

  log("");
  log("Discovered source files:");

  for (const file of files) {
    log(`  - ${path.relative(ROOT, file)}`);
  }

  /*
   * TypeScript inputs exist:
   * Configuration and compiler are now required.
   */
  validateConfiguration();

  const compiler = getCompiler();

  const compilerStatus = runTypeScriptCompiler(
    compiler
  );

  if (compilerStatus !== EXIT_CODES.SUCCESS) {
    reportError(
      "TypeScript compilation failed. Review compiler diagnostics."
    );

    publishSummary({
      discovered: files.length,
      status: "FAILED",
      message: "TypeScript compiler reported errors",
    });

    return EXIT_CODES.VALIDATION_FAILURE;
  }

  log("");
  log("====================================================");
  log("TYPESCRIPT VALIDATION PASSED");
  log("====================================================");
  log(`Validated project inputs: ${files.length}`);

  publishSummary({
    discovered: files.length,
    status: "PASSED",
    message: "TypeScript compilation successful",
  });

  return EXIT_CODES.SUCCESS;
}

try {
  process.exitCode = main();
} catch (error) {
  reportError(error.message);

  try {
    publishSummary({
      discovered: 0,
      status: "FAILED",
      message: error.message,
    });
  } catch (summaryError) {
    console.error(
      `Unable to publish summary: ${summaryError.message}`
    );
  }

  process.exitCode = EXIT_CODES.CONFIGURATION_ERROR;
}
