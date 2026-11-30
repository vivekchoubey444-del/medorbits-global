
#!/usr/bin/env node
"use strict";

/**
 * ============================================================================
 * MEDORBITS -- CI SUMMARY GENERATOR
 * File: .github/scripts/ci-summary.js
 * Version: 3.0.0
 *
 * Purpose:
 *   Generate structured Continuous Integration reports for GitHub Actions
 *   and local development environments.
 *
 * Features:
 *   - CI job result collection
 *   - Required job status evaluation
 *   - GitHub Actions step summary integration
 *   - Markdown report generation
 *   - JSON report generation
 *   - Workflow metadata collection
 *   - Safe handling of missing environment variables
 *   - Safe Markdown escaping
 *   - Protected output path handling
 *   - Local execution support
 *   - Configurable job results through environment variables
 *   - Machine-readable JSON output
 *
 * Requirements:
 *   Node.js 20+
 *
 * Usage:
 *   node .github/scripts/ci-summary.js
 *   node .github/scripts/ci-summary.js --json
 *   node .github/scripts/ci-summary.js --markdown
 *   node .github/scripts/ci-summary.js --output reports/ci-summary.md
 *   node .github/scripts/ci-summary.js --json --output reports/ci-summary.json
 *   node .github/scripts/ci-summary.js --no-github-summary
 *
 * Exit codes:
 *   0 = All required CI jobs passed
 *   1 = One or more jobs failed, were cancelled, skipped, or unresolved
 *   2 = Execution or configuration error
 *
 * Security:
 *   - Does not print secret environment values.
 *   - Does not execute shell commands.
 *   - Restricts report output to the repository root.
 *   - Rejects symlink-based output paths.
 * ============================================================================
 */

const fs = require("node:fs");
const path = require("node:path");

// ============================================================================
// CONFIGURATION
// ============================================================================

const VERSION = "3.0.0";

const ROOT = fs.realpathSync(
  path.resolve(__dirname, "../..")
);

const DEFAULT_OUTPUT = path.join(
  ROOT,
  "ci-summary.md"
);

const JOB_DEFINITIONS = [
  {
    id: "repository",
    label: "Repository Validation",
    env: "REPOSITORY_RESULT"
  },
  {
    id: "node",
    label: "Node.js Validation",
    env: "NODE_RESULT"
  },
  {
    id: "python",
    label: "Python Validation",
    env: "PYTHON_RESULT"
  },
  {
    id: "security",
    label: "Security Validation",
    env: "SECURITY_RESULT"
  }
];

const ALLOWED_STATUSES = new Set([
  "success",
  "failure",
  "cancelled",
  "skipped",
  "neutral",
  "unknown"
]);

// ============================================================================
// LOGGING
// ============================================================================

// Diagnostics go to stderr so that --json produces clean JSON on stdout.

function log(message) {
  process.stderr.write(
    `[MedOrbits CI] ${message}\n`
  );
}

function logError(message) {
  process.stderr.write(
    `[ERROR] ${message}\n`
  );
}

// ============================================================================
// ENVIRONMENT UTILITIES
// ============================================================================

function getEnv(name, fallback = "Not available") {
  const value = process.env[name];

  if (
    typeof value !== "string" ||
    !value.trim()
  ) {
    return fallback;
  }

  return value.trim();
}

function normalizeStatus(value) {
  if (
    typeof value !== "string" ||
    !value.trim()
  ) {
    return "unknown";
  }

  const normalized = value
    .trim()
    .toLowerCase();

  return ALLOWED_STATUSES.has(normalized)
    ? normalized
    : "unknown";
}

// ============================================================================
// OUTPUT SANITIZATION
// ============================================================================

function sanitizeText(value) {
  return String(value ?? "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/\r\n/g, "\n")
    .trim();
}

function escapeMarkdown(value) {
  return sanitizeText(value)
    .replace(/\\/g, "\\\\")
    .replace(/\|/g, "\\|")
    .replace(/`/g, "\\`")
    .replace(/\r?\n/g, " ")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeMarkdownText(value) {
  return sanitizeText(value)
    .replace(/\\/g, "\\\\")
    .replace(/`/g, "\\`")
    .replace(/\r?\n/g, " ")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// ============================================================================
// CI JOB COLLECTION
// ============================================================================

function collectJobs() {
  return JOB_DEFINITIONS.map((definition) => ({
    id: definition.id,
    label: definition.label,
    environmentVariable: definition.env,
    status: normalizeStatus(
      process.env[definition.env]
    )
  }));
}

// ============================================================================
// STATUS EVALUATION
// ============================================================================

function evaluateJobs(jobs) {
  const counts = {
    total: jobs.length,
    passed: 0,
    failed: 0,
    cancelled: 0,
    skipped: 0,
    neutral: 0,
    unknown: 0
  };

  for (const job of jobs) {
    switch (job.status) {
      case "success":
        counts.passed++;
        break;

      case "failure":
        counts.failed++;
        break;

      case "cancelled":
        counts.cancelled++;
        break;

      case "skipped":
        counts.skipped++;
        break;

      case "neutral":
        counts.neutral++;
        break;

      default:
        counts.unknown++;
        break;
    }
  }

  const allPassed =
    counts.total > 0 &&
    counts.passed === counts.total;

  let overall = "incomplete";

  if (allPassed) {
    overall = "success";
  } else if (counts.failed > 0) {
    overall = "failure";
  } else if (counts.cancelled > 0) {
    overall = "cancelled";
  } else if (
    counts.skipped > 0 ||
    counts.unknown > 0 ||
    counts.neutral > 0
  ) {
    overall = "incomplete";
  }

  return {
    overall,
    ...counts
  };
}

// ============================================================================
// REPORT METADATA
// ============================================================================

function collectMetadata() {
  return {
    project: "MedOrbits",

    generator: "MedOrbits CI Summary Generator",

    version: VERSION,

    repository: getEnv("GITHUB_REPOSITORY"),

    branch: getEnv("GITHUB_REF_NAME"),

    commit: getEnv("GITHUB_SHA"),

    workflow: getEnv("GITHUB_WORKFLOW"),

    runId: getEnv("GITHUB_RUN_ID"),

    runNumber: getEnv("GITHUB_RUN_NUMBER"),

    actor: getEnv("GITHUB_ACTOR"),

    event: getEnv("GITHUB_EVENT_NAME"),

    runner: getEnv("RUNNER_OS", process.platform),

    nodeVersion: process.version,

    platform: process.platform,

    architecture: process.arch,

    generatedAt: new Date().toISOString()
  };
}

// ============================================================================
// REPORT MODEL
// ============================================================================

function createReport() {
  const jobs = collectJobs();

  const summary = evaluateJobs(jobs);

  const metadata = collectMetadata();

  return {
    metadata,
    summary,
    jobs: jobs.map((job) => ({
      id: job.id,
      label: job.label,
      status: job.status
    })),
    status: summary.overall
  };
}

// ============================================================================
// STATUS LABELS
// ============================================================================

function statusLabel(status) {
  const labels = {
    success: "PASSED",
    failure: "FAILED",
    cancelled: "CANCELLED",
    skipped: "SKIPPED",
    neutral: "NEUTRAL",
    unknown: "UNKNOWN",
    incomplete: "INCOMPLETE"
  };

  return labels[status] || "UNKNOWN";
}

function statusIcon(status) {
  const icons = {
    success: "PASS",
    failure: "FAIL",
    cancelled: "CANCELLED",
    skipped: "SKIPPED",
    neutral: "NEUTRAL",
    unknown: "UNKNOWN",
    incomplete: "INCOMPLETE"
  };

  return icons[status] || "UNKNOWN";
}

// ============================================================================
// MARKDOWN GENERATION
// ============================================================================

function createMarkdown(report) {
  const metadata = report.metadata;
  const summary = report.summary;

  const lines = [
    "# MedOrbits -- CI Report",
    "",
    `**Overall Status:** ${statusLabel(report.status)}`,
    "",
    "## Workflow Information",
    "",
    "| Field | Value |",
    "|---|---|",
    `| Project | ${escapeMarkdown(metadata.project)} |`,
    `| Repository | ${escapeMarkdown(metadata.repository)} |`,
    `| Branch | ${escapeMarkdown(metadata.branch)} |`,
    `| Commit | ${escapeMarkdown(metadata.commit)} |`,
    `| Workflow | ${escapeMarkdown(metadata.workflow)} |`,
    `| Run ID | ${escapeMarkdown(metadata.runId)} |`,
    `| Run Number | ${escapeMarkdown(metadata.runNumber)} |`,
    `| Actor | ${escapeMarkdown(metadata.actor)} |`,
    `| Event | ${escapeMarkdown(metadata.event)} |`,
    `| Runner | ${escapeMarkdown(metadata.runner)} |`,
    `| Node.js | ${escapeMarkdown(metadata.nodeVersion)} |`,
    `| Generated | ${escapeMarkdown(metadata.generatedAt)} |`,
    "",
    "## Job Results",
    "",
    "| Job | Status |",
    "|---|---|"
  ];

  for (const job of report.jobs) {
    lines.push(
      `| ${escapeMarkdown(job.label)} | ${statusLabel(job.status)} |`
    );
  }

  lines.push(
    "",
    "## Summary Statistics",
    "",
    "| Metric | Count |",
    "|---|---:|",
    `| Total jobs | ${summary.total} |`,
    `| Passed | ${summary.passed} |`,
    `| Failed | ${summary.failed} |`,
    `| Cancelled | ${summary.cancelled} |`,
    `| Skipped | ${summary.skipped} |`,
    `| Neutral | ${summary.neutral} |`,
    `| Unknown | ${summary.unknown} |`,
    "",
    "## Interpretation",
    ""
  );

  if (report.status === "success") {
    lines.push(
      "All configured CI jobs completed successfully."
    );
  } else if (report.status === "failure") {
    lines.push(
      "One or more CI jobs failed. Review the corresponding job logs."
    );
  } else if (report.status === "cancelled") {
    lines.push(
      "At least one CI job was cancelled. The workflow did not complete successfully."
    );
  } else {
    lines.push(
      "The CI result is incomplete. Review skipped, neutral, or unresolved job results."
    );
  }

  lines.push(
    "",
    "---",
    "",
    "Generated automatically by MedOrbits CI."
  );

  return lines.join("\n") + "\n";
}

// ============================================================================
// OUTPUT PATH VALIDATION
// ============================================================================

function isInsideRoot(targetPath) {
  const relative = path.relative(
    ROOT,
    targetPath
  );

  return (
    relative === "" ||
    (
      relative !== ".." &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative)
    )
  );
}

function validateOutputPath(outputPath) {
  if (
    typeof outputPath !== "string" ||
    !outputPath.trim()
  ) {
    throw new Error(
      "Output path must be a non-empty string."
    );
  }

  const absolutePath = path.resolve(
    ROOT,
    outputPath
  );

  if (!isInsideRoot(absolutePath)) {
    throw new Error(
      "Output path must remain inside the repository root."
    );
  }

  let current = absolutePath;

  // Reject symlinks in the output path and its parent directories.
  while (isInsideRoot(current)) {
    try {
      const stats = fs.lstatSync(current);

      if (stats.isSymbolicLink()) {
        throw new Error(
          "Symbolic links are not permitted in the output path."
        );
      }

      if (current === ROOT) {
        break;
      }

      current = path.dirname(current);

    } catch (error) {
      if (error.code === "ENOENT") {
        current = path.dirname(current);
        continue;
      }

      throw error;
    }
  }

  return absolutePath;
}

// ============================================================================
// OUTPUT HANDLING
// ============================================================================

function writeOutput(outputPath, content) {
  const absolutePath = validateOutputPath(
    outputPath
  );

  fs.mkdirSync(
    path.dirname(absolutePath),
    {
      recursive: true
    }
  );

  // Validate again after directory creation.
  validateOutputPath(outputPath);

  fs.writeFileSync(
    absolutePath,
    content,
    {
      encoding: "utf8",
      flag: "w"
    }
  );

  log(
    `Report saved: ${path.relative(ROOT, absolutePath)}`
  );

  return absolutePath;
}

// ============================================================================
// GITHUB ACTIONS INTEGRATION
// ============================================================================

function writeGitHubSummary(content) {
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;

  if (!summaryPath || !summaryPath.trim()) {
    log(
      "GitHub step summary unavailable; local execution detected."
    );

    return false;
  }

  const absolutePath = path.resolve(
    summaryPath
  );

  try {
    const stats = fs.lstatSync(absolutePath);

    if (stats.isSymbolicLink() || !stats.isFile()) {
      throw new Error(
        "GitHub step summary path is not a regular file."
      );
    }
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw error;
    }

    throw new Error(
      "GitHub step summary file does not exist."
    );
  }

  fs.appendFileSync(
    absolutePath,
    content,
    {
      encoding: "utf8"
    }
  );

  log(
    "GitHub Actions step summary updated."
  );

  return true;
}

// ============================================================================
// CLI ARGUMENT PARSING
// ============================================================================

function parseArguments(argv) {
  const options = {
    format: "markdown",
    output: null,
    githubSummary: true,
    help: false,
    version: false
  };

  for (let index = 0; index < argv.length; index++) {
    const argument = argv[index];

    switch (argument) {
      case "--json":
        options.format = "json";
        break;

      case "--markdown":
        options.format = "markdown";
        break;

      case "--output": {
        const next = argv[index + 1];

        if (
          !next ||
          next.startsWith("--")
        ) {
          throw new Error(
            "--output requires a valid file path."
          );
        }

        options.output = next;
        index++;
        break;
      }

      case "--no-github-summary":
        options.githubSummary = false;
        break;

      case "--help":
      case "-h":
        options.help = true;
        break;

      case "--version":
        options.version = true;
        break;

      default:
        throw new Error(
          `Unknown argument: ${argument}`
        );
    }
  }

  return options;
}

// ============================================================================
// HELP
// ============================================================================

function printHelp() {
  process.stdout.write(`
MedOrbits CI Summary Generator
Version: ${VERSION}

Usage:
  node .github/scripts/ci-summary.js [options]

Options:
  --json                 Generate JSON report
  --markdown             Generate Markdown report
  --output FILE          Save report to a file
  --no-github-summary    Disable GitHub step summary
  --version              Display version
  --help                 Display help

Environment variables:
  REPOSITORY_RESULT
  NODE_RESULT
  PYTHON_RESULT
  SECURITY_RESULT

GitHub Actions metadata:
  GITHUB_REPOSITORY
  GITHUB_REF_NAME
  GITHUB_SHA
  GITHUB_WORKFLOW
  GITHUB_RUN_ID
  GITHUB_RUN_NUMBER
  GITHUB_ACTOR
  GITHUB_EVENT_NAME
  GITHUB_STEP_SUMMARY

Accepted job statuses:
  success
  failure
  cancelled
  skipped
  neutral

Missing or invalid statuses are reported as unknown.

Exit codes:
  0 = All jobs passed
  1 = CI result unsuccessful or incomplete
  2 = Execution or configuration error

`);
}

// ============================================================================
// MAIN
// ============================================================================

function main() {
  try {
    const options = parseArguments(
      process.argv.slice(2)
    );

    if (options.help) {
      printHelp();
      return 0;
    }

    if (options.version) {
      process.stdout.write(
        `MedOrbits CI Summary Generator ${VERSION}\n`
      );

      return 0;
    }

    log("Generating CI report.");

    const report = createReport();

    const markdown = createMarkdown(report);

    const json = JSON.stringify(
      report,
      null,
      2
    ) + "\n";

    // GitHub summary always uses Markdown.
    if (options.githubSummary) {
      writeGitHubSummary(markdown);
    }

    const content = options.format === "json"
      ? json
      : markdown;

    if (options.output) {
      writeOutput(
        options.output,
        content
      );
    } else {
      // Keep stdout machine-readable in JSON mode.
      // Markdown is also printed for convenient local use.
      process.stdout.write(content);
    }

    log(
      `Overall status: ${report.status}`
    );

    if (report.status === "success") {
      log("All configured CI jobs passed.");
      return 0;
    }

    logError(
      "CI jobs did not all complete successfully."
    );

    return 1;

  } catch (error) {
    logError(
      error instanceof Error
        ? error.message
        : "Unexpected execution error."
    );

    return 2;
  }
}

// ============================================================================
// MODULE EXPORTS
// ============================================================================

module.exports = {
  collectJobs,
  collectMetadata,
  createMarkdown,
  createReport,
  evaluateJobs,
  escapeMarkdown,
  normalizeStatus,
  parseArguments,
  validateOutputPath,
  writeGitHubSummary
};

// ============================================================================
// ENTRY POINT
// ============================================================================

if (require.main === module) {
  process.exitCode = main();
}

// ============================================================================
// END OF MEDORBITS CI SUMMARY GENERATOR
// ============================================================================
