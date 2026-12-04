
#!/usr/bin/env node

/**
 * ============================================================
 * MEDORBITS GLOBAL -- CI SUMMARY GENERATOR
 * ============================================================
 *
 * Version: 2.0.0
 * Purpose:
 *   - Generate GitHub Actions CI summary reports.
 *   - Report repository, Node.js, Python and security results.
 *   - Support optional API and additional validation jobs.
 *   - Write a formatted Markdown report to GITHUB_STEP_SUMMARY.
 *   - Export summary status through GITHUB_OUTPUT.
 *   - Fail the summary job when required checks fail.
 *
 * Runtime: Node.js >= 20
 * Dependencies: None
 * Module: ES Module compatible
 * ============================================================
 */

import fs from 'node:fs';
import path from 'node:path';

// ------------------------------------------------------------
// CONFIGURATION
// ------------------------------------------------------------

const CONFIG = {
  name: 'MedOrbits Global',
  reportTitle: 'MedOrbits CI Report',
  version: '2.0.0',
  requiredChecks: [
    'REPOSITORY_RESULT',
    'NODE_RESULT',
    'PYTHON_RESULT',
    'SECURITY_RESULT'
  ]
};

// ------------------------------------------------------------
// ENVIRONMENT
// ------------------------------------------------------------

const ENV = process.env;

const GITHUB = {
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
  serverUrl: ENV.GITHUB_SERVER_URL || 'https://github.com'
};

// ------------------------------------------------------------
// HELPERS
// ------------------------------------------------------------

function getEnv(name, fallback = 'unknown') {
  const value = ENV[name];

  return value && value.trim()
    ? value.trim().toLowerCase()
    : fallback;
}

function escapeMarkdown(value) {
  return String(value).replace(/[|]/g, '\\|');
}

function formatStatus(status) {
  const normalized = String(status).toLowerCase();

  const statuses = {
    success: '✅ Success',
    failure: '❌ Failed',
    cancelled: '⚪ Cancelled',
    skipped: '⏭️ Skipped',
    neutral: '⚪ Neutral',
    unknown: '⚠️ Unknown',
    timed_out: '⏱️ Timed Out',
    action_required: '⚠️ Action Required'
  };

  return statuses[normalized] || `⚠️ ${status}`;
}

function getStatusColor(status) {
  switch (String(status).toLowerCase()) {
    case 'success':
      return '🟢';

    case 'failure':
    case 'timed_out':
      return '🔴';

    case 'cancelled':
    case 'skipped':
      return '⚪';

    default:
      return '🟡';
  }
}

function getDuration() {
  const started = Number(ENV.GITHUB_RUN_STARTED_AT);
  const now = Date.now();

  if (!Number.isFinite(started) || started <= 0) {
    return 'Not available';
  }

  const seconds = Math.max(0, Math.floor((now - started) / 1000));

  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;

  return `${minutes}m ${remainingSeconds}s`;
}

function getRunUrl() {
  if (!GITHUB.runId) {
    return null;
  }

  return `${GITHUB.serverUrl}/${GITHUB.repository}/actions/runs/${GITHUB.runId}`;
}

// ------------------------------------------------------------
// CI CHECKS
// ------------------------------------------------------------

function collectChecks() {
  const checks = [
    {
      name: 'Repository Validation',
      key: 'REPOSITORY_RESULT',
      required: true
    },
    {
      name: 'Node.js Validation',
      key: 'NODE_RESULT',
      required: true
    },
    {
      name: 'Python Validation',
      key: 'PYTHON_RESULT',
      required: true
    },
    {
      name: 'Security Validation',
      key: 'SECURITY_RESULT',
      required: true
    },
    {
      name: 'API Validation',
      key: 'API_RESULT',
      required: false
    },
    {
      name: 'JSON Validation',
      key: 'JSON_RESULT',
      required: false
    },
    {
      name: 'Configuration Validation',
      key: 'CONFIG_RESULT',
      required: false
    },
    {
      name: 'Dependency Validation',
      key: 'DEPENDENCY_RESULT',
      required: false
    },
    {
      name: 'Code Quality',
      key: 'CODE_QUALITY_RESULT',
      required: false
    }
  ];

  return checks.map(check => ({
    ...check,
    status: getEnv(check.key)
  }));
}

// ------------------------------------------------------------
// SUMMARY CALCULATION
// ------------------------------------------------------------

function calculateSummary(checks) {
  const requiredChecks = checks.filter(check => check.required);

  const passed = checks.filter(
    check => check.status === 'success'
  ).length;

  const failed = checks.filter(
    check => [
      'failure',
      'timed_out',
      'action_required'
    ].includes(check.status)
  ).length;

  const skipped = checks.filter(
    check => check.status === 'skipped'
  ).length;

  const requiredFailed = requiredChecks.filter(
    check => check.status !== 'success'
  );

  const total = checks.length;

  return {
    total,
    passed,
    failed,
    skipped,
    requiredFailed,
    success: requiredFailed.length === 0
  };
}

// ------------------------------------------------------------
// MARKDOWN REPORT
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
  lines.push(`| Repository | ${escapeMarkdown(GITHUB.repository)} |`);
  lines.push(`| Branch | ${escapeMarkdown(GITHUB.branch)} |`);
  lines.push(`| Commit | \`${GITHUB.commit.slice(0, 12)}\` |`);
  lines.push(`| Workflow | ${escapeMarkdown(GITHUB.workflow)} |`);
  lines.push(`| Run Number | ${GITHUB.runNumber || 'N/A'} |`);
  lines.push(`| Triggered By | ${escapeMarkdown(GITHUB.actor)} |`);
  lines.push(`| Node.js Version | ${process.version} |`);
  lines.push(`| Generated At | ${now} |`);

  if (runUrl) {
    lines.push(`| Workflow Run | [View Run](${runUrl}) |`);
  }

  lines.push('');

  // Validation checks

  lines.push('### Validation Results');
  lines.push('');
  lines.push('| Validation | Status | Requirement |');
  lines.push('|---|---|---|');

  for (const check of checks) {
    const requirement = check.required
      ? 'Required'
      : 'Optional';

    lines.push(
      `| ${check.name} | ${formatStatus(check.status)} | ${requirement} |`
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
  lines.push(`| Required Checks Not Passed | ${summary.requiredFailed.length} |`);
  lines.push('');

  // Failure details

  if (summary.requiredFailed.length > 0) {
    lines.push('### Required Checks Requiring Attention');
    lines.push('');

    for (const check of summary.requiredFailed) {
      lines.push(
        `- ${getStatusColor(check.status)} **${check.name}:** ${check.status}`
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
      'All required MedOrbits validation checks completed successfully.'
    );
  } else {
    lines.push('### ❌ CI Pipeline Failed');
    lines.push('');
    lines.push(
      'One or more required validation checks did not complete successfully.'
    );
    lines.push('');
    lines.push('Review the failed jobs before merging or deploying.');
  }

  lines.push('');
  lines.push('---');
  lines.push('');
  lines.push(
    `*Generated automatically by MedOrbits CI Summary Generator v${CONFIG.version}.*`
  );

  return lines.join('\n');
}

// ------------------------------------------------------------
// WRITE GITHUB STEP SUMMARY
// ------------------------------------------------------------

function writeGitHubSummary(report) {
  const summaryPath = ENV.GITHUB_STEP_SUMMARY;

  if (!summaryPath) {
    console.log(
      '[MedOrbits CI] GITHUB_STEP_SUMMARY is unavailable.'
    );

    return false;
  }

  fs.appendFileSync(
    summaryPath,
    `${report}\n`,
    'utf8'
  );

  console.log(
    '[MedOrbits CI] GitHub Actions summary generated.'
  );

  return true;
}

// ------------------------------------------------------------
// WRITE GITHUB OUTPUTS
// ------------------------------------------------------------

function writeGitHubOutputs(summary) {
  const outputPath = ENV.GITHUB_OUTPUT;

  if (!outputPath) {
    console.log(
      '[MedOrbits CI] GITHUB_OUTPUT is unavailable.'
    );

    return;
  }

  const outputs = [
    `ci_status=${summary.success ? 'success' : 'failure'}`,
    `ci_total=${summary.total}`,
    `ci_passed=${summary.passed}`,
    `ci_failed=${summary.failed}`,
    `ci_skipped=${summary.skipped}`,
    `ci_required_failed=${summary.requiredFailed.length}`
  ];

  fs.appendFileSync(
    outputPath,
    `${outputs.join('\n')}\n`,
    'utf8'
  );

  console.log(
    '[MedOrbits CI] GitHub Actions outputs generated.'
  );
}

// ------------------------------------------------------------
// CONSOLE REPORT
// ------------------------------------------------------------

function printConsoleReport(summary) {
  console.log('');
  console.log('================================================');
  console.log('          MEDORBITS CI SUMMARY');
  console.log('================================================');
  console.log(`Repository : ${GITHUB.repository}`);
  console.log(`Branch     : ${GITHUB.branch}`);
  console.log(`Node       : ${process.version}`);
  console.log('------------------------------------------------');
  console.log(`Total      : ${summary.total}`);
  console.log(`Passed     : ${summary.passed}`);
  console.log(`Failed     : ${summary.failed}`);
  console.log(`Skipped    : ${summary.skipped}`);
  console.log('------------------------------------------------');
  console.log(
    `Result     : ${summary.success ? 'PASSED' : 'FAILED'}`
  );
  console.log('================================================');
  console.log('');
}

// ------------------------------------------------------------
// MAIN EXECUTION
// ------------------------------------------------------------

function main() {
  console.log('');
  console.log('[MedOrbits CI] Starting summary generation...');
  console.log(`[MedOrbits CI] Version: ${CONFIG.version}`);

  try {
    const checks = collectChecks();

    const summary = calculateSummary(checks);

    const report = generateReport(checks, summary);

    writeGitHubSummary(report);

    writeGitHubOutputs(summary);

    printConsoleReport(summary);

    console.log(
      '[MedOrbits CI] Summary generation completed.'
    );

    if (!summary.success) {
      console.error(
        '[MedOrbits CI] Required validation checks failed.'
      );

      process.exitCode = 1;
      return;
    }

    console.log(
      '[MedOrbits CI] All required checks passed.'
    );

  } catch (error) {
    console.error(
      '[MedOrbits CI] Failed to generate CI report.'
    );

    console.error(error.stack || error.message);

    process.exitCode = 1;
  }
}

// ------------------------------------------------------------
// START
// ------------------------------------------------------------

main();
