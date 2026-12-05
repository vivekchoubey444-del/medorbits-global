
#!/usr/bin/env node

/**
 * MedOrbits Repository Validation Runner
 * File: tools/validate-repository.js
 * Version: 3.1.0
 *
 * Requirements:
 *   Node.js >= 22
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
 *   0 = all required checks passed
 *   1 = validation failure or strict-mode skipped check
 *   2 = runner configuration or runtime error
 *
 * Safety:
 *   - Does not install dependencies.
 *   - Does not execute application entry points.
 *   - Does not modify repository source files.
 *   - Executes only explicitly configured validators.
 *   - Rejects symbolic links in validator paths.
 *   - Does not invoke a shell.
 */

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SCRIPT_FILE = fileURLToPath(import.meta.url);
const SCRIPT_DIR = path.dirname(SCRIPT_FILE);

const ROOT = fs.realpathSync(
  path.resolve(SCRIPT_DIR, "..")
);

const VERSION = "3.1.0";
const NODE = process.execPath;

const DEFAULT_TIMEOUT_MS = 180000;
const DEFAULT_MAX_BUFFER_MB = 10;

const VALID_STATUSES = new Set([
  "PASS",
  "FAIL",
  "SKIP"
]);

const CHECKS = Object.freeze([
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
]);

function parsePositiveInteger(
  value,
  option,
  minimum,
  maximum
) {
  if (
    typeof value !== "string" ||
    !/^\d+$/.test(value)
  ) {
    throw new Error(
      `${option} requires a positive integer.`
    );
  }

  const parsed = Number(value);

  if (
    !Number.isSafeInteger(parsed) ||
    parsed < minimum ||
    parsed > maximum
  ) {
    throw new Error(
      `${option} must be between ${minimum} and ${maximum}.`
    );
  }

  return parsed;
}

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

    if (seen.has(arg)) {
      throw new Error(
        `Duplicate argument: ${arg}`
      );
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
        const value = argv[index + 1];

        if (!value || value.startsWith("--")) {
          throw new Error(
            "--timeout requires a value."
          );
        }

        options.timeout = parsePositiveInteger(
          value,
          "--timeout",
          1000,
          3600000
        );

        index += 1;
        break;
      }

      case "--max-buffer": {
        const value = argv[index + 1];

        if (!value || value.startsWith("--")) {
          throw new Error(
            "--max-buffer requires a value."
          );
        }

        const megabytes = parsePositiveInteger(
          value,
          "--max-buffer",
          1,
          256
        );

        options.maxBuffer =
          megabytes * 1024 * 1024;

        index += 1;
        break;
      }

      default:
        throw new Error(
          `Unknown argument: ${arg}`
        );
    }
  }

  if (options.help && options.version) {
    throw new Error(
      "--help and --version cannot be used together."
    );
  }

  return options;
}

function printHelp() {
  console.log(`
MedOrbits Repository Validation Runner v${VERSION}

Usage:
  node tools/validate-repository.js [options]

Options:
  --strict              Treat missing or skipped validators as failures.
  --json                Output machine-readable JSON only.
  --timeout <ms>        Per-validator timeout (1000-3600000).
  --max-buffer <mb>     Maximum output buffer per validator (1-256).
  --help, -h            Display help.
  --version             Display version.

Configured validators:
  tools/validate-javascript.js
  tools/validate-json.js
  tools/validate-json-schema.js
  tools/validate-yaml.js
  tools/validate-html.js

Behavior:
  - Executes validators sequentially.
  - Uses the current Node.js executable.
  - Does not invoke a shell.
  - Does not install dependencies.
  - Does not modify repository source files.
  - Skips missing validators in standard mode.
  - Fails missing validators in strict mode.

Exit codes:
  0 = all required checks passed
  1 = validation failure or strict-mode skipped check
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
  return path.relative(ROOT, target)
    .split(path.sep)
    .join("/");
}

function createResult(
  name,
  status,
  detail = "",
  durationMs = 0
) {
  return {
    name,
    status,
    detail,
    durationMs: Number(
      durationMs.toFixed(2)
    )
  };
}

function validateRoot() {
  try {
    const stat = fs.lstatSync(ROOT);

    if (
      stat.isSymbolicLink() ||
      !stat.isDirectory()
    ) {
      return "Repository root must be a real directory.";
    }

    const realRoot = fs.realpathSync(ROOT);

    if (path.resolve(realRoot) !== path.resolve(ROOT)) {
      return "Repository root resolves to an unexpected location.";
    }

    return null;
  } catch (error) {
    return (
      `Repository root validation failed: ${error.message}`
    );
  }
}

function validateConfiguration() {
  const names = new Set();
  const files = new Set();

  if (
    !Array.isArray(CHECKS) ||
    CHECKS.length === 0
  ) {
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

    if (
      path.isAbsolute(check.file) ||
      check.file.includes("\0")
    ) {
      return (
        `Invalid validator path: ${check.file}`
      );
    }

    const resolved = path.resolve(
      ROOT,
      check.file
    );

    if (!isInsideRoot(resolved)) {
      return (
        `Validator path escapes repository root: ${check.file}`
      );
    }

    if (names.has(check.name)) {
      return (
        `Duplicate validator name: ${check.name}`
      );
    }

    if (files.has(resolved)) {
      return (
        `Duplicate validator file: ${check.file}`
      );
    }

    names.add(check.name);
    files.add(resolved);
  }

  return null;
}

function inspectPathWithoutSymlinks(target) {
  if (!isInsideRoot(target)) {
    return {
      ok: false,
      reason: "Path escapes repository root."
    };
  }

  const relative = path.relative(
    ROOT,
    target
  );

  const components = relative
    .split(path.sep)
    .filter(Boolean);

  let current = ROOT;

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
        reason: (
          `Cannot inspect ${getRelativePath(current)}: ${error.message}`
        )
      };
    }

    if (stat.isSymbolicLink()) {
      return {
        ok: false,
        reason: (
          `Symbolic link rejected: ${getRelativePath(current)}`
        )
      };
    }
  }

  try {
    const realPath = fs.realpathSync(target);

    if (
      !isInsideRoot(realPath) ||
      path.resolve(realPath) !== path.resolve(target)
    ) {
      return {
        ok: false,
        reason: "Resolved path differs from the expected repository path."
      };
    }
  } catch (error) {
    return {
      ok: false,
      reason: (
        `Cannot resolve validator path: ${error.message}`
      )
    };
  }

  return {
    ok: true
  };
}

function getProcessOutput(result) {
  const stdout = Buffer.isBuffer(result.stdout)
    ? result.stdout.toString("utf8")
    : typeof result.stdout === "string"
      ? result.stdout
      : "";

  const stderr = Buffer.isBuffer(result.stderr)
    ? result.stderr.toString("utf8")
    : typeof result.stderr === "string"
      ? result.stderr
      : "";

  return [stdout, stderr]
    .filter(Boolean)
    .join("\n")
    .trim();
}

function runCheck(check, options) {
  const started = process.hrtime.bigint();

  const script = path.resolve(
    ROOT,
    check.file
  );

  if (!isInsideRoot(script)) {
    return createResult(
      check.name,
      "FAIL",
      `Validator path escapes repository root: ${check.file}`
    );
  }

  const inspection = inspectPathWithoutSymlinks(
    script
  );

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

  if (stat.isSymbolicLink()) {
    return createResult(
      check.name,
      "FAIL",
      "Symbolic links are not permitted."
    );
  }

  if (!stat.isFile()) {
    return createResult(
      check.name,
      "FAIL",
      "Validator is not a regular file."
    );
  }

  if (stat.size === 0) {
    return createResult(
      check.name,
      "FAIL",
      "Validator file is empty."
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
      stdio: [
        "ignore",
        "pipe",
        "pipe"
      ],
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

  const output = getProcessOutput(result);

  if (result.error) {
    let message;

    if (result.error.code === "ETIMEDOUT") {
      message = (
        `Validator timed out after ${options.timeout} ms.`
      );
    } else if (
      result.error.code === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER"
    ) {
      message = (
        "Validator exceeded the configured output buffer."
      );
    } else {
      message = (
        `Could not execute validator: ${result.error.message}`
      );
    }

    return createResult(
      check.name,
      "FAIL",
      [message, output]
        .filter(Boolean)
        .join("\n"),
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

  if (
    result.status === null ||
    result.status === undefined
  ) {
    return createResult(
      check.name,
      "FAIL",
      [
        "Validator returned no exit status.",
        output
      ].filter(Boolean).join("\n"),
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
  console.log(
    `\n[${result.status}] ${result.name}`
  );

  if (result.detail) {
    for (const line of result.detail.split(/\r?\n/)) {
      console.log(`  ${line}`);
    }
  }

  console.log(
    `  Duration: ${result.durationMs.toFixed(2)} ms`
  );
}

function buildSummary(
  results,
  durationMs,
  options
) {
  const passed = results.filter(
    result => result.status === "PASS"
  ).length;

  const failed = results.filter(
    result => result.status === "FAIL"
  ).length;

  const skipped = results.filter(
    result => result.status === "SKIP"
  ).length;

  const exitCode = (
    failed > 0 ||
    (options.strict && skipped > 0)
  ) ? 1 : 0;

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
    durationMs: Number(
      durationMs.toFixed(2)
    ),
    results,
    exitCode,
    note: (
      "Passing these checks does not guarantee application runtime, security, or deployment success."
    )
  };
}

function printSummary(summary, jsonMode) {
  if (jsonMode) {
    process.stdout.write(
      `${JSON.stringify(summary, null, 2)}\n`
    );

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
  console.log(
    `Duration:   ${(summary.durationMs / 1000).toFixed(2)} seconds`
  );
  console.log("============================================================");

  if (summary.exitCode !== 0) {
    console.error(
      "\n[RESULT] REPOSITORY VALIDATION FAILED"
    );

    for (const result of summary.results) {
      if (result.status === "FAIL") {
        console.error(
          ` - ${result.name}: ${result.detail.split(/\r?\n/)[0]}`
        );
      }
    }

    if (
      summary.mode === "strict" &&
      summary.skipped > 0
    ) {
      console.error(
        " - Strict mode rejects skipped validators."
      );
    }
  } else if (summary.skipped > 0) {
    console.log(
      "\n[RESULT] COMPLETED WITH SKIPPED CHECKS."
    );

    console.log(
      "[NOTE] Skipped checks are not counted as passed."
    );
  } else {
    console.log(
      "\n[RESULT] ALL CONFIGURED VALIDATORS PASSED."
    );
  }

  console.log(`\n${summary.note}`);
}

function main() {
  const options = parseArguments(
    process.argv.slice(2)
  );

  if (options.help) {
    printHelp();
    return 0;
  }

  if (options.version) {
    console.log(
      `MedOrbits Repository Validation Runner v${VERSION}`
    );

    return 0;
  }

  const rootError = validateRoot();

  if (rootError) {
    throw new Error(rootError);
  }

  const configurationError =
    validateConfiguration();

  if (configurationError) {
    throw new Error(configurationError);
  }

  const started = process.hrtime.bigint();

  if (!options.json) {
    console.log("============================================================");
    console.log("MedOrbits Repository Health Check");
    console.log("============================================================");
    console.log(`Root:       ${ROOT}`);
    console.log(`Version:    ${VERSION}`);
    console.log(`Node:       ${process.version}`);
    console.log(
      `Mode:       ${options.strict ? "strict" : "standard"}`
    );
    console.log(`Checks:     ${CHECKS.length}`);
    console.log(`Timeout:    ${options.timeout} ms`);
    console.log(
      `Max buffer: ${(options.maxBuffer / 1024 / 1024).toFixed(0)} MB`
    );
    console.log("============================================================");
  }

  const results = [];

  for (const check of CHECKS) {
    if (!options.json) {
      console.log(`\n[RUN] ${check.name}`);
    }

    const result = runCheck(
      check,
      options
    );

    if (!VALID_STATUSES.has(result.status)) {
      throw new Error(
        `Invalid result status: ${check.name}`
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

  const summary = buildSummary(
    results,
    durationMs,
    options
  );

  printSummary(
    summary,
    options.json
  );

  return summary.exitCode;
}

try {
  process.exitCode = main();
} catch (error) {
  if (process.argv.includes("--json")) {
    process.stderr.write(
      `${JSON.stringify({
        tool: "MedOrbits Repository Validation Runner",
        version: VERSION,
        error: error.message,
        exitCode: 2
      }, null, 2)}\n`
    );
  } else {
    console.error(
      `[FATAL] Repository validation failed: ${error.message}`
    );
  }

  process.exitCode = 2;
}
