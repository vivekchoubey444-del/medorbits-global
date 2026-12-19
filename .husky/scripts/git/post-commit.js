/* =============================================================================
 * MEDORBITS GLOBAL
 * File: /.husky/scripts/git/post-commit.js
 * Version: 1.0.0
 *
 * Purpose:
 *   Post-commit verification and repository diagnostics.
 *
 * Runtime:
 *   Node.js >= 22
 *
 * Features:
 *   - Verify commit SHA.
 *   - Validate branch context.
 *   - Read commit metadata.
 *   - Collect commit statistics.
 *   - Inspect working-tree state.
 *   - Provide safe diagnostic output.
 *
 * Security:
 *   - No shell interpolation.
 *   - No credential exposure.
 *   - No Git history modification.
 *   - No external network requests.
 * ============================================================================= */

import {
  execFileSync
} from 'node:child_process';

import {
  existsSync
} from 'node:fs';

import path from 'node:path';
import process from 'node:process';


/* =============================================================================
 * 01. CONSTANTS
 * ============================================================================= */

const SCRIPT_VERSION = '1.0.0';

const DEFAULT_TIMEOUT = 10000;

const MAX_BUFFER = 1024 * 1024;

const EXIT_CODES = Object.freeze({
  SUCCESS: 0,
  INVALID_ARGUMENTS: 1,
  GIT_ERROR: 2,
  INVALID_COMMIT: 3
});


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
  const result = {};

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

    result[key] = value;
    index += 1;
  }

  return result;
}


/* =============================================================================
 * 04. SAFE GIT EXECUTION
 * ============================================================================= */

function git(repositoryRoot, args) {
  try {
    return execFileSync('git', args, {
      cwd: repositoryRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: DEFAULT_TIMEOUT,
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
  return execFileSync(
    'git',
    ['rev-parse', '--show-toplevel'],
    {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: DEFAULT_TIMEOUT,
      windowsHide: true
    }
  ).trim();
}


/* =============================================================================
 * 06. INPUT VALIDATION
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


/* =============================================================================
 * 07. COMMIT METADATA
 * ============================================================================= */

function getCommitMetadata(repositoryRoot, commit) {
  const metadata = git(repositoryRoot, [
    'show',
    '-s',
    '--format=%H%n%s%n%aI',
    commit
  ]);

  const [
    hash,
    subject,
    authorDate
  ] = metadata.split('\n');

  if (!hash || hash.toLowerCase() !== commit.toLowerCase()) {
    throw new Error('Commit object verification failed.');
  }

  return {
    hash,
    subject: subject || 'Unavailable',
    authorDate: authorDate || 'Unavailable'
  };
}


/* =============================================================================
 * 08. COMMIT STATISTICS
 * ============================================================================= */

function getCommitStatistics(repositoryRoot, commit) {
  const output = git(repositoryRoot, [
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
 * 09. WORKING TREE STATUS
 * ============================================================================= */

function getWorkingTreeStatus(repositoryRoot) {
  const status = git(repositoryRoot, [
    'status',
    '--porcelain',
    '--untracked-files=no'
  ]);

  return {
    clean: status.length === 0,
    hasTrackedChanges: status.length > 0
  };
}


/* =============================================================================
 * 10. DIAGNOSTIC REPORT
 * ============================================================================= */

function reportDiagnostics({
  branch,
  commit,
  metadata,
  statistics,
  workingTree
}) {
  log('============================================================');
  log('POST-COMMIT DIAGNOSTICS');
  log('============================================================');

  log(`Version: ${SCRIPT_VERSION}`);
  log(`Branch: ${branch}`);
  log(`Commit: ${commit.slice(0, 12)}`);
  log(`Subject: ${metadata.subject}`);
  log(`Author date: ${metadata.authorDate}`);

  log('------------------------------------------------------------');

  log(`Files changed: ${statistics.filesChanged}`);
  log(`Insertions: ${statistics.insertions}`);
  log(`Deletions: ${statistics.deletions}`);

  log('------------------------------------------------------------');

  log(
    `Tracked working tree: ${
      workingTree.clean ? 'CLEAN' : 'MODIFIED'
    }`
  );

  log('============================================================');
}


/* =============================================================================
 * 11. MAIN
 * ============================================================================= */

function main() {
  try {
    const args = parseArguments(process.argv.slice(2));

    if (!args.commit || !args.branch) {
      throw new Error(
        'Required arguments: --commit <sha> --branch <name>'
      );
    }

    const commit = validateCommitHash(args.commit);
    const branch = validateBranchName(args.branch);

    const repositoryRoot = resolveRepositoryRoot();

    if (!existsSync(path.join(repositoryRoot, '.git'))) {
      const gitDirectory = git(repositoryRoot, [
        'rev-parse',
        '--git-dir'
      ]);

      if (!gitDirectory) {
        throw new Error('Git repository verification failed.');
      }
    }

    const currentHead = git(repositoryRoot, [
      'rev-parse',
      '--verify',
      'HEAD'
    ]);

    if (currentHead.toLowerCase() !== commit.toLowerCase()) {
      throw new Error('Supplied commit does not match current HEAD.');
    }

    const metadata = getCommitMetadata(repositoryRoot, commit);

    const statistics = getCommitStatistics(
      repositoryRoot,
      commit
    );

    const workingTree = getWorkingTreeStatus(repositoryRoot);

    reportDiagnostics({
      branch,
      commit,
      metadata,
      statistics,
      workingTree
    });

    log('Post-commit diagnostics completed successfully.');

    process.exitCode = EXIT_CODES.SUCCESS;

  } catch (error) {
    fail(
      error.message || 'Post-commit diagnostics failed.',
      EXIT_CODES.GIT_ERROR
    );
  }
}


/* =============================================================================
 * 12. ENTRY POINT
 * ============================================================================= */

main();

/* =============================================================================
 * END OF MEDORBITS POST-COMMIT DIAGNOSTICS
 * ============================================================================= */
