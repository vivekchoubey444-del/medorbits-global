#!/usr/bin/env node

// =============================================================================
// MEDORBITS -- SITE BUILD ORCHESTRATOR
// =============================================================================
//
// File: /scripts/build-site.mjs
// Version: 2.0.0
// Policy: MO-BUILD-001
//
// RUNTIME:
//   Node.js >= 22.13.0
//   npm >= 10.8.0
//
// PURPOSE:
//   Centralized, safe, parallelized repository validation and site building.
//
// BUILD PIPELINE:
//   1. Validate repository configuration.
//   2. Validate JSON and structured data.
//   3. Validate HTML.
//   4. Validate JavaScript syntax, when configured.
//   5. Build document catalogue and document assets.
//   6. Execute the configured project build.
//   7. Verify generated build output.
//   8. Generate a machine-readable build report.
//
// FEATURES:
//   - Parallel independent validation.
//   - Automatic npm script detection.
//   - Optional direct script fallbacks.
//   - Dry-run support.
//   - JSON reporting.
//   - Configurable stage skipping.
//   - Configurable concurrency.
//   - Per-command timeout.
//   - Safe output-directory validation.
//   - Symlink protection.
//   - No shell command execution.
//   - No automatic deletion of existing output.
//   - No deployment or publishing.
//
// ENVIRONMENT:
//   SITE_BUILD_DIR
//   SITE_BUILD_TIMEOUT
//   SITE_BUILD_JOBS
//   SITE_BUILD_RUN_PROJECT
//   SITE_BUILD_SKIP_OPTIONAL
//
// USAGE:
//   node scripts/build-site.mjs
//   node scripts/build-site.mjs --dry-run
//   node scripts/build-site.mjs --json
//   node scripts/build-site.mjs --strict
//   node scripts/build-site.mjs --skip=html,json
//   node scripts/build-site.mjs --jobs=4
//   node scripts/build-site.mjs --output=dist-public
//   node scripts/build-site.mjs --help
//
// SAFETY:
//   - Does not delete existing build output.
//   - Does not invoke a shell to execute commands.
//   - Does not print environment variables or secrets.
//   - Does not automatically deploy or publish.
//   - Does not overwrite original documents.
//   - Does not automatically brand third-party documents.
//   - Rejects symlinked build output paths.
//
// =============================================================================

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";


// =============================================================================
// 01. PROJECT PATHS AND RUNTIME
// =============================================================================

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(SCRIPT_DIR, "..");

const PACKAGE_FILE = path.join(ROOT_DIR, "package.json");

const NODE_COMMAND = process.execPath;

const DEFAULT_BUILD_DIR =
  process.env.SITE_BUILD_DIR || "dist";

const DEFAULT_TIMEOUT_MS = 10 * 60 * 1000;

const MIN_TIMEOUT_MS = 10_000;
const MAX_TIMEOUT_MS = 60 * 60 * 1000;

const DEFAULT_JOBS = Math.max(
  1,
  Math.min(4, Number(process.env.SITE_BUILD_JOBS) || 3),
);

const MAX_JOBS = 8;

const EXIT = Object.freeze({
  SUCCESS: 0,
  FAILURE: 1,
  INVALID_ARGUMENT: 2,
});


// =============================================================================
// 02. BUILD STAGES
// =============================================================================

/**
 * A package script is preferred when available.
 * A direct script is used only when its corresponding package script
 * is unavailable.
 *
 * Independent validation stages can run concurrently.
 * Document generation and the project build run after validation.
 */

const STAGES = [
  {
    id: "repository",
    label: "Repository configuration",
    type: "validation",
    optional: false,

    packageScripts: [
      "validate:repository",
    ],

    fallback: null,

    parallel: true,
  },

  {
    id: "json",
    label: "JSON and structured-data validation",
    type: "validation",
    optional: true,

    packageScripts: [
      "check:data",
    ],

    fallback: "scripts/validate-json.cjs",

    parallel: true,
  },

  {
    id: "html",
    label: "HTML validation",
    type: "validation",
    optional: true,

    packageScripts: [
      "check:html",
    ],

    fallback: "scripts/validate-html.mjs",

    parallel: true,
  },

  {
    id: "syntax",
    label: "JavaScript syntax validation",
    type: "validation",
    optional: true,

    packageScripts: [
      "check:syntax",
    ],

    fallback: null,

    parallel: true,
  },

  {
    id: "catalogue",
    label: "Document catalogue generation",
    type: "document",
    optional: true,

    packageScripts: [
      "build:documents",
    ],

    fallback: "scripts/build-document-catalogue.mjs",

    parallel: false,
  },

  {
    id: "project",
    label: "Project build",
    type: "build",
    optional: true,

    packageScripts: [
      "build",
    ],

    fallback: null,

    parallel: false,
  },
];

const VALID_STAGE_IDS = new Set(
  STAGES.map((stage) => stage.id),
);


// =============================================================================
// 03. EXECUTION STATE
// =============================================================================

const results = [];
const errors = [];
const warnings = [];

let packageJson = null;
let packageScripts = {};

let activeChildren = new Set();

let interrupted = false;


// =============================================================================
// 04. TERMINAL OUTPUT
// =============================================================================

const COLORS = {
  reset: "\x1b[0m",
  red: "\x1b[31m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  cyan: "\x1b[36m",
};

function log(message, color = "reset") {
  if (currentOptions?.json) {
    return;
  }

  const prefix = COLORS[color] || COLORS.reset;

  process.stdout.write(
    `${prefix}[MedOrbits Build] ${message}${COLORS.reset}\n`,
  );
}

function errorLog(message) {
  if (currentOptions?.json) {
    return;
  }

  process.stderr.write(
    `[MedOrbits Build] ERROR: ${message}\n`,
  );
}

function messageOf(error) {
  return error instanceof Error
    ? error.message
    : String(error);
}

function relative(file) {
  return (
    path.relative(ROOT_DIR, file)
      .split(path.sep)
      .join("/") || "."
  );
}

function isInside(parent, child) {
  const rel = path.relative(parent, child);

  return (
    rel === "" ||
    (
      rel !== ".." &&
      !rel.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(rel)
    )
  );
}

let currentOptions = null;


// =============================================================================
// 05. ERROR AND WARNING MANAGEMENT
// =============================================================================

function addError(stage, message) {
  errors.push({
    stage,
    message,
  });
}

function addWarning(stage, message) {
  warnings.push({
    stage,
    message,
  });
}

function addResult(result) {
  results.push({
    timestamp: new Date().toISOString(),
    ...result,
  });
}


// =============================================================================
// 06. ARGUMENT VALIDATION
// =============================================================================

function parsePositiveInteger(value, name, maximum) {
  if (!/^\d+$/.test(String(value))) {
    throw new Error(
      `${name} must be a positive integer.`,
    );
  }

  const number = Number(value);

  if (
    !Number.isSafeInteger(number) ||
    number < 1 ||
    number > maximum
  ) {
    throw new Error(
      `${name} must be between 1 and ${maximum}.`,
    );
  }

  return number;
}

function parseArguments(argv) {
  const options = {
    dryRun: false,
    json: false,
    strict: false,
    help: false,

    buildDir: DEFAULT_BUILD_DIR,

    jobs: DEFAULT_JOBS,

    skip: new Set(),
  };

  const seen = new Set();

  for (const arg of argv) {
    if (arg === "--dry-run") {
      options.dryRun = true;
      continue;
    }

    if (arg === "--json") {
      options.json = true;
      continue;
    }

    if (arg === "--strict") {
      options.strict = true;
      continue;
    }

    if (arg === "--help" || arg === "-h") {
      options.help = true;
      continue;
    }

    const match = arg.match(
      /^--(skip|out|output|jobs)=(.*)$/,
    );

    if (!match) {
      throw new Error(
        `Unknown argument: ${arg}`,
      );
    }

    const [, name, value] = match;

    if (seen.has(name)) {
      throw new Error(
        `Option --${name} was provided more than once.`,
      );
    }

    seen.add(name);

    if (!value.trim()) {
      throw new Error(
        `Option --${name} cannot be empty.`,
      );
    }

    if (name === "skip") {
      const values = value
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);

      for (const item of values) {
        if (!VALID_STAGE_IDS.has(item)) {
          throw new Error(
            `Unknown build stage in --skip: ${item}`,
          );
        }

        options.skip.add(item);
      }

      continue;
    }

    if (name === "jobs") {
      options.jobs = parsePositiveInteger(
        value,
        "Build jobs",
        MAX_JOBS,
      );

      continue;
    }

    options.buildDir = value.trim();
  }

  return options;
}


// =============================================================================
// 07. SAFE REPOSITORY PATH RESOLUTION
// =============================================================================

function resolveRepositoryPath(input, label) {
  if (
    typeof input !== "string" ||
    !input.trim() ||
    input.includes("\0")
  ) {
    throw new Error(
      `${label} must be a valid non-empty path.`,
    );
  }

  const resolved = path.resolve(
    ROOT_DIR,
    input,
  );

  if (
    !isInside(ROOT_DIR, resolved) ||
    resolved === ROOT_DIR
  ) {
    throw new Error(
      `${label} must remain inside the repository.`,
    );
  }

  return resolved;
}

function safeLstat(target) {
  try {
    return fs.lstatSync(target);
  } catch (error) {
    if (
      error.code === "ENOENT" ||
      error.code === "ENOTDIR"
    ) {
      return null;
    }

    throw error;
  }
}

function assertNoSymlinkPath(target) {
  if (!isInside(ROOT_DIR, target)) {
    throw new Error(
      "Path escapes the repository root.",
    );
  }

  const components = path
    .relative(ROOT_DIR, target)
    .split(path.sep)
    .filter(Boolean);

  let current = ROOT_DIR;

  for (const component of components) {
    current = path.join(
      current,
      component,
    );

    const stat = safeLstat(current);

    if (stat?.isSymbolicLink()) {
      throw new Error(
        `Symlinked path is not permitted: ${relative(current)}`,
      );
    }
  }
}

function validateBuildDirectory(buildDirectory) {
  assertNoSymlinkPath(buildDirectory);

  const stat = safeLstat(buildDirectory);

  if (!stat) {
    return;
  }

  if (stat.isSymbolicLink()) {
    throw new Error(
      "Build directory cannot be a symbolic link.",
    );
  }

  if (!stat.isDirectory()) {
    throw new Error(
      "Build output path exists but is not a directory.",
    );
  }
}


// =============================================================================
// 08. PACKAGE CONFIGURATION
// =============================================================================

function validateRepository() {
  if (!fs.existsSync(PACKAGE_FILE)) {
    addError(
      "repository",
      "package.json was not found.",
    );

    return null;
  }

  let parsed;

  try {
    const source = fs
      .readFileSync(PACKAGE_FILE, "utf8")
      .replace(/^\uFEFF/, "");

    parsed = JSON.parse(source);
  } catch (error) {
    addError(
      "repository",
      `Invalid package.json: ${messageOf(error)}`,
    );

    return null;
  }

  if (
    !parsed ||
    typeof parsed !== "object" ||
    Array.isArray(parsed)
  ) {
    addError(
      "repository",
      "package.json must contain a JSON object.",
    );

    return null;
  }

  if (
    parsed.scripts !== undefined &&
    (
      !parsed.scripts ||
      typeof parsed.scripts !== "object" ||
      Array.isArray(parsed.scripts)
    )
  ) {
    addError(
      "repository",
      'package.json "scripts" must be an object.',
    );

    return null;
  }

  if (
    parsed.engines?.node &&
    typeof parsed.engines.node !== "string"
  ) {
    addError(
      "repository",
      'package.json "engines.node" must be a string.',
    );

    return null;
  }

  packageJson = parsed;
  packageScripts = parsed.scripts || {};

  return parsed;
}


// =============================================================================
// 09. SCRIPT RESOLUTION
// =============================================================================

function resolveStageCommand(stage) {
  for (const scriptName of stage.packageScripts || []) {
    if (
      typeof packageScripts[scriptName] === "string" &&
      packageScripts[scriptName].trim()
    ) {
      return {
        command: process.platform === "win32"
          ? "npm.cmd"
          : "npm",

        args: [
          "run",
          scriptName,
        ],

        source: "package.json",
        scriptName,
      };
    }
  }

  if (stage.fallback) {
    const fallbackPath = path.resolve(
      ROOT_DIR,
      stage.fallback,
    );

    if (!isInside(ROOT_DIR, fallbackPath)) {
      throw new Error(
        `Fallback script escapes repository: ${stage.fallback}`,
      );
    }

    const stat = safeLstat(fallbackPath);

    if (!stat) {
      return null;
    }

    if (
      stat.isSymbolicLink() ||
      !stat.isFile()
    ) {
      throw new Error(
        `Fallback is not a regular file: ${stage.fallback}`,
      );
    }

    return {
      command: NODE_COMMAND,

      args: [
        fallbackPath,
      ],

      source: "direct-script",
      scriptName: stage.fallback,
    };
  }

  return null;
}


// =============================================================================
// 10. CHILD PROCESS EXECUTION
// =============================================================================

function terminateChild(child, signal) {
  if (
    !child ||
    child.exitCode !== null ||
    child.signalCode !== null
  ) {
    return;
  }

  try {
    child.kill(signal);
  } catch {
    // The child may already have exited.
  }
}

function runCommand(command, args, timeoutMs) {
  return new Promise((resolvePromise) => {
    const start = Date.now();

    let settled = false;
    let timedOut = false;

    let forceKillTimer;

    const child = spawn(command, args, {
      cwd: ROOT_DIR,

      env: process.env,

      shell: false,

      windowsHide: true,

      stdio: "inherit",
    });

    activeChildren.add(child);

    function finish(result) {
      if (settled) {
        return;
      }

      settled = true;

      clearTimeout(timeoutTimer);
      clearTimeout(forceKillTimer);

      activeChildren.delete(child);

      resolvePromise({
        ...result,

        durationMs: Date.now() - start,
      });
    }

    const timeoutTimer = setTimeout(() => {
      timedOut = true;

      terminateChild(
        child,
        "SIGTERM",
      );

      forceKillTimer = setTimeout(() => {
        terminateChild(
          child,
          "SIGKILL",
        );
      }, 5000);

      forceKillTimer.unref();
    }, timeoutMs);

    timeoutTimer.unref();

    child.once("error", (error) => {
      finish({
        ok: false,
        exitCode: null,

        error:
          `Unable to start ${command}: ${messageOf(error)}`,
      });
    });

    child.once("close", (code, signal) => {
      if (timedOut) {
        finish({
          ok: false,
          exitCode: code,
          signal,

          error:
            `Command timed out after ${timeoutMs} ms.`,
        });

        return;
      }

      finish({
        ok: code === 0,
        exitCode: code,
        signal,

        error: code === 0
          ? null
          : `Command failed with exit code ${code}.`,
      });
    });
  });
}


// =============================================================================
// 11. SINGLE STAGE EXECUTION
// =============================================================================

async function runStage(stage, timeoutMs, dryRun) {
  if (optionsSkip(stage.id)) {
    addResult({
      id: stage.id,
      label: stage.label,
      status: "skipped",
      reason: "disabled by --skip",
    });

    return {
      ok: true,
      skipped: true,
    };
  }

  let resolved;

  try {
    resolved = resolveStageCommand(stage);
  } catch (error) {
    addError(
      stage.id,
      messageOf(error),
    );

    addResult({
      id: stage.id,
      label: stage.label,
      status: "failed",
      error: messageOf(error),
    });

    return {
      ok: false,
    };
  }

  if (!resolved) {
    if (stage.optional) {
      const reason = "No configured command or fallback script found.";

      addWarning(
        stage.id,
        reason,
      );

      addResult({
        id: stage.id,
        label: stage.label,
        status: "skipped",
        reason,
      });

      return {
        ok: true,
        skipped: true,
      };
    }

    const reason = "Required build command is not configured.";

    addError(
      stage.id,
      reason,
    );

    addResult({
      id: stage.id,
      label: stage.label,
      status: "failed",
      error: reason,
    });

    return {
      ok: false,
    };
  }

  if (dryRun) {
    addResult({
      id: stage.id,
      label: stage.label,
      status: "dry-run",
      command: resolved.command,
      args: resolved.args,
      source: resolved.source,
    });

    return {
      ok: true,
    };
  }

  log(
    `Starting: ${stage.label}`,
    "cyan",
  );

  const result = await runCommand(
    resolved.command,
    resolved.args,
    timeoutMs,
  );

  addResult({
    id: stage.id,
    label: stage.label,
    status: result.ok ? "passed" : "failed",
    durationMs: result.durationMs,
    exitCode: result.exitCode,
    error: result.error,
    source: resolved.source,
  });

  if (!result.ok) {
    addError(
      stage.id,
      result.error || "Stage failed.",
    );

    errorLog(
      `${stage.label}: ${result.error}`,
    );
  } else {
    log(
      `Completed: ${stage.label} (${result.durationMs} ms)`,
      "green",
    );
  }

  return {
    ok: result.ok,
  };
}

function optionsSkip(stageId) {
  return currentOptions?.skip.has(stageId) || false;
}


// =============================================================================
// 12. PARALLEL STAGE EXECUTION
// =============================================================================

async function runParallelStages(stages, timeoutMs, dryRun, jobs) {
  const queue = [...stages];

  const workers = Array.from(
    {
      length: Math.min(jobs, queue.length),
    },
    async () => {
      while (queue.length > 0 && errors.length === 0) {
        const stage = queue.shift();

        if (!stage) {
          return;
        }

        await runStage(
          stage,
          timeoutMs,
          dryRun,
        );
      }
    },
  );

  await Promise.all(workers);
}


// =============================================================================
// 13. BUILD OUTPUT VALIDATION
// =============================================================================

function checkBuildOutput(buildDirectory) {
  const stat = safeLstat(buildDirectory);

  if (!stat) {
    addWarning(
      "output",
      `Build directory does not exist: ${relative(buildDirectory)}`,
    );

    return;
  }

  if (
    stat.isSymbolicLink() ||
    !stat.isDirectory()
  ) {
    addError(
      "output",
      "Build output must be a real directory.",
    );

    return;
  }

  let entries;

  try {
    entries = fs.readdirSync(buildDirectory);
  } catch (error) {
    addError(
      "output",
      `Cannot read build output: ${messageOf(error)}`,
    );

    return;
  }

  if (entries.length === 0) {
    addWarning(
      "output",
      "Build output directory is empty.",
    );

    return;
  }

  const indexFile = path.join(
    buildDirectory,
    "index.html",
  );

  if (!fs.existsSync(indexFile)) {
    addWarning(
      "output",
      "No index.html found at the build output root.",
    );

    return;
  }

  const indexStat = safeLstat(indexFile);

  if (
    !indexStat ||
    !indexStat.isFile() ||
    indexStat.isSymbolicLink()
  ) {
    addError(
      "output",
      "index.html must be a regular file.",
    );

    return;
  }

  log(
    `Verified build output: ${relative(buildDirectory)}`,
    "green",
  );
}


// =============================================================================
// 14. PIPELINE EXECUTION
// =============================================================================

async function executePipeline(options, timeoutMs, buildDirectory) {
  const validationStages = STAGES.filter(
    (stage) => stage.type === "validation",
  );

  const documentStages = STAGES.filter(
    (stage) => stage.type === "document",
  );

  const projectStages = STAGES.filter(
    (stage) => stage.type === "build",
  );

  // ---------------------------------------------------------------------------
  // Stage group A: independent validation
  // ---------------------------------------------------------------------------

  log(
    "Phase 1/4: Repository and source validation",
    "cyan",
  );

  const repositoryStage = validationStages.find(
    (stage) => stage.id === "repository",
  );

  if (repositoryStage && !options.skip.has("repository")) {
    await runStage(
      repositoryStage,
      timeoutMs,
      options.dryRun,
    );
  }

  if (errors.length > 0) {
    return;
  }

  const parallelValidationStages = validationStages.filter(
    (stage) =>
      stage.parallel &&
      stage.id !== "repository" &&
      !options.skip.has(stage.id),
  );

  log(
    `Running ${parallelValidationStages.length} independent validation stage(s) with ${options.jobs} worker(s).`,
    "blue",
  );

  await runParallelStages(
    parallelValidationStages,
    timeoutMs,
    options.dryRun,
    options.jobs,
  );

  if (errors.length > 0) {
    return;
  }

  // ---------------------------------------------------------------------------
  // Stage group B: document processing
  // ---------------------------------------------------------------------------

  log(
    "Phase 2/4: Document generation",
    "cyan",
  );

  for (const stage of documentStages) {
    if (options.skip.has(stage.id)) {
      await runStage(
        stage,
        timeoutMs,
        options.dryRun,
      );

      continue;
    }

    const result = await runStage(
      stage,
      timeoutMs,
      options.dryRun,
    );

    if (!result.ok) {
      return;
    }
  }

  // ---------------------------------------------------------------------------
  // Stage group C: project build
  // ---------------------------------------------------------------------------

  log(
    "Phase 3/4: Project build",
    "cyan",
  );

  for (const stage of projectStages) {
    if (options.skip.has(stage.id)) {
      await runStage(
        stage,
        timeoutMs,
        options.dryRun,
      );

      continue;
    }

    const result = await runStage(
      stage,
      timeoutMs,
      options.dryRun,
    );

    if (!result.ok) {
      return;
    }
  }

  // ---------------------------------------------------------------------------
  // Stage group D: output verification
  // ---------------------------------------------------------------------------

  log(
    "Phase 4/4: Build output verification",
    "cyan",
  );

  if (!options.dryRun && errors.length === 0) {
    checkBuildOutput(buildDirectory);
  }
}


// =============================================================================
// 15. REPORT GENERATION
// =============================================================================

function buildReport(options, buildDirectory) {
  const passed = results.filter(
    (item) => item.status === "passed",
  ).length;

  const skipped = results.filter(
    (item) => item.status === "skipped",
  ).length;

  const failed = results.filter(
    (item) => item.status === "failed",
  ).length;

  const strictFailure =
    options.strict && warnings.length > 0;

  return {
    application: "MedOrbits",

    tool: "Site Build Orchestrator",

    version: "2.0.0",

    generatedAt: new Date().toISOString(),

    ok:
      errors.length === 0 &&
      !strictFailure,

    dryRun: options.dryRun,

    strict: options.strict,

    interrupted,

    repository: relative(ROOT_DIR),

    buildDirectory: relative(buildDirectory),

    summary: {
      stages: results.length,
      passed,
      skipped,
      failed,
      errors: errors.length,
      warnings: warnings.length,
    },

    results,

    errors,

    warnings,
  };
}

function printReport(options, buildDirectory) {
  const report = buildReport(
    options,
    buildDirectory,
  );

  if (options.json) {
    process.stdout.write(
      `${JSON.stringify(report, null, 2)}\n`,
    );

    return;
  }

  log("----------------------------------------");

  log("BUILD SUMMARY", "cyan");

  log(`Stages:   ${report.summary.stages}`);
  log(`Passed:   ${report.summary.passed}`, "green");
  log(`Skipped:  ${report.summary.skipped}`, "yellow");
  log(`Failed:   ${report.summary.failed}`, "red");
  log(`Errors:   ${report.summary.errors}`, "red");
  log(`Warnings: ${report.summary.warnings}`, "yellow");

  for (const warning of warnings) {
    process.stderr.write(
      `WARNING [${warning.stage}]: ${warning.message}\n`,
    );
  }

  for (const error of errors) {
    process.stderr.write(
      `ERROR [${error.stage}]: ${error.message}\n`,
    );
  }

  if (report.ok) {
    log(
      options.dryRun
        ? "Dry run completed."
        : "Build pipeline completed.",
      "green",
    );
  } else {
    log(
      "Build pipeline failed.",
      "red",
    );
  }
}


// =============================================================================
// 16. HELP
// =============================================================================

function printHelp() {
  process.stdout.write(`
MEDORBITS SITE BUILD ORCHESTRATOR
Version 2.0.0

USAGE

  node scripts/build-site.mjs [options]

OPTIONS

  --dry-run
      Display the planned stages without executing commands.

  --json
      Output a machine-readable JSON report.

  --strict
      Treat warnings as build failures.

  --skip=STAGES
      Skip comma-separated build stages.

  --output=PATH
      Set the build output directory.

  --out=PATH
      Alias for --output.

  --jobs=N
      Set parallel validation workers (1-${MAX_JOBS}).

  --help, -h
      Display this help message.

AVAILABLE STAGES

  repository
      Validate package.json and repository configuration.

  json
      Validate JSON and structured data.

  html
      Validate HTML.

  syntax
      Run the project's JavaScript syntax validator.

  catalogue
      Build the document catalogue.

  project
      Run npm run build.

ENVIRONMENT

  SITE_BUILD_DIR
      Build output directory (default: dist).

  SITE_BUILD_TIMEOUT
      Per-command timeout in milliseconds.

  SITE_BUILD_JOBS
      Number of parallel validation workers.

EXAMPLES

  node scripts/build-site.mjs

  node scripts/build-site.mjs --dry-run

  node scripts/build-site.mjs --json

  node scripts/build-site.mjs --strict

  node scripts/build-site.mjs --jobs=4

  node scripts/build-site.mjs --skip=html,json

  node scripts/build-site.mjs --output=dist-public

SAFETY

  - Does not delete existing build output.
  - Does not execute commands through a shell.
  - Does not print environment variables.
  - Does not deploy or publish the website.
  - Does not overwrite original documents.

`);
}


// =============================================================================
// 17. PROCESS SIGNAL HANDLING
// =============================================================================

function handleSignal(signal) {
  if (interrupted) {
    return;
  }

  interrupted = true;

  errorLog(
    `Received ${signal}. Stopping active build processes.`,
  );

  for (const child of activeChildren) {
    terminateChild(
      child,
      "SIGTERM",
    );
  }
}

process.once("SIGINT", () => {
  handleSignal("SIGINT");
});

process.once("SIGTERM", () => {
  handleSignal("SIGTERM");
});


// =============================================================================
// 18. MAIN
// =============================================================================

async function main() {
  let options;

  try {
    options = parseArguments(
      process.argv.slice(2),
    );

    currentOptions = options;
  } catch (error) {
    errorLog(messageOf(error));

    process.exitCode = EXIT.INVALID_ARGUMENT;

    return;
  }

  if (options.help) {
    printHelp();
    return;
  }

  let timeoutMs;

  try {
    timeoutMs = parsePositiveInteger(
      process.env.SITE_BUILD_TIMEOUT ||
        DEFAULT_TIMEOUT_MS,

      "SITE_BUILD_TIMEOUT",

      MAX_TIMEOUT_MS,
    );

    if (timeoutMs < MIN_TIMEOUT_MS) {
      throw new Error(
        `SITE_BUILD_TIMEOUT must be at least ${MIN_TIMEOUT_MS}.`,
      );
    }
  } catch (error) {
    errorLog(messageOf(error));

    process.exitCode = EXIT.INVALID_ARGUMENT;

    return;
  }

  let buildDirectory;

  try {
    buildDirectory = resolveRepositoryPath(
      options.buildDir,
      "Build output directory",
    );

    validateBuildDirectory(buildDirectory);
  } catch (error) {
    errorLog(messageOf(error));

    process.exitCode = EXIT.INVALID_ARGUMENT;

    return;
  }

  validateRepository();

  if (errors.length > 0) {
    printReport(
      options,
      buildDirectory,
    );

    process.exitCode = EXIT.FAILURE;

    return;
  }

  if (!options.json) {
    log("MEDORBITS SITE BUILD", "cyan");

    log(`Version: ${"2.0.0"}`);

    log(`Repository: ${relative(ROOT_DIR)}`);

    log(`Output: ${relative(buildDirectory)}`);

    log(`Dry run: ${options.dryRun ? "yes" : "no"}`);

    log(`Strict mode: ${options.strict ? "yes" : "no"}`);

    log(`Parallel workers: ${options.jobs}`);
  }

  await executePipeline(
    options,
    timeoutMs,
    buildDirectory,
  );

  if (interrupted) {
    addError(
      "process",
      "Build interrupted by termination signal.",
    );
  }

  printReport(
    options,
    buildDirectory,
  );

  const strictFailure =
    options.strict && warnings.length > 0;

  process.exitCode =
    errors.length > 0 || strictFailure
      ? EXIT.FAILURE
      : EXIT.SUCCESS;
}


// =============================================================================
// 19. ENTRY POINT
// =============================================================================

main().catch((error) => {
  errorLog(
    messageOf(error),
  );

  process.exitCode = EXIT.FAILURE;
});


// =============================================================================
// END OF MEDORBITS SITE BUILD ORCHESTRATOR
// =============================================================================
