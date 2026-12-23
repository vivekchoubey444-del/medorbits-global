#!/usr/bin/env node

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * GitHub Actions Workflow Health Auditor
 * =============================================================================
 *
 * File:       .github/scripts/workflow-health.js
 * Version:    2.0.0
 * Policy:     MO-GITHUB-WORKFLOW-HEALTH-001
 * Runtime:    Node.js >= 22.19.0
 * Module:     ES Module
 * Dependency: yaml >= 2.0.0
 *
 * PURPOSE
 *   Static analysis and health auditing of GitHub Actions workflows.
 *
 * FEATURES
 *   - Discover workflow YAML files.
 *   - Parse YAML and reject duplicate mapping keys.
 *   - Validate workflow root structure and triggers.
 *   - Validate jobs, runners, steps and job dependencies.
 *   - Detect dependency cycles and unknown dependencies.
 *   - Validate action and reusable workflow references.
 *   - Detect mutable and unpinned action references.
 *   - Validate workflow and job permissions.
 *   - Review pull_request_target and workflow_run boundaries.
 *   - Inspect job and step timeouts.
 *   - Validate concurrency and matrix configuration.
 *   - Inspect potentially exposed credentials without reporting values.
 *   - Review shell execution patterns.
 *   - Optionally run actionlint.
 *   - Generate JSON audit reports.
 *   - Publish GitHub Actions annotations.
 *   - Enforce strict warning thresholds.
 *
 * SECURITY
 *   - Does not execute workflow commands.
 *   - Does not retrieve GitHub secrets.
 *   - Does not access the network.
 *   - Does not install dependencies.
 *   - Does not modify workflow files.
 *   - Does not update dependencies.
 *   - Does not publish or deploy anything.
 *   - Uses repository-boundary and symbolic-link checks.
 *   - Executes actionlint without a shell when explicitly requested.
 *
 * LIMITATIONS
 *   - Static analysis cannot prove workflow security.
 *   - Action SHA pinning does not establish publisher trust.
 *   - Expression validation is conservative.
 *   - actionlint is optional and must be installed separately.
 *   - Manual security review remains necessary.
 *
 * USAGE
 *   node .github/scripts/workflow-health.js
 *   node .github/scripts/workflow-health.js --verbose
 *   node .github/scripts/workflow-health.js --json
 *   node .github/scripts/workflow-health.js --strict
 *   node .github/scripts/workflow-health.js --actionlint
 *   node .github/scripts/workflow-health.js --path .github/workflows
 *   node .github/scripts/workflow-health.js --help
 *
 * EXIT CODES
 *   0   Passed.
 *   1   Validation errors or strict-mode warnings.
 *   2   Auditor execution/configuration failure.
 *   130 Interrupted.
 * =============================================================================
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import YAML from "yaml";

// =============================================================================
// CONFIGURATION
// =============================================================================

const SCRIPT_DIRECTORY = path.dirname(
  fileURLToPath(import.meta.url)
);

const ROOT_DIRECTORY = path.resolve(
  SCRIPT_DIRECTORY,
  "../.."
);

const DEFAULT_WORKFLOWS_DIRECTORY = path.join(
  ROOT_DIRECTORY,
  ".github",
  "workflows"
);

const DEFAULT_REPORT_DIRECTORY = path.join(
  ROOT_DIRECTORY,
  ".github",
  "reports",
  "workflow-health"
);

const DEFAULT_REPORT_FILE = path.join(
  DEFAULT_REPORT_DIRECTORY,
  "workflow-health-report.json"
);

const TOOL_NAME = "MedOrbits GitHub Actions Workflow Health Auditor";
const TOOL_VERSION = "2.0.0";
const POLICY_ID = "MO-GITHUB-WORKFLOW-HEALTH-001";

const EXIT = Object.freeze({
  PASSED: 0,
  FAILED: 1,
  EXECUTION_ERROR: 2,
  INTERRUPTED: 130,
});

const SEVERITY = Object.freeze({
  ERROR: "error",
  WARNING: "warning",
  NOTICE: "notice",
});

const VALID_EVENTS = new Set([
  "branch_protection_rule",
  "check_run",
  "check_suite",
  "create",
  "delete",
  "deployment",
  "deployment_status",
  "discussion",
  "discussion_comment",
  "fork",
  "gollum",
  "issue_comment",
  "issues",
  "label",
  "merge_group",
  "milestone",
  "page_build",
  "public",
  "pull_request",
  "pull_request_review",
  "pull_request_review_comment",
  "pull_request_target",
  "push",
  "registry_package",
  "release",
  "repository_dispatch",
  "schedule",
  "status",
  "watch",
  "workflow_call",
  "workflow_dispatch",
  "workflow_run",
]);

const VALID_PERMISSIONS = new Set([
  "actions",
  "attestations",
  "checks",
  "contents",
  "deployments",
  "discussions",
  "id-token",
  "issues",
  "packages",
  "pages",
  "pull-requests",
  "repository-projects",
  "security-events",
  "statuses",
]);

const VALID_PERMISSION_VALUES = new Set([
  "read",
  "write",
  "none",
]);

const DEFAULT_EXCLUDED_DIRECTORIES = new Set([
  ".git",
  "node_modules",
  ".venv",
  "venv",
  "__pycache__",
  ".cache",
  "dist",
  "build",
  "coverage",
]);

const MAX_WORKFLOW_BYTES = 5 * 1024 * 1024;
const MAX_REPORT_BYTES = 20 * 1024 * 1024;

const OPTIONS = {
  verbose: false,
  json: false,
  strict: false,
  actionlint: false,
  help: false,
  workflowDirectory: DEFAULT_WORKFLOWS_DIRECTORY,
  reportFile: DEFAULT_REPORT_FILE,
  noReport: false,
  force: false,
  excludedDirectories: new Set(DEFAULT_EXCLUDED_DIRECTORIES),
};

// =============================================================================
// RESULT MODEL
// =============================================================================

const RESULT = {
  tool: TOOL_NAME,
  version: TOOL_VERSION,
  policy: POLICY_ID,

  startedAt: new Date().toISOString(),
  finishedAt: null,

  repository: ".",
  workflowDirectory: null,

  status: "running",

  workflowsDiscovered: 0,
  workflowsParsed: 0,
  jobsDiscovered: 0,
  stepsDiscovered: 0,
  checksPerformed: 0,

  errors: [],
  warnings: [],
  notices: [],

  workflows: [],

  actionlint: {
    requested: false,
    available: false,
    executed: false,
    exitCode: null,
  },

  security: {
    networkAccess: false,
    workflowExecution: false,
    secretsRetrieved: false,
    workflowFilesModified: false,
  },
};

// =============================================================================
// OUTPUT
// =============================================================================

function print(message = "") {
  if (!OPTIONS.json) {
    console.log(message);
  }
}

function heading(title) {
  print("");
  print("=".repeat(72));
  print(` ${title}`);
  print("=".repeat(72));
}

function addIssue(severity, message, metadata = {}) {
  const issue = {
    severity,
    message,
    ...metadata,
  };

  if (severity === SEVERITY.ERROR) {
    RESULT.errors.push(issue);
  } else if (severity === SEVERITY.WARNING) {
    RESULT.warnings.push(issue);
  } else {
    RESULT.notices.push(issue);
  }

  if (!OPTIONS.verbose && severity === SEVERITY.NOTICE) {
    return;
  }

  const prefix = {
    error: "ERROR",
    warning: "WARN ",
    notice: "INFO ",
  }[severity];

  print(`  ${prefix} ${message}`);

  if (metadata.file) {
    print(`         File: ${metadata.file}`);
  }

  if (metadata.line) {
    print(`         Line: ${metadata.line}`);
  }

  if (metadata.job) {
    print(`         Job: ${metadata.job}`);
  }
}

function check(message, callback, metadata = {}) {
  RESULT.checksPerformed += 1;

  try {
    const passed = callback();

    if (passed === false) {
      addIssue(
        SEVERITY.ERROR,
        message,
        metadata
      );

      return false;
    }

    if (OPTIONS.verbose) {
      print(`  PASS  ${message}`);
    }

    return true;
  } catch (error) {
    addIssue(
      SEVERITY.ERROR,
      `${message}: ${error.message}`,
      metadata
    );

    return false;
  }
}

// =============================================================================
// GENERAL UTILITIES
// =============================================================================

function relative(filePath) {
  const result = path.relative(
    ROOT_DIRECTORY,
    filePath
  );

  if (
    result.startsWith("..") ||
    path.isAbsolute(result)
  ) {
    throw new Error(
      `Path escapes repository root: ${filePath}`
    );
  }

  return result
    .split(path.sep)
    .join("/");
}

function isObject(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
}

function hasOwn(object, property) {
  return Object.prototype.hasOwnProperty.call(
    object,
    property
  );
}

function isNonEmptyString(value) {
  return (
    typeof value === "string" &&
    value.trim().length > 0
  );
}

function isPositiveInteger(value) {
  return (
    Number.isInteger(value) &&
    value > 0
  );
}

function isExpression(value) {
  return (
    typeof value === "string" &&
    value.includes("${{")
  );
}

function isShaPinned(reference) {
  return /@[a-f0-9]{40}(?:#.*)?$/i.test(reference);
}

function sha256(content) {
  return crypto
    .createHash("sha256")
    .update(content)
    .digest("hex");
}

function getLineNumber(content, position) {
  return content
    .slice(0, position)
    .split("\n").length;
}

// =============================================================================
// PATH SECURITY
// =============================================================================

function assertInsideRepository(candidate) {
  const absolute = path.resolve(candidate);

  const relativePath = path.relative(
    ROOT_DIRECTORY,
    absolute
  );

  if (
    relativePath.startsWith("..") ||
    path.isAbsolute(relativePath)
  ) {
    throw new Error(
      `Path is outside the repository: ${candidate}`
    );
  }

  return absolute;
}

function rejectSymlinkComponents(candidate) {
  const absolute = assertInsideRepository(candidate);

  const relativePath = path.relative(
    ROOT_DIRECTORY,
    absolute
  );

  let current = ROOT_DIRECTORY;

  for (const component of relativePath.split(path.sep)) {
    if (!component) {
      continue;
    }

    current = path.join(current, component);

    let metadata;

    try {
      metadata = fs.lstatSync(current);
    } catch (error) {
      if (error.code === "ENOENT") {
        continue;
      }

      throw error;
    }

    if (metadata.isSymbolicLink()) {
      throw new Error(
        `Symbolic link is not permitted: ${relative(current)}`
      );
    }
  }

  return absolute;
}

function resolveRepositoryPath(
  value,
  {
    mustExist = false,
  } = {}
) {
  if (!isNonEmptyString(value)) {
    throw new Error("Path cannot be empty.");
  }

  const candidate = path.isAbsolute(value)
    ? path.resolve(value)
    : path.resolve(ROOT_DIRECTORY, value);

  rejectSymlinkComponents(candidate);

  if (mustExist && !fs.existsSync(candidate)) {
    throw new Error(
      `Path does not exist: ${relative(candidate)}`
    );
  }

  return candidate;
}

function safeRead(filePath) {
  const candidate = rejectSymlinkComponents(filePath);

  const metadata = fs.lstatSync(candidate);

  if (!metadata.isFile()) {
    throw new Error(
      "Workflow must be a regular non-symbolic-link file."
    );
  }

  if (metadata.size > MAX_WORKFLOW_BYTES) {
    throw new Error(
      `Workflow exceeds ${MAX_WORKFLOW_BYTES} bytes.`
    );
  }

  const content = fs.readFileSync(candidate);

  if (content.length > MAX_WORKFLOW_BYTES) {
    throw new Error(
      "Workflow exceeded the maximum size while being read."
    );
  }

  return content.toString("utf8");
}

// =============================================================================
// ARGUMENT PARSING
// =============================================================================

function parseArguments(argv) {
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];

    switch (argument) {
      case "--verbose":
        OPTIONS.verbose = true;
        break;

      case "--json":
        OPTIONS.json = true;
        break;

      case "--strict":
        OPTIONS.strict = true;
        break;

      case "--actionlint":
        OPTIONS.actionlint = true;
        break;

      case "--help":
      case "-h":
        OPTIONS.help = true;
        break;

      case "--no-report":
        OPTIONS.noReport = true;
        break;

      case "--force":
        OPTIONS.force = true;
        break;

      case "--path":
      case "--report":
      case "--exclude": {
        const value = argv[index + 1];

        if (!value || value.startsWith("--")) {
          throw new Error(
            `${argument} requires a value.`
          );
        }

        index += 1;

        if (argument === "--path") {
          OPTIONS.workflowDirectory = resolveRepositoryPath(
            value,
            { mustExist: true }
          );
        } else if (argument === "--report") {
          OPTIONS.reportFile = resolveRepositoryPath(value);
        } else {
          if (
            path.basename(value) !== value ||
            value === "." ||
            value === ".."
          ) {
            throw new Error(
              "--exclude accepts a directory name only."
            );
          }

          OPTIONS.excludedDirectories.add(value);
        }

        break;
      }

      default:
        throw new Error(
          `Unknown argument: ${argument}`
        );
    }
  }

  if (
    OPTIONS.noReport &&
    argv.includes("--report")
  ) {
    throw new Error(
      "--no-report cannot be combined with --report."
    );
  }

  if (
    OPTIONS.force &&
    OPTIONS.noReport
  ) {
    throw new Error(
      "--force cannot be combined with --no-report."
    );
  }
}

// =============================================================================
// GITHUB ACTIONS ANNOTATIONS
// =============================================================================

function escapeAnnotationMessage(value) {
  return String(value)
    .replaceAll("%", "%25")
    .replaceAll("\r", "%0D")
    .replaceAll("\n", "%0A");
}

function escapeAnnotationProperty(value) {
  return String(value)
    .replaceAll("%", "%25")
    .replaceAll("\r", "%0D")
    .replaceAll("\n", "%0A")
    .replaceAll(":", "%3A")
    .replaceAll(",", "%2C");
}

function githubAnnotation(issue) {
  if (process.env.GITHUB_ACTIONS !== "true") {
    return;
  }

  const properties = [];

  if (issue.file) {
    properties.push(
      `file=${escapeAnnotationProperty(issue.file)}`
    );
  }

  if (issue.line) {
    properties.push(
      `line=${Number(issue.line)}`
    );
  }

  if (issue.job) {
    properties.push(
      `title=${escapeAnnotationProperty(issue.job)}`
    );
  }

  const level = issue.severity;

  const metadata = properties.length
    ? ` ${properties.join(",")}`
    : "";

  console.log(
    `::${level}${metadata}::${escapeAnnotationMessage(issue.message)}`
  );
}

function emitAnnotations() {
  if (process.env.GITHUB_ACTIONS !== "true") {
    return;
  }

  for (const issue of [
    ...RESULT.errors,
    ...RESULT.warnings,
    ...RESULT.notices,
  ]) {
    githubAnnotation(issue);
  }
}

// =============================================================================
// WORKFLOW DISCOVERY
// =============================================================================

function walkDirectory(directory, files = []) {
  rejectSymlinkComponents(directory);

  const metadata = fs.lstatSync(directory);

  if (!metadata.isDirectory()) {
    throw new Error(
      `Expected directory: ${relative(directory)}`
    );
  }

  const entries = fs.readdirSync(
    directory,
    { withFileTypes: true }
  );

  for (const entry of entries) {
    const fullPath = path.join(
      directory,
      entry.name
    );

    if (entry.isSymbolicLink()) {
      addIssue(
        SEVERITY.WARNING,
        "Symbolic-link entry skipped during workflow discovery.",
        { file: relative(fullPath) }
      );

      continue;
    }

    if (entry.isDirectory()) {
      if (OPTIONS.excludedDirectories.has(entry.name)) {
        continue;
      }

      walkDirectory(
        fullPath,
        files
      );

      continue;
    }

    if (
      entry.isFile() &&
      /\.(?:yaml|yml)$/i.test(entry.name)
    ) {
      files.push(fullPath);
    }
  }

  return files;
}

function discoverWorkflows() {
  heading("WORKFLOW DISCOVERY");

  const directory = OPTIONS.workflowDirectory;

  if (!fs.existsSync(directory)) {
    throw new Error(
      `Workflow directory does not exist: ${relative(directory)}`
    );
  }

  const files = walkDirectory(directory).sort();

  RESULT.workflowDirectory = relative(directory);
  RESULT.workflowsDiscovered = files.length;

  print(`Repository: ${ROOT_DIRECTORY}`);
  print(`Workflow directory: ${relative(directory)}`);
  print(`Workflow files discovered: ${files.length}`);

  if (files.length === 0) {
    addIssue(
      SEVERITY.WARNING,
      "No workflow YAML files were discovered."
    );
  }

  return files;
}

// =============================================================================
// YAML PARSING
// =============================================================================

function parseWorkflow(filePath) {
  const file = relative(filePath);

  try {
    const content = safeRead(filePath);

    const document = YAML.parseDocument(
      content,
      {
        prettyErrors: true,
        uniqueKeys: true,
        strict: true,
        version: "1.2",
        merge: true,
      }
    );

    if (document.errors.length > 0) {
      for (const issue of document.errors) {
        addIssue(
          SEVERITY.ERROR,
          `YAML parsing failed: ${issue.message}`,
          {
            file,
            line: issue.linePos?.[0]?.line,
          }
        );
      }

      return null;
    }

    if (document.warnings.length > 0) {
      for (const issue of document.warnings) {
        addIssue(
          SEVERITY.WARNING,
          `YAML warning: ${issue.message}`,
          {
            file,
            line: issue.linePos?.[0]?.line,
          }
        );
      }
    }

    const workflow = document.toJS({
      mapAsMap: false,
    });

    if (!isObject(workflow)) {
      addIssue(
        SEVERITY.ERROR,
        "Workflow root must be a YAML mapping.",
        { file }
      );

      return null;
    }

    RESULT.workflowsParsed += 1;

    return {
      content,
      workflow,
      file,
      filePath,
    };

  } catch (error) {
    addIssue(
      SEVERITY.ERROR,
      `Unable to read or parse workflow: ${error.message}`,
      { file }
    );

    return null;
  }
}

// =============================================================================
// TRIGGER VALIDATION
// =============================================================================

function validateTriggers(workflow, file) {
  if (!hasOwn(workflow, "on")) {
    addIssue(
      SEVERITY.ERROR,
      "Workflow is missing its trigger declaration.",
      { file }
    );

    return;
  }

  const triggers = workflow.on;

  if (
    !isNonEmptyString(triggers) &&
    !Array.isArray(triggers) &&
    !isObject(triggers)
  ) {
    addIssue(
      SEVERITY.ERROR,
      "Workflow trigger must be a string, array or mapping.",
      { file }
    );

    return;
  }

  const events = typeof triggers === "string"
    ? [triggers]
    : Array.isArray(triggers)
      ? triggers
      : Object.keys(triggers);

  for (const event of events) {
    if (!isNonEmptyString(event)) {
      addIssue(
        SEVERITY.ERROR,
        "Workflow event names must be non-empty strings.",
        { file }
      );

      continue;
    }

    if (!VALID_EVENTS.has(event)) {
      addIssue(
        SEVERITY.WARNING,
        `Unrecognized workflow event: ${event}`,
        { file }
      );
    }
  }

  if (
    isObject(triggers) &&
    hasOwn(triggers, "pull_request_target")
  ) {
    addIssue(
      SEVERITY.WARNING,
      "pull_request_target requires careful review of fork-controlled input, checkout and token permissions.",
      { file }
    );
  }

  if (
    isObject(triggers) &&
    hasOwn(triggers, "workflow_run")
  ) {
    addIssue(
      SEVERITY.WARNING,
      "workflow_run requires review of artifact trust and privilege boundaries.",
      { file }
    );
  }
}

// =============================================================================
// PERMISSION VALIDATION
// =============================================================================

function validatePermissions(
  permissions,
  file,
  jobName = null
) {
  const metadata = {
    file,
    ...(jobName ? { job: jobName } : {}),
  };

  if (permissions === undefined) {
    return;
  }

  if (permissions === "read-all") {
    addIssue(
      SEVERITY.WARNING,
      "read-all grants broad read permissions.",
      metadata
    );

    return;
  }

  if (permissions === "write-all") {
    addIssue(
      SEVERITY.ERROR,
      "write-all grants excessive token permissions.",
      metadata
    );

    return;
  }

  if (!isObject(permissions)) {
    addIssue(
      SEVERITY.ERROR,
      "Permissions must be a mapping, read-all or write-all.",
      metadata
    );

    return;
  }

  for (const [permission, value] of Object.entries(permissions)) {
    if (!VALID_PERMISSIONS.has(permission)) {
      addIssue(
        SEVERITY.ERROR,
        `Unknown GitHub token permission: ${permission}`,
        metadata
      );

      continue;
    }

    if (!VALID_PERMISSION_VALUES.has(value)) {
      addIssue(
        SEVERITY.ERROR,
        `Invalid permission value for ${permission}: ${String(value)}`,
        metadata
      );

      continue;
    }

    if (value === "write") {
      addIssue(
        SEVERITY.WARNING,
        `Write permission enabled: ${permission}`,
        metadata
      );
    }
  }
}

// =============================================================================
// ACTION REFERENCE VALIDATION
// =============================================================================

function validateActionReference(
  reference,
  metadata
) {
  if (!isNonEmptyString(reference)) {
    addIssue(
      SEVERITY.ERROR,
      "Action reference must be a non-empty string.",
      metadata
    );

    return;
  }

  if (isExpression(reference)) {
    addIssue(
      SEVERITY.NOTICE,
      "Dynamic action reference cannot be fully validated statically.",
      metadata
    );

    return;
  }

  if (reference.startsWith("./")) {
    const target = path.resolve(
      ROOT_DIRECTORY,
      reference
    );

    try {
      rejectSymlinkComponents(target);
    } catch (error) {
      addIssue(
        SEVERITY.ERROR,
        `Unsafe local action reference: ${error.message}`,
        metadata
      );

      return;
    }

    if (!fs.existsSync(target)) {
      addIssue(
        SEVERITY.ERROR,
        `Referenced local action does not exist: ${reference}`,
        metadata
      );

      return;
    }

    const targetMetadata = fs.lstatSync(target);

    if (!targetMetadata.isDirectory()) {
      addIssue(
        SEVERITY.ERROR,
        `Local action reference must resolve to a directory: ${reference}`,
        metadata
      );

      return;
    }

    const metadataFiles = [
      "action.yml",
      "action.yaml",
    ];

    const found = metadataFiles.some(
      (filename) => {
        const candidate = path.join(
          target,
          filename
        );

        return (
          fs.existsSync(candidate) &&
          fs.lstatSync(candidate).isFile() &&
          !fs.lstatSync(candidate).isSymbolicLink()
        );
      }
    );

    if (!found) {
      addIssue(
        SEVERITY.WARNING,
        `Local action metadata was not found: ${reference}`,
        metadata
      );
    }

    return;
  }

  if (reference.startsWith("docker://")) {
    const image = reference.slice("docker://".length);

    if (!image) {
      addIssue(
        SEVERITY.ERROR,
        "Docker action image reference is empty.",
        metadata
      );

      return;
    }

    if (!/@sha256:[a-f0-9]{64}$/i.test(image)) {
      addIssue(
        SEVERITY.WARNING,
        "Docker action is not pinned to an immutable image digest.",
        metadata
      );
    }

    return;
  }

  const match = reference.match(
    /^([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)@(.+)$/
  );

  if (!match) {
    addIssue(
      SEVERITY.ERROR,
      `Invalid action reference: ${reference}`,
      metadata
    );

    return;
  }

  const version = match[2];

  if (!isShaPinned(reference)) {
    addIssue(
      SEVERITY.WARNING,
      `Action is not pinned to a full 40-character commit SHA: ${reference}`,
      metadata
    );
  }

  if (/^(main|master|latest|develop|dev)$/i.test(version)) {
    addIssue(
      SEVERITY.ERROR,
      `Action uses a mutable branch reference: ${reference}`,
      metadata
    );
  }
}

// =============================================================================
// REUSABLE WORKFLOW VALIDATION
// =============================================================================

function validateReusableWorkflow(
  reference,
  metadata,
  workflowFile
) {
  if (!isNonEmptyString(reference)) {
    addIssue(
      SEVERITY.ERROR,
      "Reusable workflow reference must be a non-empty string.",
      metadata
    );

    return;
  }

  if (isExpression(reference)) {
    addIssue(
      SEVERITY.NOTICE,
      "Dynamic reusable workflow reference cannot be fully resolved.",
      metadata
    );

    return;
  }

  if (reference.startsWith("./")) {
    const relativeReference = reference.slice(2);

    if (
      relativeReference.split(/[\\/]/).includes("..")
    ) {
      addIssue(
        SEVERITY.ERROR,
        "Local reusable workflow contains path traversal.",
        metadata
      );

      return;
    }

    if (!/^\.github\/workflows\/[^/]+\.(?:yml|yaml)$/i.test(
      relativeReference
    )) {
      addIssue(
        SEVERITY.ERROR,
        "Local reusable workflow must reference a workflow file under .github/workflows.",
        metadata
      );

      return;
    }

    const target = path.resolve(
      path.dirname(workflowFile),
      relativeReference
    );

    try {
      rejectSymlinkComponents(target);
    } catch (error) {
      addIssue(
        SEVERITY.ERROR,
        `Unsafe local reusable workflow: ${error.message}`,
        metadata
      );

      return;
    }

    if (!fs.existsSync(target)) {
      addIssue(
        SEVERITY.ERROR,
        `Local reusable workflow does not exist: ${reference}`,
        metadata
      );

      return;
    }

    if (!fs.lstatSync(target).isFile()) {
      addIssue(
        SEVERITY.ERROR,
        "Local reusable workflow target is not a regular file.",
        metadata
      );
    }

    return;
  }

  const match = reference.match(
    /^([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)\/\.github\/workflows\/([^@]+)@(.+)$/
  );

  if (!match) {
    addIssue(
      SEVERITY.ERROR,
      `Invalid external reusable workflow reference: ${reference}`,
      metadata
    );

    return;
  }

  const version = match[3];

  if (!isShaPinned(reference)) {
    addIssue(
      SEVERITY.WARNING,
      "External reusable workflow is not pinned to a full commit SHA.",
      metadata
    );
  }

  if (/^(main|master|latest|develop|dev)$/i.test(version)) {
    addIssue(
      SEVERITY.ERROR,
      "External reusable workflow uses a mutable branch reference.",
      metadata
    );
  }
}

// =============================================================================
// JOB DEPENDENCY VALIDATION
// =============================================================================

function validateJobDependencies(workflow, file) {
  const jobs = workflow.jobs;

  if (!isObject(jobs)) {
    return;
  }

  const jobNames = new Set(Object.keys(jobs));
  const graph = new Map();

  for (const [jobName, job] of Object.entries(jobs)) {
    const dependencies = [];

    if (isObject(job) && job.needs !== undefined) {
      if (typeof job.needs === "string") {
        dependencies.push(job.needs);
      } else if (Array.isArray(job.needs)) {
        dependencies.push(...job.needs);
      } else {
        addIssue(
          SEVERITY.ERROR,
          `Job "${jobName}" needs must be a string or array.`,
          { file, job: jobName }
        );
      }
    }

    graph.set(jobName, dependencies);

    for (const dependency of dependencies) {
      if (!isNonEmptyString(dependency)) {
        addIssue(
          SEVERITY.ERROR,
          `Job "${jobName}" contains an invalid dependency.`,
          { file, job: jobName }
        );

        continue;
      }

      if (dependency === jobName) {
        addIssue(
          SEVERITY.ERROR,
          `Job "${jobName}" depends on itself.`,
          { file, job: jobName }
        );

        continue;
      }

      if (!jobNames.has(dependency)) {
        addIssue(
          SEVERITY.ERROR,
          `Job "${jobName}" references unknown dependency "${dependency}".`,
          { file, job: jobName }
        );
      }
    }
  }

  const state = new Map();
  const reportedCycles = new Set();

  function visit(jobName, stack) {
    const currentState = state.get(jobName) ?? 0;

    if (currentState === 2) {
      return;
    }

    if (currentState === 1) {
      const start = stack.indexOf(jobName);
      const cycle = [
        ...stack.slice(start),
        jobName,
      ];

      const signature = cycle.join(" -> ");

      if (!reportedCycles.has(signature)) {
        reportedCycles.add(signature);

        addIssue(
          SEVERITY.ERROR,
          `Circular job dependency detected: ${signature}`,
          { file, job: jobName }
        );
      }

      return;
    }

    state.set(jobName, 1);

    for (const dependency of graph.get(jobName) ?? []) {
      if (jobNames.has(dependency)) {
        visit(
          dependency,
          [...stack, jobName]
        );
      }
    }

    state.set(jobName, 2);
  }

  for (const jobName of jobNames) {
    visit(jobName, []);
  }
}

// =============================================================================
// MATRIX VALIDATION
// =============================================================================

function validateMatrix(strategy, metadata) {
  if (strategy === undefined) {
    return;
  }

  if (!isObject(strategy)) {
    addIssue(
      SEVERITY.ERROR,
      "Job strategy must be a mapping.",
      metadata
    );

    return;
  }

  const matrix = strategy.matrix;

  if (matrix !== undefined) {
    if (!isObject(matrix)) {
      addIssue(
        SEVERITY.ERROR,
        "Matrix configuration must be a mapping.",
        metadata
      );

      return;
    }

    const dimensions = Object.keys(matrix).filter(
      (key) => !["include", "exclude"].includes(key)
    );

    if (dimensions.length === 0) {
      addIssue(
        SEVERITY.ERROR,
        "Matrix contains no matrix dimensions.",
        metadata
      );
    }

    for (const key of ["include", "exclude"]) {
      if (matrix[key] === undefined) {
        continue;
      }

      if (!Array.isArray(matrix[key])) {
        addIssue(
          SEVERITY.ERROR,
          `Matrix ${key} must be an array.`,
          metadata
        );

        continue;
      }

      for (const item of matrix[key]) {
        if (!isObject(item)) {
          addIssue(
            SEVERITY.ERROR,
            `Every matrix ${key} entry must be a mapping.`,
            metadata
          );
        }
      }
    }
  }

  if (
    strategy["max-parallel"] !== undefined &&
    !isPositiveInteger(strategy["max-parallel"])
  ) {
    addIssue(
      SEVERITY.ERROR,
      "strategy.max-parallel must be a positive integer.",
      metadata
    );
  }

  if (
    strategy["fail-fast"] !== undefined &&
    typeof strategy["fail-fast"] !== "boolean"
  ) {
    addIssue(
      SEVERITY.ERROR,
      "strategy.fail-fast must be a boolean.",
      metadata
    );
  }
}

// =============================================================================
// STEP VALIDATION
// =============================================================================

function validateStep(step, index, jobName, file, stepIds) {
  RESULT.stepsDiscovered += 1;

  const metadata = {
    file,
    job: jobName,
  };

  if (!isObject(step)) {
    addIssue(
      SEVERITY.ERROR,
      `Step ${index + 1} must be a mapping.`,
      metadata
    );

    return;
  }

  const hasUses = hasOwn(step, "uses");
  const hasRun = hasOwn(step, "run");

  check(
    `Step ${index + 1} defines exactly one of uses or run`,
    () => hasUses !== hasRun,
    metadata
  );

  if (hasUses) {
    validateActionReference(
      step.uses,
      metadata
    );
  }

  if (hasRun) {
    if (!isNonEmptyString(step.run)) {
      addIssue(
        SEVERITY.ERROR,
        `Step ${index + 1} has an empty or invalid run command.`,
        metadata
      );
    }

    if (
      hasOwn(step, "shell") &&
      !isNonEmptyString(step.shell)
    ) {
      addIssue(
        SEVERITY.ERROR,
        `Step ${index + 1} has an invalid shell declaration.`,
        metadata
      );
    }
  }

  if (step.id !== undefined) {
    if (
      !isNonEmptyString(step.id) ||
      !/^[A-Za-z_][A-Za-z0-9_-]*$/.test(step.id)
    ) {
      addIssue(
        SEVERITY.ERROR,
        `Step ${index + 1} has an invalid step ID.`,
        metadata
      );
    } else if (stepIds.has(step.id)) {
      addIssue(
        SEVERITY.ERROR,
        `Duplicate step ID: ${step.id}`,
        metadata
      );
    } else {
      stepIds.add(step.id);
    }
  }

  if (step["timeout-minutes"] !== undefined) {
    if (!isPositiveInteger(step["timeout-minutes"])) {
      addIssue(
        SEVERITY.ERROR,
        `Step ${index + 1} timeout-minutes must be a positive integer.`,
        metadata
      );
    }
  } else {
    addIssue(
      SEVERITY.WARNING,
      `Step ${index + 1} does not define timeout-minutes.`,
      metadata
    );
  }

  if (
    step["continue-on-error"] !== undefined &&
    typeof step["continue-on-error"] !== "boolean" &&
    !isExpression(step["continue-on-error"])
  ) {
    addIssue(
      SEVERITY.ERROR,
      `Step ${index + 1} has an invalid continue-on-error value.`,
      metadata
    );
  }

  if (
    step["if"] !== undefined &&
    typeof step["if"] !== "string"
  ) {
    addIssue(
      SEVERITY.WARNING,
      `Step ${index + 1} has a non-string if condition.`,
      metadata
    );
  }
}

// =============================================================================
// JOB VALIDATION
// =============================================================================

function validateJob(jobName, job, file, workflowFile) {
  RESULT.jobsDiscovered += 1;

  const metadata = {
    file,
    job: jobName,
  };

  if (!isObject(job)) {
    addIssue(
      SEVERITY.ERROR,
      "Job definition must be a mapping.",
      metadata
    );

    return;
  }

  const reusable = hasOwn(job, "uses");

  if (reusable) {
    validateReusableWorkflow(
      job.uses,
      metadata,
      workflowFile
    );

    if (hasOwn(job, "runs-on")) {
      addIssue(
        SEVERITY.ERROR,
        "Reusable workflow jobs cannot define runs-on.",
        metadata
      );
    }

    if (hasOwn(job, "steps")) {
      addIssue(
        SEVERITY.ERROR,
        "Reusable workflow jobs cannot define steps.",
        metadata
      );
    }

    if (hasOwn(job, "with") && !isObject(job.with)) {
      addIssue(
        SEVERITY.ERROR,
        "Reusable workflow with must be a mapping.",
        metadata
      );
    }
  } else {
    if (
      !isNonEmptyString(job["runs-on"]) &&
      !Array.isArray(job["runs-on"]) &&
      !isExpression(job["runs-on"])
    ) {
      addIssue(
        SEVERITY.ERROR,
        `Job "${jobName}" has no valid runs-on declaration.`,
        metadata
      );
    }

    if (!Array.isArray(job.steps)) {
      addIssue(
        SEVERITY.ERROR,
        `Job "${jobName}" must define a steps array.`,
        metadata
      );
    } else {
      const stepIds = new Set();

      for (const [index, step] of job.steps.entries()) {
        validateStep(
          step,
          index,
          jobName,
          file,
          stepIds
        );
      }
    }
  }

  if (job["timeout-minutes"] === undefined) {
    addIssue(
      SEVERITY.WARNING,
      `Job "${jobName}" has no timeout-minutes setting.`,
      metadata
    );
  } else if (!isPositiveInteger(job["timeout-minutes"])) {
    addIssue(
      SEVERITY.ERROR,
      `Job "${jobName}" timeout-minutes must be a positive integer.`,
      metadata
    );
  }

  if (hasOwn(job, "permissions")) {
    validatePermissions(
      job.permissions,
      file,
      jobName
    );
  }

  if (hasOwn(job, "strategy")) {
    validateMatrix(
      job.strategy,
      metadata
    );
  }

  if (
    job.environment !== undefined &&
    typeof job.environment !== "string" &&
    !isObject(job.environment)
  ) {
    addIssue(
      SEVERITY.ERROR,
      `Job "${jobName}" environment must be a string or mapping.`,
      metadata
    );
  }

  if (
    job["continue-on-error"] !== undefined &&
    typeof job["continue-on-error"] !== "boolean" &&
    !isExpression(job["continue-on-error"])
  ) {
    addIssue(
      SEVERITY.ERROR,
      `Job "${jobName}" has an invalid continue-on-error value.`,
      metadata
    );
  }

  if (
    job["if"] !== undefined &&
    typeof job["if"] !== "string"
  ) {
    addIssue(
      SEVERITY.WARNING,
      `Job "${jobName}" has a non-string if condition.`,
      metadata
    );
  }

  if (
    job.container !== undefined &&
    !isObject(job.container) &&
    !isNonEmptyString(job.container)
  ) {
    addIssue(
      SEVERITY.ERROR,
      `Job "${jobName}" has an invalid container declaration.`,
      metadata
    );
  }

  if (
    job.services !== undefined &&
    !isObject(job.services)
  ) {
    addIssue(
      SEVERITY.ERROR,
      `Job "${jobName}" services must be a mapping.`,
      metadata
    );
  }
}

// =============================================================================
// CONCURRENCY VALIDATION
// =============================================================================

function validateConcurrency(workflow, file) {
  if (workflow.concurrency === undefined) {
    addIssue(
      SEVERITY.NOTICE,
      "No workflow-level concurrency policy is configured.",
      { file }
    );

    return;
  }

  const concurrency = workflow.concurrency;

  if (typeof concurrency === "string") {
    if (!isNonEmptyString(concurrency)) {
      addIssue(
        SEVERITY.ERROR,
        "Concurrency group cannot be empty.",
        { file }
      );
    }

    return;
  }

  if (!isObject(concurrency)) {
    addIssue(
      SEVERITY.ERROR,
      "Concurrency must be a string or mapping.",
      { file }
    );

    return;
  }

  if (!isNonEmptyString(concurrency.group)) {
    addIssue(
      SEVERITY.ERROR,
      "Concurrency mapping requires a non-empty group.",
      { file }
    );
  }

  if (
    concurrency["cancel-in-progress"] !== undefined &&
    typeof concurrency["cancel-in-progress"] !== "boolean" &&
    !isExpression(concurrency["cancel-in-progress"])
  ) {
    addIssue(
      SEVERITY.ERROR,
      "cancel-in-progress must be a boolean or expression.",
      { file }
    );
  }
}

// =============================================================================
// WORKFLOW STRUCTURE VALIDATION
// =============================================================================

function validateWorkflowMetadata(data) {
  const { workflow, file } = data;

  heading(`WORKFLOW: ${file}`);

  check(
    "Workflow name is valid or omitted",
    () => (
      !hasOwn(workflow, "name") ||
      isNonEmptyString(workflow.name)
    ),
    { file }
  );

  validateTriggers(
    workflow,
    file
  );

  check(
    "Workflow contains a jobs mapping",
    () => isObject(workflow.jobs) &&
      Object.keys(workflow.jobs).length > 0,
    { file }
  );

  validatePermissions(
    workflow.permissions,
    file
  );

  validateConcurrency(
    workflow,
    file
  );

  if (workflow.env !== undefined && !isObject(workflow.env)) {
    addIssue(
      SEVERITY.ERROR,
      "Workflow env must be a mapping.",
      { file }
    );
  }

  if (
    workflow.defaults !== undefined &&
    !isObject(workflow.defaults)
  ) {
    addIssue(
      SEVERITY.ERROR,
      "Workflow defaults must be a mapping.",
      { file }
    );
  }

  if (
    workflow["run-name"] !== undefined &&
    typeof workflow["run-name"] !== "string"
  ) {
    addIssue(
      SEVERITY.ERROR,
      "Workflow run-name must be a string.",
      { file }
    );
  }
}

// =============================================================================
// SECRET AND SHELL SECURITY INSPECTION
// =============================================================================

function inspectWorkflowSecurity(data) {
  const { content, file, workflow } = data;

  heading(`SECURITY REVIEW: ${file}`);

  const patterns = [
    {
      pattern: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
      message: "Possible private key material found in workflow.",
    },
    {
      pattern: /\bgh[pousr]_[A-Za-z0-9_]{20,}\b/,
      message: "Possible GitHub token literal found in workflow.",
    },
    {
      pattern: /\bAKIA[0-9A-Z]{16}\b/,
      message: "Possible AWS access key literal found in workflow.",
    },
    {
      pattern: /\b(?:password|passwd|client_secret|api_key)\s*:\s*["'][^"'$]{8,}["']/i,
      message: "Possible hardcoded credential found in workflow.",
    },
  ];

  for (const item of patterns) {
    const match = item.pattern.exec(content);

    if (match) {
      addIssue(
        SEVERITY.ERROR,
        item.message,
        {
          file,
          line: getLineNumber(content, match.index),
        }
      );
    }
  }

  if (
    /persist-credentials:\s*true/.test(content)
  ) {
    addIssue(
      SEVERITY.NOTICE,
      "Checkout persists Git credentials. Disable where they are not needed.",
      { file }
    );
  }

  if (
    /pull_request_target/.test(content) &&
    /ref:\s*\$\{\{\s*github\.event\.pull_request\.head\./.test(content)
  ) {
    addIssue(
      SEVERITY.WARNING,
      "Potential pull-request head checkout under pull_request_target. Review untrusted-code execution.",
      { file }
    );
  }

  if (!isObject(workflow.jobs)) {
    return;
  }

  for (const [jobName, job] of Object.entries(workflow.jobs)) {
    if (!isObject(job)) {
      continue;
    }

    if (job["continue-on-error"] === true) {
      addIssue(
        SEVERITY.WARNING,
        `Job "${jobName}" ignores failures. Verify that this is intentional.`,
        { file, job: jobName }
      );
    }

    if (!Array.isArray(job.steps)) {
      continue;
    }

    for (const [index, step] of job.steps.entries()) {
      if (!isObject(step) || typeof step.run !== "string") {
        continue;
      }

      const metadata = {
        file,
        job: jobName,
      };

      if (
        /curl\b[^|\n]*\|\s*(?:sudo\s+)?(?:bash|sh)\b/i.test(step.run) ||
        /wget\b[^|\n]*\|\s*(?:sudo\s+)?(?:bash|sh)\b/i.test(step.run)
      ) {
        addIssue(
          SEVERITY.WARNING,
          `Step ${index + 1} pipes downloaded content directly into a shell.`,
          metadata
        );
      }

      if (
        /\$\{\{\s*github\.event\.(?:issue|comment|pull_request)\.(?:title|body)/i.test(step.run)
      ) {
        addIssue(
          SEVERITY.WARNING,
          `Step ${index + 1} interpolates potentially untrusted GitHub event content into a run command.`,
          metadata
        );
      }

      if (
        /\beval\s+/.test(step.run)
      ) {
        addIssue(
          SEVERITY.WARNING,
          `Step ${index + 1} uses shell eval. Review input handling.`,
          metadata
        );
      }
    }
  }
}

// =============================================================================
// OPTIONAL ACTIONLINT INTEGRATION
// =============================================================================

function runActionlint(files) {
  if (!OPTIONS.actionlint) {
    return;
  }

  heading("ACTIONLINT");

  RESULT.actionlint.requested = true;

  const version = spawnSync(
    "actionlint",
    ["-version"],
    {
      cwd: ROOT_DIRECTORY,
      encoding: "utf8",
      shell: false,
      timeout: 15000,
    }
  );

  if (version.error || version.status !== 0) {
    addIssue(
      SEVERITY.WARNING,
      "actionlint is unavailable. External workflow linting was skipped."
    );

    return;
  }

  RESULT.actionlint.available = true;

  const result = spawnSync(
    "actionlint",
    files.map(relative),
    {
      cwd: ROOT_DIRECTORY,
      encoding: "utf8",
      shell: false,
      timeout: 120000,
      maxBuffer: 10 * 1024 * 1024,
    }
  );

  RESULT.actionlint.executed = true;
  RESULT.actionlint.exitCode = result.status;

  if (result.stdout?.trim()) {
    print(result.stdout.trim());
  }

  if (result.stderr?.trim()) {
    print(result.stderr.trim());
  }

  if (result.error) {
    addIssue(
      SEVERITY.ERROR,
      `actionlint execution failed: ${result.error.message}`
    );

    return;
  }

  if (result.status !== 0) {
    addIssue(
      SEVERITY.ERROR,
      "actionlint reported workflow validation issues."
    );

    return;
  }

  if (result.signal) {
    addIssue(
      SEVERITY.ERROR,
      `actionlint was terminated by signal ${result.signal}.`
    );

    return;
  }

  print("  PASS  actionlint completed successfully.");
}

// =============================================================================
// WORKFLOW ANALYSIS
// =============================================================================

function analyzeWorkflow(filePath) {
  const parsed = parseWorkflow(filePath);

  if (!parsed) {
    return;
  }

  const {
    workflow,
    file,
    content,
  } = parsed;

  RESULT.workflows.push({
    file,
    name: workflow.name ?? path.basename(filePath),
    jobs: isObject(workflow.jobs)
      ? Object.keys(workflow.jobs).length
      : 0,
    sha256: sha256(content),
    sizeBytes: Buffer.byteLength(content),
    status: "analyzed",
  });

  validateWorkflowMetadata(parsed);

  if (isObject(workflow.jobs)) {
    for (const [jobName, job] of Object.entries(workflow.jobs)) {
      validateJob(
        jobName,
        job,
        file,
        filePath
      );
    }

    validateJobDependencies(
      workflow,
      file
    );
  }

  inspectWorkflowSecurity({
    content,
    workflow,
    file,
  });
}

// =============================================================================
// REPORT GENERATION
// =============================================================================

function buildReport() {
  RESULT.finishedAt = new Date().toISOString();

  const hasErrors = RESULT.errors.length > 0;
  const hasStrictWarnings = (
    OPTIONS.strict &&
    RESULT.warnings.length > 0
  );

  RESULT.status = (
    hasErrors ||
    hasStrictWarnings
  ) ? "failed" : "passed";

  RESULT.summary = {
    workflowsDiscovered: RESULT.workflowsDiscovered,
    workflowsParsed: RESULT.workflowsParsed,
    jobsDiscovered: RESULT.jobsDiscovered,
    stepsDiscovered: RESULT.stepsDiscovered,
    checksPerformed: RESULT.checksPerformed,
    errors: RESULT.errors.length,
    warnings: RESULT.warnings.length,
    notices: RESULT.notices.length,
  };

  RESULT.configuration = {
    strictMode: OPTIONS.strict,
    actionlintRequested: OPTIONS.actionlint,
    reportEnabled: !OPTIONS.noReport,
    excludedDirectories: [...OPTIONS.excludedDirectories].sort(),
  };

  return RESULT;
}

// =============================================================================
// SAFE REPORT WRITING
// =============================================================================

function writeReport(report) {
  if (OPTIONS.noReport) {
    return;
  }

  const destination = resolveRepositoryPath(
    OPTIONS.reportFile
  );

  const parent = path.dirname(destination);

  rejectSymlinkComponents(parent);

  fs.mkdirSync(parent, {
    recursive: true,
  });

  rejectSymlinkComponents(parent);

  if (fs.existsSync(destination)) {
    const metadata = fs.lstatSync(destination);

    if (!metadata.isFile() || metadata.isSymbolicLink()) {
      throw new Error(
        "Report destination must be a regular non-symbolic-link file."
      );
    }

    if (!OPTIONS.force) {
      throw new Error(
        `Report already exists: ${relative(destination)}. Use --force to replace it.`
      );
    }
  }

  const content = `${JSON.stringify(report, null, 2)}\n`;
  const buffer = Buffer.from(content, "utf8");

  if (buffer.length > MAX_REPORT_BYTES) {
    throw new Error(
      `Report exceeds maximum size of ${MAX_REPORT_BYTES} bytes.`
    );
  }

  const temporary = path.join(
    parent,
    `.${path.basename(destination)}.${process.pid}.tmp`
  );

  try {
    const descriptor = fs.openSync(
      temporary,
      "wx",
      0o600
    );

    try {
      fs.writeFileSync(
        descriptor,
        buffer
      );

      fs.fsyncSync(descriptor);
    } finally {
      fs.closeSync(descriptor);
    }

    rejectSymlinkComponents(destination);

    if (
      fs.existsSync(destination) &&
      !OPTIONS.force
    ) {
      throw new Error(
        "Report destination appeared during report generation."
      );
    }

    fs.renameSync(
      temporary,
      destination
    );

  } finally {
    if (fs.existsSync(temporary)) {
      fs.unlinkSync(temporary);
    }
  }

  print(
    `JSON report: ${relative(destination)}`
  );
}

// =============================================================================
// FINAL SUMMARY
// =============================================================================

function printSummary() {
  heading("WORKFLOW HEALTH SUMMARY");

  print(`Workflows discovered : ${RESULT.workflowsDiscovered}`);
  print(`Workflows parsed     : ${RESULT.workflowsParsed}`);
  print(`Jobs inspected       : ${RESULT.jobsDiscovered}`);
  print(`Steps inspected      : ${RESULT.stepsDiscovered}`);
  print(`Checks performed     : ${RESULT.checksPerformed}`);
  print(`Errors               : ${RESULT.errors.length}`);
  print(`Warnings             : ${RESULT.warnings.length}`);
  print(`Notices              : ${RESULT.notices.length}`);

  print("");

  print(
    `RESULT: ${RESULT.status.toUpperCase()}`
  );

  print(
    RESULT.status === "passed"
      ? "Workflow health audit completed."
      : "Review the reported issues before merging."
  );

  print("");
}

// =============================================================================
// HELP
// =============================================================================

function showHelp() {
  console.log(`
MedOrbits GitHub Actions Workflow Health Auditor

Usage:
  node .github/scripts/workflow-health.js [options]

Options:
  --verbose       Display successful checks and notices.
  --json          Suppress normal console output.
  --strict        Treat warnings as failures.
  --actionlint    Run actionlint if installed.
  --path PATH     Select a workflow directory.
  --report PATH   Select a JSON report destination.
  --exclude NAME  Exclude a directory name (repeatable).
  --no-report     Do not write a JSON report.
  --force         Replace an existing JSON report.
  --help          Display this help.

Examples:
  node .github/scripts/workflow-health.js
  node .github/scripts/workflow-health.js --verbose
  node .github/scripts/workflow-health.js --strict
  node .github/scripts/workflow-health.js --actionlint
  node .github/scripts/workflow-health.js --path .github/workflows
  node .github/scripts/workflow-health.js --json --force

Default report:
  .github/reports/workflow-health/workflow-health-report.json

Exit codes:
  0   Passed.
  1   Validation errors or strict-mode warnings.
  2   Auditor execution/configuration failure.
  130 Interrupted.
`);
}

// =============================================================================
// MAIN
// =============================================================================

function main() {
  parseArguments(process.argv.slice(2));

  if (OPTIONS.help) {
    showHelp();
    return EXIT.PASSED;
  }

  heading("MEDORBITS WORKFLOW HEALTH AUDITOR");

  print(`Node.js: ${process.version}`);
  print(`Repository: ${ROOT_DIRECTORY}`);
  print(`Strict mode: ${OPTIONS.strict ? "enabled" : "disabled"}`);

  const files = discoverWorkflows();

  for (const file of files) {
    analyzeWorkflow(file);
  }

  runActionlint(files);

  buildReport();

  emitAnnotations();

  writeReport(RESULT);

  printSummary();

  return RESULT.status === "passed"
    ? EXIT.PASSED
    : EXIT.FAILED;
}

// =============================================================================
// PROCESS ENTRY POINT
// =============================================================================

try {
  if (
    Number(process.versions.node.split(".")[0]) < 22 ||
    (
      Number(process.versions.node.split(".")[0]) === 22 &&
      Number(process.versions.node.split(".")[1]) < 19
    )
  ) {
    throw new Error(
      "Node.js >= 22.19.0 is required."
    );
  }

  process.exitCode = main();

} catch (error) {
  const interrupted = error?.name === "AbortError";

  console.error(
    interrupted
      ? "Workflow auditor interrupted."
      : "Workflow auditor execution failed."
  );

  console.error(
    error?.stack ?? error?.message ?? String(error)
  );

  process.exitCode = interrupted
    ? EXIT.INTERRUPTED
    : EXIT.EXECUTION_ERROR;
}
