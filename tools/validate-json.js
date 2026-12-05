
#!/usr/bin/env node
'use strict';

/**
 * MedOrbits -- Tracked JSON Validator
 * File: tools/validate-json.js
 *
 * Requirements:
 *   Node.js >= 22
 *   Git installed and available in PATH
 *
 * Usage:
 *   node tools/validate-json.js
 *   node tools/validate-json.js --all
 *   node tools/validate-json.js --staged
 *   node tools/validate-json.js --changed
 *   node tools/validate-json.js --strict
 *   node tools/validate-json.js --help
 *
 * Options:
 *   --all       Validate all JSON files, including untracked files.
 *   --staged    Validate staged JSON files only.
 *   --changed   Validate tracked JSON files changed in the worktree.
 *   --strict    Treat empty JSON files as invalid (default behavior).
 *   --help      Display usage information.
 *
 * Default:
 *   Validate all Git-tracked JSON files.
 *
 * Security:
 *   - Does not follow symbolic links.
 *   - Rejects paths outside the repository.
 *   - Does not modify JSON files.
 *   - Does not execute repository code.
 *   - Uses Git argument arrays (no shell interpolation).
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SCRIPT_DIR, '..');

const MAX_BUFFER = 50 * 1024 * 1024;

const EXIT = Object.freeze({
  SUCCESS: 0,
  VALIDATION_FAILED: 1,
  EXECUTION_ERROR: 2
});

function printHelp() {
  console.log(`
MedOrbits -- Tracked JSON Validator

Usage:
  node tools/validate-json.js [options]

Options:
  --all       Validate all JSON files, including untracked files.
  --staged    Validate staged JSON files only.
  --changed   Validate tracked JSON files changed in the worktree.
  --strict    Reject empty JSON files.
  --help      Show this help message.

Default:
  Validate all Git-tracked JSON files.

Examples:
  node tools/validate-json.js
  node tools/validate-json.js --staged
  node tools/validate-json.js --changed
  node tools/validate-json.js --all
`);
}

function runGit(args) {
  const result = spawnSync('git', args, {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: MAX_BUFFER,
    windowsHide: true,
    shell: false
  });

  if (result.error) {
    throw new Error(`Git execution failed: ${result.error.message}`);
  }

  if (result.signal) {
    throw new Error(`Git process terminated by signal: ${result.signal}`);
  }

  return result;
}

function assertGitRepository() {
  const result = runGit(['rev-parse', '--show-toplevel']);

  if (result.status !== 0) {
    throw new Error(
      result.stderr.trim() || 'Run this script inside a Git repository.'
    );
  }

  const gitRoot = path.resolve(result.stdout.trim());

  if (gitRoot !== ROOT) {
    throw new Error(
      `Repository root mismatch.\nExpected: ${ROOT}\nActual:   ${gitRoot}`
    );
  }
}

function parseGitPaths(output) {
  return [...new Set(
    output
      .split('\0')
      .filter(Boolean)
      .filter((file) => file.toLowerCase().endsWith('.json'))
  )].sort();
}

function getTrackedJsonFiles() {
  const result = runGit(['ls-files', '-z']);

  if (result.status !== 0) {
    throw new Error(
      result.stderr.trim() || 'Git could not list tracked files.'
    );
  }

  return parseGitPaths(result.stdout);
}

function getAllJsonFiles() {
  const result = runGit([
    'ls-files',
    '--cached',
    '--others',
    '--exclude-standard',
    '-z'
  ]);

  if (result.status !== 0) {
    throw new Error(
      result.stderr.trim() || 'Git could not list repository files.'
    );
  }

  return parseGitPaths(result.stdout);
}

function getStagedJsonFiles() {
  const result = runGit([
    'diff',
    '--cached',
    '--name-only',
    '--diff-filter=ACMR',
    '-z'
  ]);

  if (result.status !== 0) {
    throw new Error(
      result.stderr.trim() || 'Git could not list staged files.'
    );
  }

  return parseGitPaths(result.stdout);
}

function getChangedJsonFiles() {
  const result = runGit([
    'diff',
    'HEAD',
    '--name-only',
    '--diff-filter=ACMR',
    '-z'
  ]);

  if (result.status !== 0) {
    throw new Error(
      result.stderr.trim() ||
      'Git could not list changed files. Ensure HEAD exists.'
    );
  }

  return parseGitPaths(result.stdout);
}

function resolveSafePath(relativePath) {
  if (
    typeof relativePath !== 'string' ||
    relativePath.length === 0 ||
    path.isAbsolute(relativePath)
  ) {
    throw new Error('Invalid relative file path.');
  }

  const absolutePath = path.resolve(ROOT, relativePath);
  const relative = path.relative(ROOT, absolutePath);

  if (
    relative === '' ||
    relative === '..' ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative)
  ) {
    throw new Error('Path is outside the repository.');
  }

  return absolutePath;
}

function getJsonErrorLocation(contents, error) {
  const match = /position\s+(\d+)/i.exec(error.message);

  if (!match) {
    return null;
  }

  const position = Number(match[1]);

  if (!Number.isSafeInteger(position) || position < 0) {
    return null;
  }

  const prefix = contents.slice(0, position);
  const lines = prefix.split('\n');

  return {
    line: lines.length,
    column: lines[lines.length - 1].length + 1
  };
}

function validateFile(relativePath, options = {}) {
  let absolutePath;

  try {
    absolutePath = resolveSafePath(relativePath);
  } catch (error) {
    console.error(`FAIL ${relativePath}: ${error.message}`);
    return false;
  }

  let contents;

  try {
    const stat = fs.lstatSync(absolutePath);

    if (stat.isSymbolicLink() || !stat.isFile()) {
      console.error(
        `FAIL ${relativePath}: not a regular, non-symbolic-link file.`
      );
      return false;
    }

    contents = fs.readFileSync(absolutePath, 'utf8');
  } catch (error) {
    console.error(`FAIL ${relativePath}: ${error.message}`);
    return false;
  }

  const normalized = contents.replace(/^\uFEFF/, '');

  if (options.strict && normalized.trim().length === 0) {
    console.error(`FAIL ${relativePath}: file is empty.`);
    return false;
  }

  try {
    JSON.parse(normalized);
    console.log(`PASS ${relativePath}`);
    return true;
  } catch (error) {
    const location = getJsonErrorLocation(normalized, error);

    const position = location
      ? ` at line ${location.line}, column ${location.column}`
      : '';

    console.error(`FAIL ${relativePath}${position}`);
    console.error(`  ${error.message}`);

    return false;
  }
}

function parseArguments(args) {
  const options = {
    mode: 'tracked',
    strict: true,
    help: false
  };

  const modes = new Set();

  for (const argument of args) {
    switch (argument) {
      case '--help':
      case '-h':
        options.help = true;
        break;

      case '--all':
        modes.add('all');
        break;

      case '--staged':
        modes.add('staged');
        break;

      case '--changed':
        modes.add('changed');
        break;

      case '--strict':
        options.strict = true;
        break;

      default:
        throw new Error(`Unknown argument: ${argument}`);
    }
  }

  if (modes.size > 1) {
    throw new Error(
      'Choose only one file-selection option: --all, --staged, or --changed.'
    );
  }

  if (modes.size === 1) {
    options.mode = [...modes][0];
  }

  return options;
}

function getFiles(mode) {
  switch (mode) {
    case 'all':
      return getAllJsonFiles();

    case 'staged':
      return getStagedJsonFiles();

    case 'changed':
      return getChangedJsonFiles();

    case 'tracked':
    default:
      return getTrackedJsonFiles();
  }
}

function main() {
  let options;

  try {
    options = parseArguments(process.argv.slice(2));

    if (options.help) {
      printHelp();
      return EXIT.SUCCESS;
    }

    assertGitRepository();

    const files = getFiles(options.mode);

    console.log('MedOrbits JSON Validation');
    console.log(`Repository: ${ROOT}`);
    console.log(`Mode: ${options.mode}`);
    console.log(`Files found: ${files.length}`);
    console.log('');

    if (files.length === 0) {
      console.log('No matching JSON files found.');
      return EXIT.SUCCESS;
    }

    let passed = 0;
    let failed = 0;

    for (const file of files) {
      if (validateFile(file, options)) {
        passed += 1;
      } else {
        failed += 1;
      }
    }

    console.log('');
    console.log('JSON Validation Summary');
    console.log('-----------------------');
    console.log(`Total:  ${files.length}`);
    console.log(`Passed: ${passed}`);
    console.log(`Failed: ${failed}`);

    if (failed > 0) {
      console.error('\nJSON validation failed.');
      return EXIT.VALIDATION_FAILED;
    }

    console.log('\nAll JSON files are valid.');
    return EXIT.SUCCESS;

  } catch (error) {
    console.error(`ERROR: ${error.message}`);
    return EXIT.EXECUTION_ERROR;
  }
}

process.exitCode = main();
