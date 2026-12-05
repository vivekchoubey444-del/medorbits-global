
#!/usr/bin/env node

/**
 * MedOrbits Repository Validation Runner
 * File: tools/validate-repository.js
 * Version: 3.0.0
 *
 * Executes explicitly configured repository validators sequentially.
 *
 * Usage:
 *   node tools/validate-repository.js
 *   node tools/validate-repository.js --strict
 *   node tools/validate-repository.js --timeout 120000
 *   node tools/validate-repository.js --max-buffer 20
 *   node tools/validate-repository.js --json
 *   node tools/validate-repository.js --help
 *
 * Exit codes:
 *   0 = all executed checks passed
 *   1 = one or more validation checks failed
 *   2 = runner configuration or runtime error
 *
 * Safety:
 *   - Does not install dependencies.
 *   - Does not execute application entry points.
 *   - Does not modify repository source files.
 *   - Executes only explicitly configured validator scripts.
 *   - Rejects symbolic links in validator paths.
 *   - Does not invoke a shell.
 */

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SCRIPT_FILE = fileURLToPath(import.meta.url);
const SCRIPT_DIR = path.dirname(SCRIPT_FILE);
const ROOT = path.resolve(SCRIPT_DIR, "..");

const VERSION = "3.0.0";
const NODE = process.execPath;

const DEFAULT_TIMEOUT_MS = 180000;
const DEFAULT_MAX_BUFFER_MB = 10;

const VALID_STATUSES = new Set(["PASS", "FAIL", "SKIP"]);

const CHECKS = [
  {
    name: "JavaScript syntax",
    file: "tools/validate-javascript.js"
  },
  {
    name: "JSON syntax",
    file: "tools/validate-json.js"
  },
  {
    name: "JSON Schema",
    file: "tools/validate-json-schema.js"
  },
  {
    name: "YAML syntax",
    file: "tools/validate-yaml.js"
  },
  {
    name: "HTML structure",
    file: "tools/validate-html.js"
  }
];

function parseArguments(argv) {
  const options = {
    strict: false,
    json: false,
    help: false,
    version: false,
    timeout: DEFAULT_TIMEOUT_MS,
    maxBuffer: DEFAULT_MAX_BUFFER_MB * 1024 * 1024
  };

  const seen = new Set();

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (seen.has(arg) && arg !== "--timeout" && arg !== "--max-buffer") {
      throw new Error(`Duplicate argument: ${arg}`);
    }

    seen.add(arg);

    switch (arg) {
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

      case "--version":
        options.version = true;
        break;

      case "--timeout": {
        const value = argv[++index];

        if (!value || !/^\d+$/.test(value)) {
          throw new Error("--timeout requires a positive integer in milliseconds.");
        }

        const parsed = Number(value);

        if (!Number.isSafeInteger(parsed) || parsed < 1000 || parsed > 3600000) {
          throw new Error("--timeout must be between 1000 and 3600000 milliseconds.");
        }

        options.timeout = parsed;
        break;
      }

      case "--max-buffer": {
        const value = argv[++index];

        if (!value || !/^\d+$/.test(value)) {
          throw new Error("--max-buffer requires a positive integer in megabytes.");
        }

        const parsed = Number(value);

        if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 256) {
          throw new Error("--max-buffer must be between 1 and 256 MB.");
        }

        options.maxBuffer = parsed * 1024 * 1024;
        break;
      }

      default:
        throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (options.help && options.version) {
    throw new Error("--help and --version cannot be used together.");
  }

  return options;
}

function printHelp() {
  console.log(`
MedOrbits Repository Validation Runner v${VERSION}

Usage:
  node tools/validate-repository.js [options]

Options:
  --strict              Treat missing validators as failures.
  --json                Output machine-readable JSON.
  --timeout <ms>        Per-validator timeout (1000-3600000).
  --max-buffer <mb>     Maximum output buffer per validator (1-256).
  --help, -h            Display help.
  --version             Display version.

Behavior:
  - Runs validators sequentially.
  - Uses the current Node.js executable.
  - Does not invoke a shell.
  - Does not install dependencies.
  - Does not modify repository files.
  - Skips missing validators unless strict mode is enabled.

Exit codes:
  0 = all executed checks passed
  1 = one or more validation failures
  2 = runner configuration or runtime error
`);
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

function getRelativePath(target) {
  return path.relative(ROOT, target).split(path.sep).join("/");
}

function createResult(name, status, detail = "", durationMs = 0) {
  return {
    name,
    status,
    detail,
    durationMs: Number(durationMs.toFixed(2))
  };
}

function inspectPathWithoutSymlinks(target) {
  const relative = path.relative(ROOT, target);

  if (!isInsideRoot(target)) {
    return {
      ok: false,
      reason: "Path escapes repository root."
    };
  }

  let current = ROOT;

  const components = relative
    .split(path.sep)
    .filter(Boolean);

  for (const component of components) {
    current = path.join(current, component);

    let stat;

    try {
      stat = fs.lstatSync(current);
    } catch (error) {
      if (error.code === "ENOENT") {
        return {
          ok: false,
          missing: true,
          reason: "Path does not exist."
        };
      }

      return {
        ok: false,
        reason: `Cannot inspect path: ${error.message}`
      };
    }

    if (stat.isSymbolicLink()) {
      return {
        ok: false,
        reason: `Symbolic links are not permitted: ${getRelativePath(current)}`
      };
    }
  }

  return {
    ok: true
  };
}

function validateRoot() {
  let stat;

  try {
    stat = fs.lstatSync(ROOT);
  } catch (error) {
    return `Repository root cannot be inspected: ${error.message}`;
  }

  if (stat.isSymbolicLink() || !stat.isDirectory()) {
    return "Repository root must be a real directory, not a symbolic link.";
  }

  const realRoot = fs.realpathSync(ROOT);

  if (path.resolve(realRoot) !== path.resolve(ROOT)) {
    return "Repository root resolves outside its expected location.";
  }

  return null;
}

function validateConfiguration() {
  const names = new Set();
  const files = new Set();

  if (!Array.isArray(CHECKS) || CHECKS.length === 0) {
    return "No validators are configured.";
  }

  for (const check of CHECKS) {
    if (
      !check ||
      typeof check.name !== "string" ||
      typeof check.file !== "string" ||
      !check.name.trim() ||
      !check.file.trim()
    ) {
      return "Invalid validator configuration.";
    }

    if (path.isAbsolute(check.file)) {
      return `Absolute validator paths are not permitted: ${check.file}`;
    }

    if (check.file.includes("\0")) {
      return "Validator path contains a null byte.";
    }

    const resolved = path.resolve(ROOT, check.file);

    if (!isInsideRoot(resolved)) {
      return `Validator path escapes repository root: ${check.file}`;
    }

    if (names.has(check.name)) {
      return `Duplicate validator name: ${check.name}`;
    }

    if (files.has(resolved)) {
      return `Duplicate validator file: ${check.file}`;
    }

    names.add(check.name);
    files.add(resolved);
  }

  return null;
}

function runCheck(check, options) {
  const started = process.hrtime.bigint();
  const script = path.resolve(ROOT, check.file);

  if (!isInsideRoot(script)) {
    return createResult(
      check.name,
      "FAIL",
      `Validator path escapes repository root: ${check.file}`
    );
  }

  const inspection = inspectPathWithoutSymlinks(script);

  if (!inspection.ok) {
    if (inspection.missing) {
      return createResult(
        check.name,
        options.strict ? "FAIL" : "SKIP",
        `Validator not found: ${check.file}`
      );
    }

    return createResult(
      check.name,
      "FAIL",
      inspection.reason
    );
  }

  let stat;

  try {
    stat = fs.lstatSync(script);
  } catch (error) {
    return createResult(
      check.name,
      "FAIL",
      `Cannot inspect validator: ${error.message}`
    );
  }

  if (!stat.isFile()) {
    return createResult(
      check.name,
      "FAIL",
      `Validator is not a regular file: ${check.file}`
    );
  }

  if (stat.size === 0) {
    return createResult(
      check.name,
      "FAIL",
      `Validator file is empty: ${check.file}`
    );
  }

  const result = spawnSync(
    NODE,
    [script],
    {
      cwd: ROOT,
      encoding: "utf8",
      timeout: options.timeout,
      maxBuffer: options.maxBuffer,
      windowsHide: true,
      shell: false,
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...process.env,
        MEDORBITS_VALIDATION_RUNNER: "1",
        MEDORBITS_REPOSITORY_ROOT: ROOT
      }
    }
  );

  const durationMs = Number(
    process.hrtime.bigint() - started
  ) / 1e6;

  const stdout = typeof result.stdout === "string"
    ? result.stdout
    : "";

  const stderr = typeof result.stderr === "string"
    ? result.stderr
    : "";

  const output = [stdout, stderr]
    .filter(Boolean)
    .join("\n")
    .trim();

  if (result.error) {
    const errorCode = result.error.code;

    let message;

    if (errorCode === "ETIMEDOUT") {
      message = `Validator timed out after ${options.timeout} ms.`;
    } else if (errorCode === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER") {
      message = "Validator exceeded the configured output buffer.";
    } else {
      message = `Could not execute validator: ${result.error.message}`;
    }

    return createResult(
      check.name,
      "FAIL",
      [message, output].filter(Boolean).join("\n"),
      durationMs
    );
  }

  if (result.signal) {
    return createResult(
      check.name,
      "FAIL",
      [
        `Validator terminated by signal: ${result.signal}`,
        output
      ].filter(Boolean).join("\n"),
      durationMs
    );
  }

  if (result.status === null || result.status === undefined) {
    return createResult(
      check.name,
      "FAIL",
      `Validator returned no exit status.\n${output}`,
      durationMs
    );
  }

  if (result.status !== 0) {
    return createResult(
      check.name,
      "FAIL",
      [
        `Validator exited with code ${result.status}.`,
        output
      ].filter(Boolean).join("\n"),
      durationMs
    );
  }

  return createResult(
    check.name,
    "PASS",
    output,
    durationMs
  );
}

function printResult(result) {
  console.log(`\n[${result.status}] ${result.name}`);

  if (result.detail) {
    for (const line of result.detail.split(/\r?\n/)) {
      console.log(`  ${line}`);
    }
  }

  console.log(`  Duration: ${result.durationMs.toFixed(2)} ms`);
}

function buildSummary(results, durationMs, options) {
  const passed = results.filter(
    result => result.status === "PASS"
  ).length;

  const failed = results.filter(
    result => result.status === "FAIL"
  ).length;

  const skipped = results.filter(
    result => result.status === "SKIP"
  ).length;

  return {
    tool: "MedOrbits Repository Validation Runner",
    version: VERSION,
    repository: ROOT,
    node: process.version,
    mode: options.strict ? "strict" : "standard",
    passed,
    failed,
    skipped,
    total: results.length,
    durationMs: Number(durationMs.toFixed(2)),
    results,
    exitCode: failed > 0 ? 1 : 0,
    note: "Passing these checks does not guarantee application or deployment success."
  };
}

function printSummary(summary, jsonMode) {
  if (jsonMode) {
    console.log(JSON.stringify(summary, null, 2));
    return;
  }

  console.log("\n============================================================");
  console.log("MedOrbits Repository Validation Summary");
  console.log("============================================================");
  console.log(`Repository: ${summary.repository}`);
  console.log(`Version:    ${summary.version}`);
  console.log(`Node:       ${summary.node}`);
  console.log(`Mode:       ${summary.mode}`);
  console.log(`Passed:     ${summary.passed}`);
  console.log(`Failed:     ${summary.failed}`);
  console.log(`Skipped:    ${summary.skipped}`);
  console.log(`Total:      ${summary.total}`);
  console.log(`Duration:   ${(summary.durationMs / 1000).toFixed(2)} seconds`);
  console.log("============================================================");

  if (summary.failed > 0) {
    console.error("\n[RESULT] REPOSITORY VALIDATION FAILED");

    for (const result of summary.results) {
      if (result.status === "FAIL") {
        console.error(` - ${result.name}`);
      }
    }
  } else if (summary.skipped > 0) {
    console.log("\n[RESULT] VALIDATION COMPLETED WITH SKIPPED CHECKS.");
    console.log("[NOTE] Skipped checks are not counted as passed.");
  } else {
    console.log("\n[RESULT] ALL CONFIGURED VALIDATORS PASSED.");
  }

  console.log(`\n${summary.note}`);
}

function main() {
  const options = parseArguments(process.argv.slice(2));

  if (options.help) {
    printHelp();
    return 0;
  }

  if (options.version) {
    console.log(`MedOrbits Repository Validation Runner v${VERSION}`);
    return 0;
  }

  const rootError = validateRoot();

  if (rootError) {
    throw new Error(rootError);
  }

  const configurationError = validateConfiguration();

  if (configurationError) {
    throw new Error(configurationError);
  }

  const started = process.hrtime.bigint();

  if (!options.json) {
    console.log("============================================================");
    console.log("MedOrbits Repository Health Check");
    console.log("============================================================");
    console.log(`Root:       ${ROOT}`);
    console.log(`Node:       ${process.version}`);
    console.log(`Mode:       ${options.strict ? "strict" : "standard"}`);
    console.log(`Checks:     ${CHECKS.length}`);
    console.log(`Timeout:    ${options.timeout} ms`);
    console.log(`Max buffer: ${(options.maxBuffer / 1024 / 1024).toFixed(0)} MB`);
    console.log("============================================================");
  }

  const results = [];

  for (const check of CHECKS) {
    if (!options.json) {
      console.log(`\n[RUN] ${check.name}`);
    }

    const result = runCheck(check, options);

    if (!VALID_STATUSES.has(result.status)) {
      throw new Error(
        `Invalid result status from validator: ${check.name}`
      );
    }

    results.push(result);

    if (!options.json) {
      printResult(result);
    }
  }

  const durationMs = Number(
    process.hrtime.bigint() - started
  ) / 1e6;

  const summary = buildSummary(results, durationMs, options);

  printSummary(summary, options.json);

  return summary.exitCode;
}

try {
  process.exitCode = main();
} catch (error) {
  console.error(
    `[FATAL] Repository validation runner failed: ${error.message}`
  );

  process.exitCode = 2;
}
