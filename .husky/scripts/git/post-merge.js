/* =============================================================================
 * MEDORBITS GLOBAL
 * File: /.husky/scripts/git/post-merge.js
 * Version: 1.0.0
 *
 * Purpose:
 *   Post-merge repository verification and diagnostics.
 *
 * Runtime:
 *   Node.js >= 22
 *
 * Features:
 *   - Verify current Git HEAD.
 *   - Validate branch context.
 *   - Identify normal and squash merges.
 *   - Validate centralized JSON configurations.
 *   - Detect unresolved merge conflicts.
 *   - Collect commit statistics.
 *   - Inspect working-tree status.
 *
 * Security:
 *   - No shell interpolation.
 *   - No credential exposure.
 *   - No external network requests.
 *   - No Git history modification.
 *   - No automatic merge rollback.
 * ============================================================================= */

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';


/* =============================================================================
 * 01. CONSTANTS
 * ============================================================================= */

const SCRIPT_VERSION = '1.0.0';

const COMMAND_TIMEOUT = 10000;

const MAX_BUFFER = 1024 * 1024;

const EXIT_CODES = Object.freeze({
  SUCCESS: 0,
  VALIDATION_ERROR: 1,
  GIT_ERROR: 2
});

const CONFIG_FILES = Object.freeze([
  '.husky/config/branch-rules.json',
  '.husky/config/commit-rules.json',
  '.husky/config/hooks.json',
  '.husky/config/security-rules.json',
  '.husky/config/validation-rules.json'
]);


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
 * 06. ARGUMENT VALIDATION
 * ============================================================================= */

function validateCommitHash(commit) {
  if (!/^[a-f0-9]{40,64}$/i.test(commit)) {
    throw new Error('Invalid commit SHA format.');
  }

  return commit;
}

function validateBranchName(branch) {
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

function validateMergeType(mergeType) {
  const normalized = mergeType.toUpperCase();

  if (!['NORMAL', 'SQUASH', 'UNKNOWN'].includes(normalized)) {
    throw new Error('Unsupported merge type.');
  }

  return normalized;
}


/* =============================================================================
 * 07. CURRENT REPOSITORY CONTEXT
 * ============================================================================= */

function getCurrentBranch(repositoryRoot) {
  return executeGit(repositoryRoot, [
    'symbolic-ref',
    '--quiet',
    '--short',
    'HEAD'
  ]) || 'DETACHED-HEAD';
}

function getCurrentHead(repositoryRoot) {
  return executeGit(repositoryRoot, [
    'rev-parse',
    '--verify',
    'HEAD'
  ]);
}


/* =============================================================================
 * 08. COMMIT METADATA
 * ============================================================================= */

function getCommitMetadata(repositoryRoot, commit) {
  const output = executeGit(repositoryRoot, [
    'show',
    '-s',
    '--format=%H%n%s%n%aI',
    commit
  ]);

  const [hash, subject, authorDate] = output.split('\n');

  if (!hash || hash.toLowerCase() !== commit.toLowerCase()) {
    throw new Error('Merge commit verification failed.');
  }

  return {
    hash,
    subject: subject || 'Unavailable',
    authorDate: authorDate || 'Unavailable'
  };
}


/* =============================================================================
 * 09. MERGE CONFIGURATION VALIDATION
 * ============================================================================= */

function validateConfigurations(repositoryRoot) {
  const results = [];

  for (const relativePath of CONFIG_FILES) {
    const absolutePath = path.join(repositoryRoot, relativePath);

    try {
      const content = readFileSync(absolutePath, 'utf8');
      JSON.parse(content);

      results.push({
        file: relativePath,
        valid: true
      });
    } catch {
      results.push({
        file: relativePath,
        valid: false
      });
    }
  }

  return results;
}


/* =============================================================================
 * 10. MERGE STATISTICS
 * ============================================================================= */

function getMergeStatistics(repositoryRoot, commit) {
  const output = executeGit(repositoryRoot, [
    'show',
    '--format=',
    '--shortstat',
    commit
  ]);

  if (!output) {
    return {
      filesChanged: 0,
      insertions: 0,
      deletions: 0
    };
  }

  const files = output.match(/(\d+)\s+files?\s+changed/);
  const insertions = output.match(/(\d+)\s+insertions?\(\+\)/);
  const deletions = output.match(/(\d+)\s+deletions?\(-\)/);

  return {
    filesChanged: Number(files?.[1] || 0),
    insertions: Number(insertions?.[1] || 0),
    deletions: Number(deletions?.[1] || 0)
  };
}


/* =============================================================================
 * 11. CONFLICT DETECTION
 * ============================================================================= */

function getUnresolvedConflicts(repositoryRoot) {
  const output = executeGit(repositoryRoot, [
    'diff',
    '--name-only',
    '--diff-filter=U'
  ]);

  return output
    ? output.split('\n').filter(Boolean)
    : [];
}


/* =============================================================================
 * 12. WORKING TREE STATUS
 * ============================================================================= */

function getWorkingTreeStatus(repositoryRoot) {
  const output = executeGit(repositoryRoot, [
    'status',
    '--porcelain',
    '--untracked-files=no'
  ]);

  return {
    clean: output.length === 0,
    hasTrackedChanges: output.length > 0
  };
}


/* =============================================================================
 * 13. DIAGNOSTIC REPORT
 * ============================================================================= */

function reportDiagnostics(report) {
  const {
    branch,
    mergeType,
    commit,
    metadata,
    statistics,
    configurations,
    conflicts,
    workingTree
  } = report;

  log('============================================================');
  log('POST-MERGE REPOSITORY DIAGNOSTICS');
  log('============================================================');

  log(`Version: ${SCRIPT_VERSION}`);
  log(`Merge type: ${mergeType}`);
  log(`Branch: ${branch}`);
  log(`Commit: ${commit.slice(0, 12)}`);
  log(`Subject: ${metadata.subject}`);
  log(`Author date: ${metadata.authorDate}`);

  log('------------------------------------------------------------');

  log(`Files changed: ${statistics.filesChanged}`);
  log(`Insertions: ${statistics.insertions}`);
  log(`Deletions: ${statistics.deletions}`);

  log('------------------------------------------------------------');

  for (const configuration of configurations) {
    log(
      `${configuration.valid ? 'VALID' : 'INVALID'}: ${configuration.file}`
    );
  }

  log('------------------------------------------------------------');

  log(`Unresolved conflicts: ${conflicts.length}`);

  if (conflicts.length > 0) {
    for (const conflict of conflicts) {
      warn(`Unresolved conflict: ${conflict}`);
    }
  }

  log(
    `Tracked working tree: ${workingTree.clean ? 'CLEAN' : 'MODIFIED'}`
  );

  log('============================================================');
}


/* =============================================================================
 * 14. MAIN EXECUTION
 * ============================================================================= */

function main() {
  try {
    const args = parseArguments(process.argv.slice(2));

    if (!args.commit || !args.branch || !args['merge-type']) {
      throw new Error(
        'Required arguments: --commit, --branch and --merge-type.'
      );
    }

    const commit = validateCommitHash(args.commit);
    const suppliedBranch = validateBranchName(args.branch);
    const mergeType = validateMergeType(args['merge-type']);

    const repositoryRoot = resolveRepositoryRoot();

    const currentHead = getCurrentHead(repositoryRoot);

    if (currentHead.toLowerCase() !== commit.toLowerCase()) {
      throw new Error('Supplied commit does not match current HEAD.');
    }

    const currentBranch = getCurrentBranch(repositoryRoot);

    if (currentBranch !== suppliedBranch) {
      throw new Error('Supplied branch does not match current Git branch.');
    }

    const metadata = getCommitMetadata(repositoryRoot, commit);

    const statistics = getMergeStatistics(repositoryRoot, commit);

    const configurations = validateConfigurations(repositoryRoot);

    const conflicts = getUnresolvedConflicts(repositoryRoot);

    const workingTree = getWorkingTreeStatus(repositoryRoot);

    reportDiagnostics({
      branch: currentBranch,
      mergeType,
      commit,
      metadata,
      statistics,
      configurations,
      conflicts,
      workingTree
    });

    const invalidConfigurations = configurations.filter(
      (configuration) => !configuration.valid
    );

    if (invalidConfigurations.length > 0) {
      warn('One or more repository configurations are invalid.');
    }

    if (conflicts.length > 0) {
      warn('Unresolved merge conflicts require manual attention.');
    }

    log('Post-merge diagnostics completed.');

    // A post-merge hook runs after Git has completed the merge.
    // Diagnostics must not attempt to roll back that operation.
    process.exitCode = EXIT_CODES.SUCCESS;

  } catch (error) {
    fail(
      error.message || 'Post-merge diagnostics failed.',
      EXIT_CODES.GIT_ERROR
    );
  }
}


/* =============================================================================
 * 15. ENTRY POINT
 * ============================================================================= */

main();

/* =============================================================================
 * END OF MEDORBITS POST-MERGE DIAGNOSTICS
 * ============================================================================= */
