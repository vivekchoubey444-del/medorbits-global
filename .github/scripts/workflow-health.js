#!/usr/bin/env node

/**
 * ============================================================
 * MedOrbits -- GitHub Actions Workflow Health Auditor
 * File: /.github/scripts/workflow-health.js
 * Version: 1.0.0
 * Runtime: Node.js >= 22.13.0
 * Module: ES Module
 * ============================================================
 *
 * PURPOSE
 *   Automated static analysis and health auditing of GitHub
 *   Actions workflows.
 *
 * FEATURES
 *   1. Discover all workflow YAML files.
 *   2. Parse and validate YAML syntax.
 *   3. Validate workflow structure.
 *   4. Inspect workflow triggers.
 *   5. Inspect job definitions and dependencies.
 *   6. Validate steps and action references.
 *   7. Check local actions and reusable workflows.
 *   8. Detect unsafe permission configurations.
 *   9. Detect missing timeouts and concurrency controls.
 *  10. Detect mutable third-party action references.
 *  11. Detect unsafe pull-request event patterns.
 *  12. Inspect shell execution settings.
 *  13. Detect potentially exposed secrets in workflow text.
 *  14. Optionally execute actionlint.
 *  15. Generate JSON reports.
 *  16. Publish GitHub Actions annotations.
 *  17. Return meaningful process exit codes.
 *
 * SAFETY
 *   - Does not execute workflow commands.
 *   - Does not install dependencies.
 *   - Does not access GitHub secrets.
 *   - Does not modify workflow files.
 *   - Does not publish or deploy anything.
 *
 * USAGE
 *   node .github/scripts/workflow-health.js
 *   node .github/scripts/workflow-health.js --verbose
 *   node .github/scripts/workflow-health.js --json
 *   node .github/scripts/workflow-health.js --strict
 *   node .github/scripts/workflow-health.js --actionlint
 *   node .github/scripts/workflow-health.js --help
 *
 * EXIT CODES
 *   0 = Passed
 *   1 = Validation errors or strict-mode warnings
 *   2 = Auditor execution/configuration failure
 *
 * ============================================================
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import YAML from "yaml";

// ------------------------------------------------------------
// Configuration
// ------------------------------------------------------------

const SCRIPT_DIRECTORY = path.dirname(fileURLToPath(import.meta.url));

const ROOT_DIRECTORY = path.resolve(
  SCRIPT_DIRECTORY,
  "../.."
);

const WORKFLOWS_DIRECTORY = path.join(
  ROOT_DIRECTORY,
  ".github",
  "workflows"
);

const REPORT_DIRECTORY = path.join(
  ROOT_DIRECTORY,
  "reports",
  "workflow-health"
);

const REPORT_FILE = path.join(
  REPORT_DIRECTORY,
  "workflow-health-report.json"
);

const OPTIONS = {
  verbose: process.argv.includes("--verbose"),
  json: process.argv.includes("--json"),
  strict: process.argv.includes("--strict"),
  actionlint: process.argv.includes("--actionlint"),
  help: process.argv.includes("--help"),
};

const SEVERITY = {
  ERROR: "error",
  WARNING: "warning",
  NOTICE: "notice",
};

const RESULT = {
  startedAt: new Date().toISOString(),
  finishedAt: null,
  repository: ROOT_DIRECTORY,
  workflowDirectory: WORKFLOWS_DIRECTORY,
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
    requested: OPTIONS.actionlint,
    available: false,
    executed: false,
    exitCode: null,
  },
};

// ------------------------------------------------------------
// Output helpers
// ------------------------------------------------------------

function print(message = "") {
  if (!OPTIONS.json) {
    console.log(message);
  }
}

function heading(title) {
  print("");
  print("============================================================");
  print(` ${title}`);
  print("============================================================");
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
      addIssue(SEVERITY.ERROR, message, metadata);
      return false;
    }

    if (OPTIONS.verbose) {
      print(`  PASS  ${message}`);
    }

    return true;
  } catch (exception) {
    addIssue(
      SEVERITY.ERROR,
      `${message}: ${exception.message}`,
      metadata
    );

    return false;
  }
}

// ------------------------------------------------------------
// General helpers
// ------------------------------------------------------------

function relative(filePath) {
  return path.relative(ROOT_DIRECTORY, filePath)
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

function walkDirectory(directory) {
  if (!fs.existsSync(directory)) {
    return [];
  }

  const files = [];

  for (const entry of fs.readdirSync(directory, {
    withFileTypes: true,
  })) {
    const fullPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      files.push(...walkDirectory(fullPath));
    } else if (
      entry.isFile() &&
      /\.(yaml|yml)$/i.test(entry.name)
    ) {
      files.push(fullPath);
    }
  }

  return files.sort();
}

function safeRead(filePath) {
  return fs.readFileSync(filePath, "utf8");
}

function isExpression(value) {
  return (
    typeof value === "string" &&
    value.includes("${{")
  );
}

function isShaPinned(reference) {
  const match = reference.match(/@([a-f0-9]{40})(?:#.*)?$/i);
  return Boolean(match);
}

// ------------------------------------------------------------
// GitHub Actions annotations
// ------------------------------------------------------------

function githubAnnotation(issue) {
  if (!process.env.GITHUB_ACTIONS) {
    return;
  }

  const level = issue.severity === SEVERITY.ERROR
    ? "error"
    : issue.severity === SEVERITY.WARNING
      ? "warning"
      : "notice";

  const properties = [];

  if (issue.file) {
    properties.push(`file=${issue.file}`);
  }

  if (issue.line) {
    properties.push(`line=${issue.line}`);
  }

  const escaped = issue.message
    .replaceAll("%", "%25")
    .replaceAll("\r", "%0D")
    .replaceAll("\n", "%0A")
    .replaceAll(":", "%3A")
    .replaceAll(",", "%2C");

  const metadata = properties.length
    ? ` ${properties.join(",")}`
    : "";

  console.log(
    `::${level}${metadata}::${escaped}`
  );
}

function emitAnnotations() {
  if (!process.env.GITHUB_ACTIONS) {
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

// ------------------------------------------------------------
// Workflow discovery
// ------------------------------------------------------------

function discoverWorkflows() {
  heading("WORKFLOW DISCOVERY");

  if (!fs.existsSync(WORKFLOWS_DIRECTORY)) {
    addIssue(
      SEVERITY.ERROR,
      ".github/workflows directory does not exist."
    );

    return [];
  }

  const files = walkDirectory(WORKFLOWS_DIRECTORY);

  RESULT.workflowsDiscovered = files.length;

  print(`Repository: ${ROOT_DIRECTORY}`);
  print(`Workflow directory: ${relative(WORKFLOWS_DIRECTORY)}`);
  print(`Workflow files discovered: ${files.length}`);

  if (files.length === 0) {
    addIssue(
      SEVERITY.WARNING,
      "No workflow YAML files were discovered."
    );
  }

  return files;
}

// ------------------------------------------------------------
// YAML parsing
// ------------------------------------------------------------

function parseWorkflow(filePath) {
  const file = relative(filePath);

  try {
    const content = safeRead(filePath);

    const document = YAML.parseDocument(content, {
      prettyErrors: true,
      uniqueKeys: true,
      strict: true,
    });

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

    const workflow = document.toJS();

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
    };
  } catch (exception) {
    addIssue(
      SEVERITY.ERROR,
      `Unable to read workflow: ${exception.message}`,
      { file }
    );

    return null;
  }
}

// ------------------------------------------------------------
// Workflow metadata validation
// ------------------------------------------------------------

function validateWorkflowMetadata(data) {
  const { workflow, file } = data;

  heading(`WORKFLOW: ${file}`);

  const nameValid = (
    !hasOwn(workflow, "name") ||
    isNonEmptyString(workflow.name)
  );

  check(
    "Workflow name is valid or omitted",
    () => nameValid,
    { file }
  );

  check(
    "Workflow trigger declaration exists",
    () => hasOwn(workflow, "on"),
    { file }
  );

  if (hasOwn(workflow, "on")) {
    const triggers = workflow.on;

    const validTrigger = (
      isNonEmptyString(triggers) ||
      Array.isArray(triggers) ||
      isObject(triggers)
    );

    check(
      "Workflow trigger has a supported structure",
      () => validTrigger,
      { file }
    );

    if (isObject(triggers)) {
      if (hasOwn(triggers, "pull_request_target")) {
        addIssue(
          SEVERITY.WARNING,
          "pull_request_target requires careful review of untrusted code and write permissions.",
          { file }
        );
      }

      if (hasOwn(triggers, "workflow_dispatch")) {
        print("  INFO  Manual workflow dispatch is enabled.");
      }
    }
  }

  check(
    "Workflow contains a jobs mapping",
    () => isObject(workflow.jobs),
    { file }
  );

  if (
    hasOwn(workflow, "permissions") &&
    !isObject(workflow.permissions) &&
    workflow.permissions !== "read-all" &&
    workflow.permissions !== "write-all"
  ) {
    addIssue(
      SEVERITY.ERROR,
      "Workflow permissions must be a mapping or a supported permission shorthand.",
      { file }
    );
  }

  if (workflow.permissions === "write-all") {
    addIssue(
      SEVERITY.WARNING,
      "Workflow grants write-all permissions. Consider least-privilege permissions.",
      { file }
    );
  }

  if (!hasOwn(workflow, "permissions")) {
    addIssue(
      SEVERITY.WARNING,
      "Workflow does not declare explicit permissions. Review repository defaults.",
      { file }
    );
  }

  if (!hasOwn(workflow, "concurrency")) {
    addIssue(
      SEVERITY.NOTICE,
      "No workflow-level concurrency policy is configured.",
      { file }
    );
  }
}

// ------------------------------------------------------------
// Job validation
// ------------------------------------------------------------

function validateJob(jobName, job, file) {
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

  check(
    `Job "${jobName}" has a valid definition`,
    () => isObject(job),
    metadata
  );

  if (hasOwn(job, "needs")) {
    const needsValid = (
      isNonEmptyString(job.needs) ||
      (
        Array.isArray(job.needs) &&
        job.needs.every(isNonEmptyString)
      )
    );

    check(
      `Job "${jobName}" dependency declaration is valid`,
      () => needsValid,
      metadata
    );
  }

  if (hasOwn(job, "timeout-minutes")) {
    check(
      `Job "${jobName}" timeout is positive`,
      () => (
        Number.isInteger(job["timeout-minutes"]) &&
        job["timeout-minutes"] > 0
      ),
      metadata
    );
  } else {
    addIssue(
      SEVERITY.WARNING,
      `Job "${jobName}" has no timeout-minutes setting.`,
      metadata
    );
  }

  if (job["runs-on"] && !isNonEmptyString(job["runs-on"]) &&
      !Array.isArray(job["runs-on"]) &&
      !isObject(job["runs-on"])) {
    addIssue(
      SEVERITY.ERROR,
      `Job "${jobName}" has an invalid runs-on declaration.`,
      metadata
    );
  }

  if (job.permissions === "write-all") {
    addIssue(
      SEVERITY.WARNING,
      `Job "${jobName}" grants write-all permissions.`,
      metadata
    );
  }

  if (
    hasOwn(job, "permissions") &&
    !isObject(job.permissions) &&
    job.permissions !== "read-all" &&
    job.permissions !== "write-all"
  ) {
    addIssue(
      SEVERITY.ERROR,
      `Job "${jobName}" has invalid permissions.`,
      metadata
    );
  }

  if (job.container && !isObject(job.container) &&
      !isNonEmptyString(job.container)) {
    addIssue(
      SEVERITY.ERROR,
      `Job "${jobName}" has an invalid container definition.`,
      metadata
    );
  }

  if (job.services && !isObject(job.services)) {
    addIssue(
      SEVERITY.ERROR,
      `Job "${jobName}" services must be a mapping.`,
      metadata
    );
  }

  if (job.strategy && !isObject(job.strategy)) {
    addIssue(
      SEVERITY.ERROR,
      `Job "${jobName}" strategy must be a mapping.`,
      metadata
    );
  }

  if (job.steps !== undefined) {
    if (!Array.isArray(job.steps)) {
      addIssue(
        SEVERITY.ERROR,
        `Job "${jobName}" steps must be an array.`,
        metadata
      );
    } else {
      for (let index = 0; index < job.steps.length; index += 1) {
        validateStep(
          job.steps[index],
          index,
          jobName,
          file
        );
      }
    }
  }

  if (job.uses) {
    validateReusableWorkflow(job.uses, metadata);
  } else if (!Array.isArray(job.steps)) {
    addIssue(
      SEVERITY.ERROR,
      `Job "${jobName}" must define steps or use a reusable workflow.`,
      metadata
    );
  }

  if (job.if && typeof job.if !== "string") {
    addIssue(
      SEVERITY.WARNING,
      `Job "${jobName}" has a non-string if condition.`,
      metadata
    );
  }
}

// ------------------------------------------------------------
// Step validation
// ------------------------------------------------------------

function validateStep(step, index, jobName, file) {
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

  const hasUses = isNonEmptyString(step.uses);
  const hasRun = isNonEmptyString(step.run);

  check(
    `Step ${index + 1} has a valid uses or run declaration`,
    () => hasUses !== hasRun,
    metadata
  );

  if (hasUses) {
    validateActionReference(step.uses, metadata);
  }

  if (hasRun) {
    if (hasOwn(step, "shell") && !isNonEmptyString(step.shell)) {
      addIssue(
        SEVERITY.ERROR,
        `Step ${index + 1} has an invalid shell declaration.`,
        metadata
      );
    }

    if (
      typeof step.run !== "string" ||
      step.run.trim().length === 0
    ) {
      addIssue(
        SEVERITY.ERROR,
        `Step ${index + 1} has an empty run command.`,
        metadata
      );
    }
  }

  if (
    hasOwn(step, "continue-on-error") &&
    typeof step["continue-on-error"] !== "boolean" &&
    !isExpression(step["continue-on-error"])
  ) {
    addIssue(
      SEVERITY.WARNING,
      `Step ${index + 1} has an unusual continue-on-error value.`,
      metadata
    );
  }

  if (step.timeout-minutes !== undefined) {
    check(
      `Step ${index + 1} timeout is positive`,
      () => (
        Number.isInteger(step.timeout-minutes) &&
        step.timeout-minutes > 0
      ),
      metadata
    );
  }

  if (step.id && !/^[A-Za-z_][A-Za-z0-9_-]*$/.test(step.id)) {
    addIssue(
      SEVERITY.WARNING,
      `Step ${index + 1} has an unusual step id.`,
      metadata
    );
  }
}

// ------------------------------------------------------------
// Action reference validation
// ------------------------------------------------------------

function validateActionReference(reference, metadata) {
  if (isExpression(reference)) {
    addIssue(
      SEVERITY.NOTICE,
      "Dynamic action reference detected; static validation is limited.",
      metadata
    );

    return;
  }

  if (reference.startsWith("./")) {
    const localPath = path.resolve(
      ROOT_DIRECTORY,
      reference
    );

    const relativePath = path.relative(
      ROOT_DIRECTORY,
      localPath
    );

    if (
      relativePath.startsWith("..") ||
      path.isAbsolute(relativePath)
    ) {
      addIssue(
        SEVERITY.ERROR,
        `Local action reference escapes the repository: ${reference}`,
        metadata
      );

      return;
    }

    if (!fs.existsSync(localPath)) {
      addIssue(
        SEVERITY.ERROR,
        `Referenced local action does not exist: ${reference}`,
        metadata
      );

      return;
    }

    const actionMetadataFiles = [
      "action.yml",
      "action.yaml",
    ];

    const validAction = actionMetadataFiles.some(
      (filename) => fs.existsSync(
        path.join(localPath, filename)
      )
    );

    if (!validAction) {
      addIssue(
        SEVERITY.WARNING,
        `Local action has no action.yml or action.yaml: ${reference}`,
        metadata
      );
    }

    return;
  }

  if (reference.startsWith("docker://")) {
    addIssue(
      SEVERITY.NOTICE,
      "Docker-based action detected. Review image provenance and pinning.",
      metadata
    );

    return;
  }

  const match = reference.match(
    /^([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)\/(.+)@(.+)$/
  );

  if (!match) {
    addIssue(
      SEVERITY.ERROR,
      `Invalid action reference: ${reference}`,
      metadata
    );

    return;
  }

  const version = match[3];

  if (!isShaPinned(reference)) {
    addIssue(
      SEVERITY.WARNING,
      `Action is not pinned to a full commit SHA: ${reference}`,
      metadata
    );
  }

  if (/^(main|master|latest)$/i.test(version)) {
    addIssue(
      SEVERITY.WARNING,
      `Action uses a moving branch or tag: ${reference}`,
      metadata
    );
  }
}

// ------------------------------------------------------------
// Reusable workflow validation
// ------------------------------------------------------------

function validateReusableWorkflow(reference, metadata) {
  if (isExpression(reference)) {
    addIssue(
      SEVERITY.NOTICE,
      "Dynamic reusable workflow reference cannot be statically resolved.",
      metadata
    );

    return;
  }

  if (reference.startsWith("./")) {
    const workflowPath = path.resolve(
      ROOT_DIRECTORY,
      reference
    );

    const relativePath = path.relative(
      ROOT_DIRECTORY,
      workflowPath
    );

    if (
      relativePath.startsWith("..") ||
      path.isAbsolute(relativePath)
    ) {
      addIssue(
        SEVERITY.ERROR,
        `Reusable workflow reference escapes the repository: ${reference}`,
        metadata
      );

      return;
    }

    if (!fs.existsSync(workflowPath)) {
      addIssue(
        SEVERITY.ERROR,
        `Reusable workflow does not exist: ${reference}`,
        metadata
      );

      return;
    }

    return;
  }

  const validExternalReference =
    /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/\.github\/workflows\/[^@]+@.+$/;

  if (!validExternalReference.test(reference)) {
    addIssue(
      SEVERITY.ERROR,
      `Invalid reusable workflow reference: ${reference}`,
      metadata
    );

    return;
  }

  if (!isShaPinned(reference)) {
    addIssue(
      SEVERITY.WARNING,
      `External reusable workflow is not SHA-pinned: ${reference}`,
      metadata
    );
  }
}

// ------------------------------------------------------------
// Dependency graph validation
// ------------------------------------------------------------

function validateJobDependencies(workflow, file) {
  const jobs = workflow.jobs;

  if (!isObject(jobs)) {
    return;
  }

  const names = new Set(Object.keys(jobs));

  for (const [jobName, job] of Object.entries(jobs)) {
    if (!isObject(job) || job.needs === undefined) {
      continue;
    }

    const dependencies = Array.isArray(job.needs)
      ? job.needs
      : [job.needs];

    for (const dependency of dependencies) {
      if (
        typeof dependency === "string" &&
        !isExpression(dependency) &&
        !names.has(dependency)
      ) {
        addIssue(
          SEVERITY.ERROR,
          `Job "${jobName}" references unknown dependency "${dependency}".`,
          { file, job: jobName }
        );
      }

      if (dependency === jobName) {
        addIssue(
          SEVERITY.ERROR,
          `Job "${jobName}" depends on itself.`,
          { file, job: jobName }
        );
      }
    }
  }

  const visiting = new Set();
  const visited = new Set();

  function visit(name) {
    if (visiting.has(name)) {
      return true;
    }

    if (visited.has(name)) {
      return false;
    }

    visiting.add(name);

    const job = jobs[name];

    const dependencies = isObject(job)
      ? Array.isArray(job.needs)
        ? job.needs
        : job.needs
          ? [job.needs]
          : []
      : [];

    for (const dependency of dependencies) {
      if (
        typeof dependency === "string" &&
        names.has(dependency) &&
        visit(dependency)
      ) {
        return true;
      }
    }

    visiting.delete(name);
    visited.add(name);

    return false;
  }

  for (const name of names) {
    if (visit(name)) {
      addIssue(
        SEVERITY.ERROR,
        `Circular job dependency detected near "${name}".`,
        { file, job: name }
      );

      break;
    }
  }
}

// ------------------------------------------------------------
// Static security inspection
// ------------------------------------------------------------

function inspectWorkflowSecurity(data) {
  const { content, file, workflow } = data;

  heading(`SECURITY REVIEW: ${file}`);

  const suspiciousPatterns = [
    {
      pattern: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
      message: "Possible private key material found in workflow."
    },
    {
      pattern: /\bgh[pousr]_[A-Za-z0-9_]{20,}\b/,
      message: "Possible GitHub token literal found in workflow."
    },
    {
      pattern: /\bAKIA[0-9A-Z]{16}\b/,
      message: "Possible AWS access key literal found in workflow."
    },
    {
      pattern: /\b(password|passwd|client_secret)\s*:\s*["'][^"'$]{8,}["']/i,
      message: "Possible hardcoded credential found in workflow."
    },
  ];

  for (const item of suspiciousPatterns) {
    if (item.pattern.test(content)) {
      addIssue(
        SEVERITY.ERROR,
        item.message,
        { file }
      );
    }
  }

  if (
    content.includes("pull_request_target") &&
    /actions\/checkout@[^ \n]+/.test(content) &&
    /ref:\s*\$\{\{\s*github\.event\.pull_request\.head\./.test(content)
  ) {
    addIssue(
      SEVERITY.WARNING,
      "Potential untrusted pull-request checkout under pull_request_target. Review before execution.",
      { file }
    );
  }

  if (/persist-credentials:\s*true/.test(content)) {
    addIssue(
      SEVERITY.NOTICE,
      "Checkout persists Git credentials. Disable where they are not needed.",
      { file }
    );
  }

  if (/permissions:\s*write-all/.test(content)) {
    addIssue(
      SEVERITY.WARNING,
      "Broad write-all permissions detected in workflow text.",
      { file }
    );
  }

  if (
    isObject(workflow) &&
    isObject(workflow.jobs)
  ) {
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

      if (Array.isArray(job.steps)) {
        for (const [index, step] of job.steps.entries()) {
          if (!isObject(step) || !isNonEmptyString(step.run)) {
            continue;
          }

          if (
            /curl\s+[^|]+\|\s*(?:sudo\s+)?(?:bash|sh)\b/i.test(step.run)
          ) {
            addIssue(
              SEVERITY.WARNING,
              `Job "${jobName}" step ${index + 1} pipes downloaded content directly into a shell.`,
              { file, job: jobName }
            );
          }

          if (
            /(?:echo|printf)\s+.*\$\{\{\s*github\.event\.(?:issue|comment|pull_request)\.(?:title|body)/i.test(step.run)
          ) {
            addIssue(
              SEVERITY.WARNING,
              `Job "${jobName}" step ${index + 1} may interpolate untrusted event content into a shell command.`,
              { file, job: jobName }
            );
          }
        }
      }
    }
  }
}

// ------------------------------------------------------------
// Optional actionlint integration
// ------------------------------------------------------------

function runActionlint(files) {
  if (!OPTIONS.actionlint) {
    return;
  }

  heading("ACTIONLINT");

  const executable = spawnSync(
    "actionlint",
    ["-version"],
    {
      cwd: ROOT_DIRECTORY,
      encoding: "utf8",
      shell: false,
    }
  );

  if (executable.error || executable.status !== 0) {
    addIssue(
      SEVERITY.NOTICE,
      "actionlint is not installed. External workflow linting was skipped."
    );

    return;
  }

  RESULT.actionlint.available = true;
  RESULT.actionlint.executed = true;

  const result = spawnSync(
    "actionlint",
    files.map(relative),
    {
      cwd: ROOT_DIRECTORY,
      encoding: "utf8",
      shell: false,
      maxBuffer: 10 * 1024 * 1024,
    }
  );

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
  } else if (result.status !== 0) {
    addIssue(
      SEVERITY.ERROR,
      "actionlint reported workflow issues."
    );
  } else {
    print("  PASS  actionlint completed successfully.");
  }
}

// ------------------------------------------------------------
// Workflow analysis
// ------------------------------------------------------------

function analyzeWorkflow(filePath) {
  const parsed = parseWorkflow(filePath);

  if (!parsed) {
    return;
  }

  const { workflow, file, content } = parsed;

  const workflowResult = {
    file,
    name: workflow.name ?? path.basename(filePath),
    jobs: isObject(workflow.jobs)
      ? Object.keys(workflow.jobs).length
      : 0,
    status: "analyzed",
  };

  RESULT.workflows.push(workflowResult);

  validateWorkflowMetadata(parsed);

  if (isObject(workflow.jobs)) {
    for (const [jobName, job] of Object.entries(workflow.jobs)) {
      validateJob(jobName, job, file);
    }

    validateJobDependencies(workflow, file);
  }

  inspectWorkflowSecurity({
    content,
    workflow,
    file,
  });
}

// ------------------------------------------------------------
// JSON report
// ------------------------------------------------------------

function writeReport() {
  RESULT.finishedAt = new Date().toISOString();

  const hasErrors = RESULT.errors.length > 0;
  const strictWarnings = OPTIONS.strict &&
    RESULT.warnings.length > 0;

  RESULT.status = hasErrors || strictWarnings
    ? "failed"
    : "passed";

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

  try {
    fs.mkdirSync(REPORT_DIRECTORY, {
      recursive: true,
    });

    fs.writeFileSync(
      REPORT_FILE,
      `${JSON.stringify(RESULT, null, 2)}\n`,
      "utf8"
    );

    print("");
    print(`JSON report: ${relative(REPORT_FILE)}`);
  } catch (exception) {
    addIssue(
      SEVERITY.ERROR,
      `Unable to write JSON report: ${exception.message}`
    );

    RESULT.status = "failed";
  }
}

// ------------------------------------------------------------
// Final summary
// ------------------------------------------------------------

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

  if (RESULT.status === "passed") {
    print("RESULT: PASSED");
    print("Workflow health audit completed.");
  } else {
    print("RESULT: FAILED");
    print("Review the errors and warnings before merging.");
  }

  print("");
}

// ------------------------------------------------------------
// Help
// ------------------------------------------------------------

function showHelp() {
  console.log(`
MedOrbits Workflow Health Auditor

Usage:
  node .github/scripts/workflow-health.js [options]

Options:
  --verbose       Display successful checks.
  --json          Suppress console output; write JSON report.
  --strict        Treat warnings as failures.
  --actionlint    Run actionlint when installed.
  --help          Display this help.

Reports:
  reports/workflow-health/workflow-health-report.json

Exit codes:
  0  Passed
  1  Validation failed
  2  Auditor execution failure
`);
}

// ------------------------------------------------------------
// Main
// ------------------------------------------------------------

function main() {
  if (OPTIONS.help) {
    showHelp();
    return 0;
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

  emitAnnotations();

  writeReport();

  printSummary();

  const strictWarnings = OPTIONS.strict &&
    RESULT.warnings.length > 0;

  return (
    RESULT.errors.length > 0 ||
    strictWarnings
  ) ? 1 : 0;
}

try {
  process.exitCode = main();
} catch (exception) {
  console.error("Workflow auditor execution failed:");
  console.error(exception.stack ?? exception.message);
  process.exitCode = 2;
}
