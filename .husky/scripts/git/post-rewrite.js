/* =============================================================================
 * MEDORBITS GLOBAL
 * File: /.husky/scripts/git/post-rewrite.js
 * Version: 1.0.0
 *
 * Purpose:
 *   Post-rewrite Git history diagnostics.
 *
 * Runtime:
 *   Node.js >= 22
 *
 * Features:
 *   - Process Git post-rewrite standard input.
 *   - Validate old/new commit SHA mappings.
 *   - Identify rewrite operation.
 *   - Detect duplicate and malformed mappings.
 *   - Verify rewritten commits exist.
 *   - Report current branch and HEAD.
 *   - Optional structured JSON report.
 *
 * Security:
 *   - No shell interpolation.
 *   - No Git history modification.
 *   - No external network requests.
 *   - No credential output.
 * ============================================================================= */

import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';


/* =============================================================================
 * 01. CONSTANTS
 * ============================================================================= */

const SCRIPT_VERSION = '1.0.0';

const COMMAND_TIMEOUT = 10000;

const MAX_BUFFER = 1024 * 1024;

const MAX_INPUT_BYTES = 5 * 1024 * 1024;

const EXIT_CODES = Object.freeze({
  SUCCESS: 0,
  VALIDATION_ERROR: 1,
  GIT_ERROR: 2
});

const SHA_PATTERN = /^[a-f0-9]{40,64}$/i;


/* =============================================================================
 * 02. OUTPUT HELPERS
 * ============================================================================= */

function log(message) {
  process.stdout.write(`[MEDORBITS] ${message}\n`);
}

function warn(message) {
  process.stderr.write(`[MEDORBITS WARNING] ${message}\n`);
}

function fail(message, code = EXIT_CODES.GIT_ERROR) {
  process.stderr.write(`[MEDORBITS ERROR] ${message}\n`);
  process.exitCode = code;
}


/* =============================================================================
 * 03. ARGUMENT PARSER
 * ============================================================================= */

function parseArguments(argv) {
  const args = {};

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];

    if (!argument.startsWith('--')) {
      continue;
    }

    const key = argument.slice(2);
    const value = argv[index + 1];

    if (!value || value.startsWith('--')) {
      throw new Error(`Missing value for argument: ${argument}`);
    }

    args[key] = value;
    index += 1;
  }

  return args;
}


/* =============================================================================
 * 04. SAFE GIT EXECUTION
 * ============================================================================= */

function executeGit(repositoryRoot, args) {
  try {
    return execFileSync('git', args, {
      cwd: repositoryRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: COMMAND_TIMEOUT,
      maxBuffer: MAX_BUFFER,
      windowsHide: true
    }).trim();
  } catch {
    throw new Error(`Git operation failed: ${args[0]}`);
  }
}


/* =============================================================================
 * 05. REPOSITORY DISCOVERY
 * ============================================================================= */

function resolveRepositoryRoot() {
  try {
    return execFileSync(
      'git',
      ['rev-parse', '--show-toplevel'],
      {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: COMMAND_TIMEOUT,
        windowsHide: true
      }
    ).trim();
  } catch {
    throw new Error('Unable to resolve Git repository root.');
  }
}


/* =============================================================================
 * 06. INPUT VALIDATION
 * ============================================================================= */

function validateOperation(operation) {
  const allowed = new Set([
    'amend',
    'rebase',
    'filter-branch',
    'unknown'
  ]);

  if (!allowed.has(operation)) {
    throw new Error('Unsupported Git rewrite operation.');
  }

  return operation;
}

function validateBranch(branch) {
  if (
    typeof branch !== 'string' ||
    branch.length === 0 ||
    branch.length > 255 ||
    /[\r\n\0]/.test(branch)
  ) {
    throw new Error('Invalid branch name.');
  }

  return branch;
}


/* =============================================================================
 * 07. READ STANDARD INPUT
 * ============================================================================= */

function readStandardInput() {
  const chunks = [];
  let totalBytes = 0;

  try {
    while (true) {
      const buffer = Buffer.alloc(64 * 1024);
      const bytesRead = process.stdin.read(buffer.length);

      if (bytesRead === null) {
        break;
      }

      const chunk = Buffer.isBuffer(bytesRead)
        ? bytesRead
        : Buffer.from(bytesRead);

      totalBytes += chunk.length;

      if (totalBytes > MAX_INPUT_BYTES) {
        throw new Error('Rewrite input exceeds the maximum allowed size.');
      }

      chunks.push(chunk);
    }
  } catch (error) {
    if (error.message.includes('maximum allowed size')) {
      throw error;
    }

    throw new Error('Unable to read Git rewrite input.');
  }

  return Buffer.concat(chunks).toString('utf8');
}


/* =============================================================================
 * 08. PARSE REWRITE MAPPINGS
 * ============================================================================= */

function parseMappings(input) {
  const lines = input
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const mappings = [];
  const seenOldHashes = new Set();

  for (let index = 0; index < lines.length; index += 1) {
    const parts = lines[index].split(/\s+/);

    if (parts.length !== 2) {
      throw new Error(
        `Malformed rewrite mapping at input line ${index + 1}.`
      );
    }

    const [oldHash, newHash] = parts;

    if (!SHA_PATTERN.test(oldHash) || !SHA_PATTERN.test(newHash)) {
      throw new Error(
        `Invalid commit SHA at input line ${index + 1}.`
      );
    }

    const normalizedOld = oldHash.toLowerCase();
    const normalizedNew = newHash.toLowerCase();

    if (seenOldHashes.has(normalizedOld)) {
      throw new Error(
        `Duplicate old commit mapping at input line ${index + 1}.`
      );
    }

    seenOldHashes.add(normalizedOld);

    mappings.push({
      oldHash: normalizedOld,
      newHash: normalizedNew,
      unchanged: normalizedOld === normalizedNew
    });
  }

  return mappings;
}


/* =============================================================================
 * 09. VERIFY REWRITTEN COMMITS
 * ============================================================================= */

function verifyRewrittenCommits(repositoryRoot, mappings) {
  return mappings.map((mapping) => {
    try {
      executeGit(repositoryRoot, [
        'cat-file',
        '-e',
        `${mapping.newHash}^{commit}`
      ]);

      return {
        ...mapping,
        newCommitExists: true
      };
    } catch {
      return {
        ...mapping,
        newCommitExists: false
      };
    }
  });
}


/* =============================================================================
 * 10. REPOSITORY CONTEXT
 * ============================================================================= */

function getCurrentHead(repositoryRoot) {
  return executeGit(repositoryRoot, [
    'rev-parse',
    '--verify',
    'HEAD'
  ]);
}

function getCurrentBranch(repositoryRoot) {
  try {
    return executeGit(repositoryRoot, [
      'symbolic-ref',
      '--quiet',
      '--short',
      'HEAD'
    ]);
  } catch {
    return 'DETACHED-HEAD';
  }
}


/* =============================================================================
 * 11. BUILD REPORT
 * ============================================================================= */

function buildReport({
  operation,
  branch,
  head,
  mappings
}) {
  const changedMappings = mappings.filter(
    (mapping) => !mapping.unchanged
  );

  const missingCommits = mappings.filter(
    (mapping) => !mapping.newCommitExists
  );

  return {
    version: SCRIPT_VERSION,
    event: 'post-rewrite',
    operation,
    branch,
    head,
    timestamp: new Date().toISOString(),

    summary: {
      totalMappings: mappings.length,
      changedMappings: changedMappings.length,
      unchangedMappings: mappings.length - changedMappings.length,
      missingNewCommits: missingCommits.length
    },

    mappings: mappings.map((mapping) => ({
      oldHash: mapping.oldHash,
      newHash: mapping.newHash,
      unchanged: mapping.unchanged,
      newCommitExists: mapping.newCommitExists
    }))
  };
}


/* =============================================================================
 * 12. OPTIONAL JSON REPORT
 * ============================================================================= */

function writeJsonReport(repositoryRoot, report, outputPath) {
  if (!outputPath) {
    return;
  }

  const resolvedPath = path.resolve(repositoryRoot, outputPath);
  const relativePath = path.relative(repositoryRoot, resolvedPath);

  if (
    relativePath === '..' ||
    relativePath.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relativePath)
  ) {
    throw new Error('Report output must remain inside the repository.');
  }

  mkdirSync(path.dirname(resolvedPath), {
    recursive: true
  });

  appendFileSync(
    resolvedPath,
    `${JSON.stringify(report)}\n`,
    {
      encoding: 'utf8',
      mode: 0o600
    }
  );
}


/* =============================================================================
 * 13. REPORT OUTPUT
 * ============================================================================= */

function printReport(report) {
  log('============================================================');
  log('POST-REWRITE DIAGNOSTICS');
  log('============================================================');

  log(`Version: ${report.version}`);
  log(`Operation: ${report.operation}`);
  log(`Branch: ${report.branch}`);
  log(`HEAD: ${report.head.slice(0, 12)}`);

  log('------------------------------------------------------------');

  log(`Total mappings: ${report.summary.totalMappings}`);
  log(`Changed mappings: ${report.summary.changedMappings}`);
  log(`Unchanged mappings: ${report.summary.unchangedMappings}`);
  log(`Missing rewritten commits: ${report.summary.missingNewCommits}`);

  log('------------------------------------------------------------');

  for (const mapping of report.mappings) {
    log(
      `${mapping.oldHash.slice(0, 12)} -> ` +
      `${mapping.newHash.slice(0, 12)} ` +
      `[${mapping.newCommitExists ? 'VERIFIED' : 'MISSING'}]`
    );
  }

  log('============================================================');
}


/* =============================================================================
 * 14. MAIN EXECUTION
 * ============================================================================= */

function main() {
  try {
    const args = parseArguments(process.argv.slice(2));

    if (!args.operation || !args.branch) {
      throw new Error(
        'Required arguments: --operation and --branch.'
      );
    }

    const operation = validateOperation(args.operation);
    const suppliedBranch = validateBranch(args.branch);

    const repositoryRoot = resolveRepositoryRoot();

    const currentBranch = getCurrentBranch(repositoryRoot);

    if (currentBranch !== suppliedBranch) {
      throw new Error(
        'Supplied branch does not match current Git branch.'
      );
    }

    const head = getCurrentHead(repositoryRoot);

    const input = readStandardInput();

    const mappings = parseMappings(input);

    const verifiedMappings = verifyRewrittenCommits(
      repositoryRoot,
      mappings
    );

    const report = buildReport({
      operation,
      branch: currentBranch,
      head,
      mappings: verifiedMappings
    });

    printReport(report);

    writeJsonReport(
      repositoryRoot,
      report,
      args['report-file']
    );

    if (report.summary.missingNewCommits > 0) {
      warn('Some rewritten commits could not be verified.');
    }

    log('Post-rewrite diagnostics completed.');

    process.exitCode = EXIT_CODES.SUCCESS;

  } catch (error) {
    fail(
      error.message || 'Post-rewrite diagnostics failed.',
      EXIT_CODES.GIT_ERROR
    );
  }
}


/* =============================================================================
 * 15. ENTRY POINT
 * ============================================================================= */

main();

/* =============================================================================
 * END OF MEDORBITS POST-REWRITE DIAGNOSTICS
 * ============================================================================= */
