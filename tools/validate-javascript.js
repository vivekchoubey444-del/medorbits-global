
#!/usr/bin/env node

/**
 * MedOrbits JavaScript Syntax Validator
 * File: tools/validate-javascript.js
 * Version: 3.0.0
 *
 * Requirements:
 *   Node.js >= 22
 *
 * Usage:
 *   node tools/validate-javascript.js
 *   node tools/validate-javascript.js tools scripts
 *   node tools/validate-javascript.js server.js
 *   node tools/validate-javascript.js --strict
 *
 * Options:
 *   --help          Show help.
 *   --version       Show version.
 *   --strict        Treat skipped files as validation failures.
 *   --max-files N   Maximum number of files to validate.
 *   --timeout N     Per-file syntax-check timeout in milliseconds.
 *
 * Safety:
 *   - Uses Node.js built-in --check.
 *   - Does not execute application code.
 *   - Does not modify source files.
 *   - Rejects symbolic links.
 *   - Rejects paths outside the repository.
 *   - Excludes dependency and generated directories.
 *   - Limits file count, timeout and process output.
 */

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SCRIPT_FILE = fileURLToPath(import.meta.url);
const SCRIPT_DIR = path.dirname(SCRIPT_FILE);
const ROOT = fs.realpathSync(path.resolve(SCRIPT_DIR, ".."));

const VERSION = "3.0.0";
const NODE = process.execPath;

const DEFAULT_TIMEOUT_MS = 30000;
const DEFAULT_MAX_FILES = 10000;
const MAX_BUFFER = 5 * 1024 * 1024;
const MAX_DIAGNOSTIC_LINES = 20;

const EXTENSIONS = new Set([
  ".js",
  ".cjs",
  ".mjs"
]);

const EXCLUDED_DIRS = new Set([
  ".git",
  "node_modules",
  ".venv",
  "venv",
  "vendor",
  "__pycache__",
  "dist",
  "build",
  "coverage",
  ".next",
  ".nuxt",
  ".pytest_cache",
  ".mypy_cache",
  ".ruff_cache",
  ".turbo",
  ".cache"
]);

const results = {
  checked: 0,
  passed: 0,
  failed: 0,
  skipped: 0
};

const failures = [];
const warnings = [];

let strictMode = false;
let timeoutMs = DEFAULT_TIMEOUT_MS;
let maxFiles = DEFAULT_MAX_FILES;

function printHelp() {
  console.log(`
MedOrbits JavaScript Syntax Validator v${VERSION}

Usage:
  node tools/validate-javascript.js [options] [paths...]

Examples:
  node tools/validate-javascript.js
  node tools/validate-javascript.js tools scripts
  node tools/validate-javascript.js server.js
  node tools/validate-javascript.js --strict
  node tools/validate-javascript.js --max-files 5000
  node tools/validate-javascript.js --timeout 60000

Options:
  --help          Display help.
  --version       Display version.
  --strict        Treat skipped files as failures.
  --max-files N   Maximum files to validate (1-100000).
  --timeout N     Timeout per file in milliseconds (1000-120000).

Supported extensions:
  .js
  .cjs
  .mjs

Excluded directories:
  ${[...EXCLUDED_DIRS].join(", ")}

Exit codes:
  0  All checks passed.
  1  Validation failure or strict-mode skip.
  2  Configuration or runtime error.

Safety:
  Uses node --check without executing application code.
  Does not modify source files or install dependencies.
`);
}

function relativePath(file) {
  return path.relative(ROOT, file).split(path.sep).join("/");
}

function isInsideRoot(target) {
  const relative = path.relative(ROOT, target);

  return (
    relative === "" ||
    (
      relative !== ".." &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative)
    )
  );
}

function recordPass(file) {
  results.checked++;
  results.passed++;

  console.log(`[PASS] ${relativePath(file)}`);
}

function recordFailure(file, message) {
  results.checked++;
  results.failed++;

  const description = `${relativePath(file)}: ${message}`;

  failures.push(description);

  console.error(`[FAIL] ${description}`);
}

function recordSkip(message) {
  results.skipped++;

  warnings.push(message);

  console.warn(`[SKIP] ${message}`);
}

function parsePositiveInteger(value, option, minimum, maximum) {
  if (!/^\d+$/.test(value ?? "")) {
    throw new Error(`${option} requires a positive integer.`);
  }

  const number = Number(value);

  if (
    !Number.isSafeInteger(number) ||
    number < minimum ||
    number > maximum
  ) {
    throw new Error(
      `${option} must be between ${minimum} and ${maximum}.`
    );
  }

  return number;
}

function parseArguments(args) {
  const targets = [];

  for (let index = 0; index < args.length; index++) {
    const argument = args[index];

    if (argument === "--help" || argument === "-h") {
      printHelp();
      return null;
    }

    if (argument === "--version") {
      console.log(
        `MedOrbits JavaScript Syntax Validator v${VERSION}`
      );
      return null;
    }

    if (argument === "--strict") {
      strictMode = true;
      continue;
    }

    if (
      argument === "--max-files" ||
      argument === "--timeout"
    ) {
      const value = args[index + 1];

      if (!value || value.startsWith("--")) {
        throw new Error(`${argument} requires a value.`);
      }

      index++;

      if (argument === "--max-files") {
        maxFiles = parsePositiveInteger(
          value,
          argument,
          1,
          100000
        );
      } else {
        timeoutMs = parsePositiveInteger(
          value,
          argument,
          1000,
          120000
        );
      }

      continue;
    }

    if (argument.startsWith("-")) {
      throw new Error(`Unknown option: ${argument}`);
    }

    targets.push(argument);
  }

  return targets;
}

function verifyRealPath(target, label) {
  const realPath = fs.realpathSync(target);

  if (!isInsideRoot(realPath)) {
    throw new Error(
      `${label} resolves outside the repository: ${target}`
    );
  }

  return realPath;
}

function collectFiles(directory, output = []) {
  const realDirectory = verifyRealPath(
    directory,
    "Directory"
  );

  const directoryStat = fs.lstatSync(directory);

  if (
    directoryStat.isSymbolicLink() ||
    !directoryStat.isDirectory()
  ) {
    throw new Error(
      `Directory is not a regular directory: ${relativePath(directory)}`
    );
  }

  let entries;

  try {
    entries = fs.readdirSync(directory, {
      withFileTypes: true
    });
  } catch (error) {
    throw new Error(
      `Cannot read directory ${relativePath(directory)}: ${error.message}`
    );
  }

  entries.sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    const fullPath = path.join(realDirectory, entry.name);

    if (entry.isSymbolicLink()) {
      recordSkip(
        `Symbolic link ignored: ${relativePath(fullPath)}`
      );
      continue;
    }

    if (entry.isDirectory()) {
      if (EXCLUDED_DIRS.has(entry.name)) {
        continue;
      }

      collectFiles(fullPath, output);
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
      output.push(fullPath);

      if (output.length > maxFiles) {
        throw new Error(
          `File limit exceeded (${maxFiles}). Use --max-files to adjust it.`
        );
      }
    }
  }

  return output;
}

function resolveTargets(targets) {
  const files = [];

  for (const target of targets) {
    const absolute = path.resolve(ROOT, target);

    if (!isInsideRoot(absolute)) {
      throw new Error(
        `Path outside repository rejected: ${target}`
      );
    }

    let stat;

    try {
      stat = fs.lstatSync(absolute);
    } catch (error) {
      throw new Error(
        `Cannot access ${target}: ${error.message}`
      );
    }

    if (stat.isSymbolicLink()) {
      throw new Error(
        `Symbolic links are not permitted: ${target}`
      );
    }

    const realPath = verifyRealPath(
      absolute,
      "Target"
    );

    if (stat.isFile()) {
      const extension = path.extname(realPath).toLowerCase();

      if (!EXTENSIONS.has(extension)) {
        throw new Error(
          `Unsupported JavaScript extension: ${target}`
        );
      }

      files.push(realPath);
      continue;
    }

    if (stat.isDirectory()) {
      files.push(...collectFiles(realPath));
      continue;
    }

    throw new Error(
      `Unsupported filesystem entry: ${target}`
    );
  }

  const uniqueFiles = [...new Set(files)].sort();

  if (uniqueFiles.length > maxFiles) {
    throw new Error(
      `File limit exceeded (${maxFiles}). Found ${uniqueFiles.length} files.`
    );
  }

  return uniqueFiles;
}

function validateFile(file) {
  let stat;

  try {
    stat = fs.lstatSync(file);

    if (stat.isSymbolicLink()) {
      return {
        ok: false,
        message: "Symbolic links are not permitted."
      };
    }

    if (!stat.isFile()) {
      return {
        ok: false,
        message: "Not a regular file."
      };
    }

    const realPath = verifyRealPath(file, "File");

    if (realPath !== file) {
      return {
        ok: false,
        message: "File path changed during validation."
      };
    }
  } catch (error) {
    return {
      ok: false,
      message: `File inspection failed: ${error.message}`
    };
  }

  const result = spawnSync(
    NODE,
    ["--check", file],
    {
      cwd: ROOT,
      encoding: "utf8",
      timeout: timeoutMs,
      maxBuffer: MAX_BUFFER,
      windowsHide: true,
      shell: false,
      stdio: ["ignore", "pipe", "pipe"]
    }
  );

  if (result.error) {
    const timedOut =
      result.error.code === "ETIMEDOUT";

    return {
      ok: false,
      message: timedOut
        ? `Syntax check exceeded ${timeoutMs} ms.`
        : `Node.js syntax checker failed: ${result.error.message}`,
      stdout: result.stdout,
      stderr: result.stderr
    };
  }

  if (result.signal) {
    return {
      ok: false,
      message: `Syntax checker terminated by signal ${result.signal}.`,
      stdout: result.stdout,
      stderr: result.stderr
    };
  }

  if (result.status !== 0) {
    return {
      ok: false,
      message: `Node.js syntax check exited with code ${result.status}.`,
      stdout: result.stdout,
      stderr: result.stderr
    };
  }

  return {
    ok: true
  };
}

function printDiagnostics(output) {
  if (!output || !output.trim()) {
    return;
  }

  const lines = output
    .trim()
    .split(/\r?\n/)
    .slice(0, MAX_DIAGNOSTIC_LINES);

  for (const line of lines) {
    console.error(`  ${line}`);
  }

  if (output.trim().split(/\r?\n/).length > MAX_DIAGNOSTIC_LINES) {
    console.error("  ... additional diagnostic output omitted.");
  }
}

function printSummary() {
  console.log("\n============================================================");
  console.log("MedOrbits JavaScript Validation Summary");
  console.log("============================================================");
  console.log(`Checked: ${results.checked}`);
  console.log(`Passed:  ${results.passed}`);
  console.log(`Failed:  ${results.failed}`);
  console.log(`Skipped: ${results.skipped}`);
  console.log("============================================================");

  if (failures.length > 0) {
    console.error("\nFailure details:");

    for (const failure of failures) {
      console.error(` - ${failure}`);
    }
  }

  if (strictMode && results.skipped > 0) {
    console.error(
      "\n[RESULT] FAILED: Strict mode does not allow skipped checks."
    );

    process.exitCode = 1;
    return;
  }

  if (results.failed > 0) {
    console.error(
      "\n[RESULT] JAVASCRIPT VALIDATION FAILED"
    );

    process.exitCode = 1;
    return;
  }

  if (results.skipped > 0) {
    console.log(
      "\n[RESULT] Completed with skipped checks."
    );
  } else {
    console.log(
      "\n[RESULT] All discovered JavaScript files passed syntax validation."
    );
  }

  process.exitCode = 0;
}

function main() {
  const targets = parseArguments(
    process.argv.slice(2)
  );

  if (targets === null) {
    return;
  }

  let files;

  try {
    files = targets.length > 0
      ? resolveTargets(targets)
      : collectFiles(ROOT);
  } catch (error) {
    console.error(`[ERROR] ${error.message}`);
    process.exitCode = 2;
    return;
  }

  if (files.length === 0) {
    recordSkip("No JavaScript files found.");

    if (strictMode) {
      process.exitCode = 1;
    }

    return;
  }

  console.log("============================================================");
  console.log("MedOrbits JavaScript Syntax Validation");
  console.log("============================================================");
  console.log(`Repository: ${ROOT}`);
  console.log(`Version:    ${VERSION}`);
  console.log(`Node:       ${process.version}`);
  console.log(`Timeout:    ${timeoutMs} ms`);
  console.log(`Max files:  ${maxFiles}`);
  console.log(`Strict:     ${strictMode ? "yes" : "no"}`);
  console.log(`Files:      ${files.length}`);
  console.log("============================================================");

  for (const file of files) {
    const result = validateFile(file);

    if (result.ok) {
      recordPass(file);
      continue;
    }

    recordFailure(file, result.message);

    printDiagnostics(result.stderr);
    printDiagnostics(result.stdout);
  }

  printSummary();
}

try {
  main();
} catch (error) {
  console.error(
    `[FATAL] ${error?.stack || error?.message || String(error)}`
  );

  process.exitCode = 2;
}
