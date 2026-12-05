
#!/usr/bin/env node

/**
 * ============================================================
 * MEDORBITS GLOBAL -- CI SUMMARY GENERATOR
 * ============================================================
 *
 * Version: 3.1.0
 * Runtime: Node.js >= 20
 * Dependencies: None
 * Module: ES Module
 *
 * Features:
 *   - Generates a GitHub Actions Markdown summary.
 *   - Reports repository and runtime metadata.
 *   - Tracks required and optional validation checks.
 *   - Fails when required checks are missing or unsuccessful.
 *   - Reports missing results as "Not reported".
 *   - Exports machine-readable GitHub Actions outputs.
 *   - Validates output paths and rejects symlink targets.
 *   - Escapes untrusted Markdown values.
 *   - Provides console diagnostics and summary statistics.
 *
 * Required environment variables:
 *   REPOSITORY_RESULT
 *   NODE_RESULT
 *   PYTHON_RESULT
 *   SECURITY_RESULT
 *
 * Optional environment variables:
 *   API_RESULT
 *   JSON_RESULT
 *   CONFIG_RESULT
 *   DEPENDENCY_RESULT
 *   CODE_QUALITY_RESULT
 *
 * ============================================================
 */

import fs from 'node:fs';
import path from 'node:path';

// ------------------------------------------------------------
// CONFIGURATION
// ------------------------------------------------------------

const CONFIG = Object.freeze({
  name: 'MedOrbits Global',
  reportTitle: 'MedOrbits CI Report',
  version: '3.1.0',

  requiredChecks: Object.freeze([
    'REPOSITORY_RESULT',
    'NODE_RESULT',
    'PYTHON_RESULT',
    'SECURITY_RESULT',
  ]),

  maxReportSize: 1024 * 1024,

  allowedStatuses: Object.freeze([
    'success',
    'failure',
    'cancelled',
    'skipped',
    'neutral',
    'timed_out',
    'action_required',
  ]),
});

const ENV = process.env;

// ------------------------------------------------------------
// GITHUB METADATA
// ------------------------------------------------------------

const GITHUB = Object.freeze({
  repository: ENV.GITHUB_REPOSITORY || 'Unknown repository',

  branch:
    ENV.GITHUB_REF_NAME ||
    ENV.GITHUB_HEAD_REF ||
    'Unknown branch',

  commit: ENV.GITHUB_SHA || 'Unknown commit',

  actor: ENV.GITHUB_ACTOR || 'Unknown',

  workflow: ENV.GITHUB_WORKFLOW || 'CI Workflow',

  runId: ENV.GITHUB_RUN_ID || '',

  runNumber: ENV.GITHUB_RUN_NUMBER || '',

  serverUrl: ENV.GITHUB_SERVER_URL || 'https://github.com',

  pythonVersion: ENV.PYTHON_VERSION || 'Not reported',
});

// ------------------------------------------------------------
// STATUS DEFINITIONS
// ------------------------------------------------------------

const STATUS_LABELS = Object.freeze({
  success: 'Success',
  failure: 'Failed',
  cancelled: 'Cancelled',
  skipped: 'Skipped',
  neutral: 'Neutral',
  timed_out: 'Timed Out',
  action_required: 'Action Required',
  not_reported: 'Not reported',
  invalid: 'Invalid status',
});

const STATUS_ICONS = Object.freeze({
  success: '🟢',
  failure: '🔴',
  timed_out: '🔴',
  action_required: '🔴',
  cancelled: '⚪',
  skipped: '⚪',
  neutral: '⚪',
  not_reported: '🟡',
  invalid: '🟡',
});

const FAILURE_STATUSES = new Set([
  'failure',
  'timed_out',
  'action_required',
]);

// ------------------------------------------------------------
// LOGGING
// ------------------------------------------------------------

function log(message) {
  console.log(`[MedOrbits CI] ${message}`);
}

function logError(message) {
  console.error(`[MedOrbits CI] ${message}`);
}

// ------------------------------------------------------------
// ENVIRONMENT HELPERS
// ------------------------------------------------------------

function normalizeEnvValue(value) {
  if (typeof value !== 'string') {
    return '';
  }

  return value.trim();
}

function getEnv(name) {
  const value = normalizeEnvValue(ENV[name]);

  if (!value) {
    return 'not_reported';
  }

  const normalized = value.toLowerCase();

  if (CONFIG.allowedStatuses.includes(normalized)) {
    return normalized;
  }

  logError(`Unrecognized status for ${name}.`);

  return 'invalid';
}

// ------------------------------------------------------------
// MARKDOWN ESCAPING
// ------------------------------------------------------------

function escapeMarkdown(value) {
  return String(value)
    .replace(/[\r\n]+/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\|/g, '\\|')
    .replace(/`/g, '\\`')
    .replace(/\[/g, '\\[')
    .replace(/\]/g, '\\]')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeInlineCode(value) {
  return String(value)
    .replace(/[\r\n]+/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/`/g, '\\`');
}

function formatStatus(status) {
  return STATUS_LABELS[status] || STATUS_LABELS.invalid;
}

function getStatusIcon(status) {
  return STATUS_ICONS[status] || STATUS_ICONS.invalid;
}

// ------------------------------------------------------------
// GITHUB URL VALIDATION
// ------------------------------------------------------------

function isValidRepository(value) {
  return /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(value);
}

function getRunUrl() {
  if (
    !GITHUB.runId ||
    !/^\d+$/.test(GITHUB.runId) ||
    !isValidRepository(GITHUB.repository)
  ) {
    return null;
  }

  try {
    const base = new URL(GITHUB.serverUrl);

    if (!['http:', 'https:'].includes(base.protocol)) {
      return null;
    }

    if (base.username || base.password) {
      return null;
    }

    const basePath = base.pathname.replace(/\/+$/, '');

    base.pathname = [
      basePath,
      GITHUB.repository,
      'actions',
      'runs',
      GITHUB.runId,
    ]
      .filter(Boolean)
      .join('/');

    base.search = '';
    base.hash = '';

    return base.toString();
  } catch {
    return null;
  }
}

// ------------------------------------------------------------
// CHECK DEFINITIONS
// ------------------------------------------------------------

function collectChecks() {
  const definitions = [
    {
      name: 'Repository Validation',
      key: 'REPOSITORY_RESULT',
    },
    {
      name: 'Node.js Validation',
      key: 'NODE_RESULT',
    },
    {
      name: 'Python Validation',
      key: 'PYTHON_RESULT',
    },
    {
      name: 'Security Validation',
      key: 'SECURITY_RESULT',
    },
    {
      name: 'API Validation',
      key: 'API_RESULT',
    },
    {
      name: 'JSON Validation',
      key: 'JSON_RESULT',
    },
    {
      name: 'Configuration Validation',
      key: 'CONFIG_RESULT',
    },
    {
      name: 'Dependency Validation',
      key: 'DEPENDENCY_RESULT',
    },
    {
      name: 'Code Quality',
      key: 'CODE_QUALITY_RESULT',
    },
  ];

  return definitions.map((definition) => {
    const required = CONFIG.requiredChecks.includes(
      definition.key,
    );

    return {
      name: definition.name,
      key: definition.key,
      required,
      status: getEnv(definition.key),
    };
  });
}

// ------------------------------------------------------------
// SUMMARY CALCULATION
// ------------------------------------------------------------

function calculateSummary(checks) {
  const requiredChecks = checks.filter(
    (check) => check.required,
  );

  const optionalChecks = checks.filter(
    (check) => !check.required,
  );

  const countStatus = (status) =>
    checks.filter((check) => check.status === status).length;

  const failed = checks.filter(
    (check) => FAILURE_STATUSES.has(check.status),
  );

  const requiredFailed = requiredChecks.filter(
    (check) => check.status !== 'success',
  );

  const optionalFailed = optionalChecks.filter(
    (check) =>
      check.status !== 'success' &&
      check.status !== 'not_reported',
  );

  const notReported = checks.filter(
    (check) => check.status === 'not_reported',
  );

  return {
    total: checks.length,
    passed: countStatus('success'),
    failed: failed.length,
    skipped: countStatus('skipped'),
    cancelled: countStatus('cancelled'),
    neutral: countStatus('neutral'),
    notReported: notReported.length,
    invalid: countStatus('invalid'),

    requiredTotal: requiredChecks.length,
    optionalTotal: optionalChecks.length,

    requiredFailed,
    optionalFailed,

    success: requiredFailed.length === 0,
  };
}

// ------------------------------------------------------------
// REPORT GENERATION
// ------------------------------------------------------------

function generateReport(checks, summary) {
  const now = new Date().toISOString();
  const runUrl = getRunUrl();

  const statusText = summary.success
    ? '🟢 PASSED'
    : '🔴 FAILED';

  const lines = [];

  lines.push(`# ${CONFIG.name}`);
  lines.push('');
  lines.push(`## ${CONFIG.reportTitle}`);
  lines.push('');
  lines.push(`**Overall Status:** ${statusText}`);
  lines.push('');
  lines.push('---');
  lines.push('');

  // Workflow information

  lines.push('### Workflow Information');
  lines.push('');
  lines.push('| Property | Value |');
  lines.push('|---|---|');

  lines.push(
    `| Repository | ${escapeMarkdown(GITHUB.repository)} |`,
  );

  lines.push(
    `| Branch | ${escapeMarkdown(GITHUB.branch)} |`,
  );

  lines.push(
    `| Commit | \`${escapeInlineCode(GITHUB.commit.slice(0, 12))}\` |`,
  );

  lines.push(
    `| Workflow | ${escapeMarkdown(GITHUB.workflow)} |`,
  );

  lines.push(
    `| Run Number | ${escapeMarkdown(GITHUB.runNumber || 'N/A')} |`,
  );

  lines.push(
    `| Triggered By | ${escapeMarkdown(GITHUB.actor)} |`,
  );

  lines.push(
    `| Node.js Version | ${escapeMarkdown(process.version)} |`,
  );

  lines.push(
    `| Python Version | ${escapeMarkdown(GITHUB.pythonVersion)} |`,
  );

  lines.push(
    `| Generated At | ${now} |`,
  );

  if (runUrl) {
    lines.push(
      `| Workflow Run | [View Run](${runUrl}) |`,
    );
  }

  lines.push('');

  // Validation results

  lines.push('### Validation Results');
  lines.push('');
  lines.push('| Validation | Status | Requirement |');
  lines.push('|---|---|---|');

  for (const check of checks) {
    const requirement = check.required
      ? 'Required'
      : 'Optional';

    lines.push(
      `| ${escapeMarkdown(check.name)} | ${getStatusIcon(check.status)} ${formatStatus(check.status)} | ${requirement} |`,
    );
  }

  lines.push('');

  // Statistics

  lines.push('### CI Statistics');
  lines.push('');
  lines.push('| Metric | Count |');
  lines.push('|---|---:|');

  lines.push(`| Total Checks | ${summary.total} |`);
  lines.push(`| Passed | ${summary.passed} |`);
  lines.push(`| Failed | ${summary.failed} |`);
  lines.push(`| Skipped | ${summary.skipped} |`);
  lines.push(`| Cancelled | ${summary.cancelled} |`);
  lines.push(`| Neutral | ${summary.neutral} |`);
  lines.push(`| Not Reported | ${summary.notReported} |`);
  lines.push(`| Invalid Statuses | ${summary.invalid} |`);

  lines.push(
    `| Required Checks | ${summary.requiredTotal} |`,
  );

  lines.push(
    `| Optional Checks | ${summary.optionalTotal} |`,
  );

  lines.push(
    `| Required Checks Not Passed | ${summary.requiredFailed.length} |`,
  );

  lines.push('');

  // Required failures

  if (summary.requiredFailed.length > 0) {
    lines.push('### Required Checks Requiring Attention');
    lines.push('');

    for (const check of summary.requiredFailed) {
      lines.push(
        `- ${getStatusIcon(check.status)} **${escapeMarkdown(check.name)}:** ${formatStatus(check.status)}`,
      );
    }

    lines.push('');
  }

  // Optional failures

  if (summary.optionalFailed.length > 0) {
    lines.push('### Optional Checks Requiring Attention');
    lines.push('');

    for (const check of summary.optionalFailed) {
      lines.push(
        `- ${getStatusIcon(check.status)} **${escapeMarkdown(check.name)}:** ${formatStatus(check.status)}`,
      );
    }

    lines.push('');
  }

  // Missing results

  if (summary.notReported > 0) {
    lines.push('### Checks Without Reported Results');
    lines.push('');

    for (const check of checks.filter(
      (item) => item.status === 'not_reported',
    )) {
      lines.push(
        `- **${escapeMarkdown(check.name)}** (${check.required ? 'Required' : 'Optional'})`,
      );
    }

    lines.push('');
  }

  // Final result

  lines.push('---');
  lines.push('');

  if (summary.success) {
    lines.push('### ✅ CI Pipeline Passed');
    lines.push('');
    lines.push(
      'All required MedOrbits validation checks reported success.',
    );

    if (summary.optionalFailed.length > 0) {
      lines.push('');
      lines.push(
        'One or more optional checks require attention. Review them before deployment.',
      );
    }
  } else {
    lines.push('### ❌ CI Pipeline Failed');
    lines.push('');
    lines.push(
      'One or more required validation checks did not report success.',
    );
    lines.push('');
    lines.push(
      'Review the required validation results before merging or deploying.',
    );
  }

  lines.push('');
  lines.push('---');
  lines.push('');

  lines.push(
    `*Generated automatically by MedOrbits CI Summary Generator v${CONFIG.version}.*`,
  );

  lines.push('');

  const report = lines.join('\n');

  if (
    Buffer.byteLength(report, 'utf8') >
    CONFIG.maxReportSize
  ) {
    throw new Error(
      'Generated report exceeds the configured size limit.',
    );
  }

  return report;
}

// ------------------------------------------------------------
// SAFE GITHUB FILE WRITING
// ------------------------------------------------------------

function appendToGitHubFile(filePath, content, label) {
  if (
    typeof filePath !== 'string' ||
    !filePath.trim()
  ) {
    log(`${label} path is unavailable. Skipping file output.`);
    return false;
  }

  const resolvedPath = path.resolve(filePath);

  let fd;

  try {
    const initialStat = fs.lstatSync(resolvedPath);

    if (initialStat.isSymbolicLink()) {
      throw new Error(
        `${label} path must not be a symbolic link.`,
      );
    }

    if (!initialStat.isFile()) {
      throw new Error(
        `${label} path is not a regular file.`,
      );
    }

    const noFollow = fs.constants.O_NOFOLLOW || 0;

    fd = fs.openSync(
      resolvedPath,
      fs.constants.O_WRONLY |
        fs.constants.O_APPEND |
        noFollow,
    );

    const openedStat = fs.fstatSync(fd);

    if (!openedStat.isFile()) {
      throw new Error(
        `${label} target is not a regular file.`,
      );
    }

    if (
      initialStat.dev !== openedStat.dev ||
      initialStat.ino !== openedStat.ino
    ) {
      throw new Error(
        `${label} file changed during validation.`,
      );
    }

    fs.writeFileSync(fd, content, {
      encoding: 'utf8',
    });

    log(`${label} generated successfully.`);

    return true;
  } catch (error) {
    throw new Error(
      `Unable to write ${label}: ${error.message}`,
      { cause: error },
    );
  } finally {
    if (fd !== undefined) {
      fs.closeSync(fd);
    }
  }
}

// ------------------------------------------------------------
// GITHUB STEP SUMMARY
// ------------------------------------------------------------

function writeGitHubSummary(report) {
  return appendToGitHubFile(
    ENV.GITHUB_STEP_SUMMARY,
    `${report}\n`,
    'GitHub Actions summary',
  );
}

// ------------------------------------------------------------
// GITHUB OUTPUTS
// ------------------------------------------------------------

function writeGitHubOutputs(summary) {
  const outputs = [
    `ci_status=${summary.success ? 'success' : 'failure'}`,
    `ci_total=${summary.total}`,
    `ci_passed=${summary.passed}`,
    `ci_failed=${summary.failed}`,
    `ci_skipped=${summary.skipped}`,
    `ci_cancelled=${summary.cancelled}`,
    `ci_neutral=${summary.neutral}`,
    `ci_not_reported=${summary.notReported}`,
    `ci_invalid=${summary.invalid}`,
    `ci_required_total=${summary.requiredTotal}`,
    `ci_optional_total=${summary.optionalTotal}`,
    `ci_required_failed=${summary.requiredFailed.length}`,
    `ci_optional_failed=${summary.optionalFailed.length}`,
  ];

  return appendToGitHubFile(
    ENV.GITHUB_OUTPUT,
    `${outputs.join('\n')}\n`,
    'GitHub Actions outputs',
  );
}

// ------------------------------------------------------------
// CONSOLE REPORT
// ------------------------------------------------------------

function printConsoleReport(summary) {
  console.log('');
  console.log('================================================');
  console.log('             MEDORBITS CI SUMMARY');
  console.log('================================================');

  console.log(`Repository       : ${GITHUB.repository}`);
  console.log(`Branch           : ${GITHUB.branch}`);
  console.log(`Node.js          : ${process.version}`);
  console.log(`Python           : ${GITHUB.pythonVersion}`);

  console.log('------------------------------------------------');

  console.log(`Total Checks     : ${summary.total}`);
  console.log(`Passed           : ${summary.passed}`);
  console.log(`Failed           : ${summary.failed}`);
  console.log(`Skipped          : ${summary.skipped}`);
  console.log(`Cancelled        : ${summary.cancelled}`);
  console.log(`Not Reported     : ${summary.notReported}`);

  console.log('------------------------------------------------');

  console.log(
    `Required Failed  : ${summary.requiredFailed.length}`,
  );

  console.log(
    `Optional Failed  : ${summary.optionalFailed.length}`,
  );

  console.log('------------------------------------------------');

  console.log(
    `Result           : ${summary.success ? 'PASSED' : 'FAILED'}`,
  );

  console.log('================================================');
  console.log('');
}

// ------------------------------------------------------------
// MAIN EXECUTION
// ------------------------------------------------------------

function main() {
  log('Starting CI summary generation...');
  log(`Version: ${CONFIG.version}`);

  try {
    const checks = collectChecks();

    const summary = calculateSummary(checks);

    const report = generateReport(
      checks,
      summary,
    );

    printConsoleReport(summary);

    writeGitHubSummary(report);

    writeGitHubOutputs(summary);

    log('Summary generation completed.');

    if (!summary.success) {
      logError(
        'One or more required validation checks did not pass.',
      );

      process.exitCode = 1;
      return;
    }

    if (summary.optionalFailed.length > 0) {
      log(
        'Required checks passed, but optional checks need attention.',
      );
    }

    log('All required validation checks passed.');
  } catch (error) {
    logError('Failed to generate CI report.');

    logError(
      error.stack || error.message || String(error),
    );

    process.exitCode = 1;
  }
}

// ------------------------------------------------------------
// START
// ------------------------------------------------------------

main();
