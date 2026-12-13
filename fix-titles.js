#!/usr/bin/env node

/**
 * =============================================================================
 * MEDORBITS -- SAFE TEST TITLE QUOTE MIGRATION
 * File: /fix-titles.js
 * Version: 4.0.0
 *
 * Runtime:
 *   Node.js >= 22.13.0
 *   ES Modules
 *
 * PURPOSE:
 *   Convert eligible single-quoted test titles to double-quoted titles.
 *
 * SUPPORTED:
 *   it('loads homepage', () => {});
 *   test('validates input', function () {});
 *   describe('API routes', () => {});
 *
 * COMMANDS:
 *   node fix-titles.js
 *   node fix-titles.js --check
 *   node fix-titles.js --write
 *   node fix-titles.js --write --root ./tests
 *   node fix-titles.js --verbose
 *
 * SAFETY:
 *   - Dry-run by default.
 *   - Explicit --write required.
 *   - No dependency installation.
 *   - No network operations.
 *   - No symbolic-link traversal.
 *   - No overwrite of existing backups.
 *   - Same-directory temporary files.
 *   - Original content and file identity checked before replacement.
 *   - Original permission bits preserved.
 *   - No automatic line-ending normalization.
 *
 * LIMITATION:
 *   This is a conservative lexical migration, not a full AST codemod.
 * =============================================================================
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

// =============================================================================
// 01. CONSTANTS
// =============================================================================

const SCRIPT_DIRECTORY = path.dirname(fileURLToPath(import.meta.url));

const SKIP_DIRS = new Set([
  '.git',
  '.hg',
  '.svn',
  'node_modules',
  'coverage',
  'dist',
  'build',
  'vendor',
  '.next',
  '.nuxt',
  '.output',
  '.cache',
  'tmp',
  'temp',
  '.generator-backups',
  'repository-reports',
]);

const TEST_FILE = /\.(?:test|spec)\.[cm]?[jt]sx?$/i;

const options = {
  root: process.cwd(),
  write: false,
  check: false,
  verbose: false,
  help: false,
};

const stats = {
  scanned: 0,
  matched: 0,
  changedFiles: 0,
  changedTitles: 0,
  skippedTitles: 0,
  skippedFiles: 0,
  backupsCreated: 0,
  errors: 0,
};

// =============================================================================
// 02. LOGGING
// =============================================================================

function log(message) {
  console.log(`[fix-titles] ${message}`);
}

function warn(message) {
  console.warn(`[fix-titles] WARNING: ${message}`);
}

function reportError(message) {
  console.error(`[fix-titles] ERROR: ${message}`);
  stats.errors++;
}

// =============================================================================
// 03. CLI
// =============================================================================

function showHelp() {
  console.log(`
MedOrbits Safe Test Title Quote Migration

Usage:
  node fix-titles.js [options]

Options:
  --root PATH   Root directory to scan.
  --write       Apply changes. Default is dry-run.
  --check       Exit nonzero if eligible titles remain.
  --verbose     Show additional scanning information.
  --help, -h    Show help.

Examples:
  node fix-titles.js
  node fix-titles.js --check
  node fix-titles.js --write
  node fix-titles.js --write --root ./tests

Safety:
  - No source modifications without --write.
  - Existing backups are never overwritten.
  - Symbolic links are skipped.
  - Dependency and generated directories are skipped.
  - Mixed and unsupported line endings are rejected.
`);
}

function parseArgs(argv) {
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];

    switch (arg) {
      case '--root': {
        const value = argv[++i];

        if (!value || value.startsWith('--')) {
          throw new Error('--root requires a directory path.');
        }

        options.root = path.resolve(value);
        break;
      }

      case '--write':
        options.write = true;
        break;

      case '--check':
        options.check = true;
        break;

      case '--verbose':
        options.verbose = true;
        break;

      case '--help':
      case '-h':
        options.help = true;
        break;

      default:
        throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (options.write && options.check) {
    throw new Error('--write and --check cannot be combined.');
  }
}

// =============================================================================
// 04. PATH VALIDATION
// =============================================================================

function isInsideRoot(root, candidate) {
  const relative = path.relative(root, candidate);

  return (
    relative === '' ||
    (
      relative !== '..' &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative)
    )
  );
}

function validateRoot(root) {
  const rootStat = fs.lstatSync(root);

  if (rootStat.isSymbolicLink()) {
    throw new Error('Root cannot be a symbolic link.');
  }

  if (!rootStat.isDirectory()) {
    throw new Error('Selected root is not a directory.');
  }

  return fs.realpathSync(root);
}

function isTestFile(filename) {
  return TEST_FILE.test(filename);
}

// =============================================================================
// 05. LINE ENDING VALIDATION
// =============================================================================

function detectLineEnding(content) {
  const hasCRLF = content.includes('\r\n');
  const withoutCRLF = content.replace(/\r\n/g, '');

  if (withoutCRLF.includes('\r')) {
    return {
      safe: false,
      reason: 'Standalone CR line endings are unsupported.',
    };
  }

  const hasLF = withoutCRLF.includes('\n');

  if (hasCRLF && hasLF) {
    return {
      safe: false,
      reason: 'Mixed LF and CRLF line endings.',
    };
  }

  return {
    safe: true,
    newline: hasCRLF ? '\r\n' : '\n',
  };
}

// =============================================================================
// 06. STRING CONVERSION
// =============================================================================

/**
 * Convert the contents of a single-quoted JavaScript string
 * to equivalent double-quoted string contents.
 *
 * Existing escape sequences are preserved unless the
 * single-quote escape becomes unnecessary.
 */
function convertTitle(title) {
  let output = '';

  for (let i = 0; i < title.length; i++) {
    const char = title[i];

    if (char === '"') {
      output += '\\"';
      continue;
    }

    if (char !== '\\') {
      output += char;
      continue;
    }

    const next = title[i + 1];

    if (next === undefined) {
      return null;
    }

    if (next === "'") {
      output += "'";
      i++;
      continue;
    }

    output += char + next;
    i++;
  }

  return output;
}

// =============================================================================
// 07. CANDIDATE DETECTION
// =============================================================================

const TITLE_PATTERN =
  /^(\s*(?:it|test|describe)(?:\.\w+)?\s*\(\s*)'((?:\\.|[^'\\])*)'(\s*,.*)$/;

function isPotentialTitleLine(line) {
  return TITLE_PATTERN.test(line);
}

// =============================================================================
// 08. CONSERVATIVE LEXICAL SCANNER
// =============================================================================

/**
 * Identify lines that must not be modified.
 *
 * This scanner intentionally skips ambiguous multiline constructs,
 * including template literals and multiline string continuations.
 *
 * It is not a complete JavaScript parser.
 */
function findUnsafeLines(lines) {
  const unsafe = new Set();

  let inBlockComment = false;
  let inTemplate = false;
  let inContinuation = false;

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const line = lines[lineIndex];

    let i = 0;

    let unsafeLine =
      inBlockComment ||
      inTemplate ||
      inContinuation;

    while (i < line.length) {
      if (inBlockComment) {
        const end = line.indexOf('*/', i);

        if (end === -1) {
          break;
        }

        inBlockComment = false;
        i = end + 2;
        continue;
      }

      if (inTemplate) {
        if (line[i] === '\\') {
          i += 2;
          continue;
        }

        if (line[i] === '`') {
          inTemplate = false;
          i++;
          continue;
        }

        break;
      }

      if (inContinuation) {
        if (line[i] === '\\') {
          i += 2;
          continue;
        }

        inContinuation = false;
        break;
      }

      if (line[i] === '/' && line[i + 1] === '/') {
        break;
      }

      if (line[i] === '/' && line[i + 1] === '*') {
        inBlockComment = true;
        i += 2;
        continue;
      }

      if (line[i] === '`') {
        inTemplate = true;
        unsafeLine = true;
        break;
      }

      if (line[i] === '"' || line[i] === "'") {
        const quote = line[i];

        i++;

        let closed = false;

        while (i < line.length) {
          if (line[i] === '\\') {
            i += 2;
            continue;
          }

          if (line[i] === quote) {
            i++;
            closed = true;
            break;
          }

          i++;
        }

        if (!closed && line.endsWith('\\')) {
          inContinuation = true;
          unsafeLine = true;
        }

        continue;
      }

      i++;
    }

    if (unsafeLine) {
      unsafe.add(lineIndex);
    }
  }

  return unsafe;
}

// =============================================================================
// 09. LINE TRANSFORMATION
// =============================================================================

function transformLine(line, unsafe) {
  if (!TITLE_PATTERN.test(line)) {
    return {
      line,
      changed: false,
      skipped: false,
    };
  }

  if (unsafe) {
    return {
      line,
      changed: false,
      skipped: true,
    };
  }

  const match = line.match(TITLE_PATTERN);

  if (!match) {
    return {
      line,
      changed: false,
      skipped: false,
    };
  }

  const converted = convertTitle(match[2]);

  if (converted === null) {
    return {
      line,
      changed: false,
      skipped: true,
    };
  }

  const updated = `${match[1]}"${converted}"${match[3]}`;

  return {
    line: updated,
    changed: updated !== line,
    skipped: false,
  };
}

// =============================================================================
// 10. CONTENT TRANSFORMATION
// =============================================================================

function transformContent(content) {
  const ending = detectLineEnding(content);

  if (!ending.safe) {
    return {
      safe: false,
      reason: ending.reason,
      content,
      changedTitles: 0,
      skippedTitles: 0,
    };
  }

  const newline = ending.newline;
  const lines = content.split(newline);

  const unsafeLines = findUnsafeLines(lines);

  let changedTitles = 0;
  let skippedTitles = 0;

  const updatedLines = lines.map((line, index) => {
    const result = transformLine(
      line,
      unsafeLines.has(index),
    );

    if (result.changed) {
      changedTitles++;
    }

    if (result.skipped) {
      skippedTitles++;
    }

    return result.line;
  });

  return {
    safe: true,
    content: updatedLines.join(newline),
    changedTitles,
    skippedTitles,
  };
}

// =============================================================================
// 11. BACKUP CREATION
// =============================================================================

function createBackup(file, content) {
  const backupPath = `${file}.bak`;

  let descriptor;
  let created = false;

  try {
    descriptor = fs.openSync(backupPath, 'wx', 0o600);
    created = true;

    fs.writeFileSync(descriptor, content, 'utf8');
    fs.fsyncSync(descriptor);

    fs.closeSync(descriptor);
    descriptor = undefined;

    stats.backupsCreated++;

    return backupPath;
  } catch (err) {
    if (descriptor !== undefined) {
      try {
        fs.closeSync(descriptor);
      } catch {
        // Preserve the original error.
      }
    }

    if (created) {
      try {
        fs.unlinkSync(backupPath);
      } catch (cleanupError) {
        warn(
          `Incomplete backup could not be removed: ${cleanupError.message}`,
        );
      }
    }

    throw err;
  }
}

// =============================================================================
// 12. ATOMIC FILE REPLACEMENT
// =============================================================================

function atomicWrite(file, content, originalBuffer, originalStat) {
  const directory = path.dirname(file);
  const basename = path.basename(file);

  const temporaryPath = path.join(
    directory,
    `.${basename}.${process.pid}.` +
      `${crypto.randomBytes(8).toString('hex')}.tmp`,
  );

  let descriptor;

  try {
    descriptor = fs.openSync(temporaryPath, 'wx', 0o600);

    fs.writeFileSync(descriptor, content, 'utf8');

    fs.fchmodSync(
      descriptor,
      originalStat.mode & 0o7777,
    );

    fs.fsyncSync(descriptor);

    fs.closeSync(descriptor);
    descriptor = undefined;

    const currentStat = fs.lstatSync(file);

    if (
      !currentStat.isFile() ||
      currentStat.isSymbolicLink()
    ) {
      throw new Error('Source is no longer a regular file.');
    }

    if (
      currentStat.dev !== originalStat.dev ||
      currentStat.ino !== originalStat.ino
    ) {
      throw new Error('Source file identity changed.');
    }

    const currentBuffer = fs.readFileSync(file);

    if (!currentBuffer.equals(originalBuffer)) {
      throw new Error('Source content changed during processing.');
    }

    fs.renameSync(temporaryPath, file);
  } finally {
    if (descriptor !== undefined) {
      try {
        fs.closeSync(descriptor);
      } catch {
        // Preserve the original error.
      }
    }

    try {
      if (fs.existsSync(temporaryPath)) {
        fs.unlinkSync(temporaryPath);
      }
    } catch (err) {
      warn(`Temporary file cleanup failed: ${err.message}`);
    }
  }
}

// =============================================================================
// 13. FILE PROCESSING
// =============================================================================

function processFile(file, root) {
  stats.scanned++;

  let originalBuffer;
  let original;
  let originalStat;

  try {
    originalStat = fs.lstatSync(file);

    if (
      !originalStat.isFile() ||
      originalStat.isSymbolicLink()
    ) {
      stats.skippedFiles++;
      return;
    }

    const realFile = fs.realpathSync(file);

    if (!isInsideRoot(root, realFile)) {
      warn(`File outside root skipped: ${file}`);
      stats.skippedFiles++;
      return;
    }

    originalBuffer = fs.readFileSync(file);
    original = originalBuffer.toString('utf8');

    if (!Buffer.from(original, 'utf8').equals(originalBuffer)) {
      warn(`Invalid UTF-8 file skipped: ${file}`);
      stats.skippedFiles++;
      return;
    }
  } catch (err) {
    reportError(`Could not read ${file}: ${err.message}`);
    return;
  }

  const result = transformContent(original);

  stats.skippedTitles += result.skippedTitles;

  if (!result.safe) {
    warn(`${file}: ${result.reason}`);
    stats.skippedFiles++;
    return;
  }

  if (result.changedTitles === 0) {
    if (options.verbose) {
      log(`No eligible titles: ${path.relative(root, file)}`);
    }

    return;
  }

  stats.matched += result.changedTitles;

  if (!options.write) {
    log(
      `${options.check ? 'CHECK' : 'DRY RUN'} ` +
        `${path.relative(root, file)}: ` +
        `${result.changedTitles} title(s) would change`,
    );

    stats.changedTitles += result.changedTitles;
    return;
  }

  let backupPath;

  try {
    backupPath = createBackup(file, original);

    atomicWrite(
      file,
      result.content,
      originalBuffer,
      originalStat,
    );

    stats.changedFiles++;
    stats.changedTitles += result.changedTitles;

    log(
      `UPDATED ${path.relative(root, file)}: ` +
        `${result.changedTitles} title(s); ` +
        `backup: ${path.basename(backupPath)}`,
    );
  } catch (err) {
    reportError(
      `Could not update ${file}: ${err.message}` +
        (backupPath ? `; original backup: ${backupPath}` : ''),
    );
  }
}

// =============================================================================
// 14. DIRECTORY WALKER
// =============================================================================

function walk(directory, root) {
  let entries;

  try {
    entries = fs.readdirSync(directory, {
      withFileTypes: true,
    });
  } catch (err) {
    reportError(`Cannot scan ${directory}: ${err.message}`);
    return;
  }

  for (const entry of entries) {
    const target = path.join(directory, entry.name);

    if (entry.isSymbolicLink()) {
      if (options.verbose) {
        log(`Skipping symbolic link: ${target}`);
      }

      stats.skippedFiles++;
      continue;
    }

    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) {
        if (options.verbose) {
          log(`Skipping directory: ${target}`);
        }

        continue;
      }

      if (!isInsideRoot(root, target)) {
        warn(`Directory outside root skipped: ${target}`);
        stats.skippedFiles++;
        continue;
      }

      walk(target, root);
      continue;
    }

    if (entry.isFile() && isTestFile(entry.name)) {
      processFile(target, root);
    }
  }
}

// =============================================================================
// 15. SUMMARY
// =============================================================================

function printSummary() {
  console.log('\n--- Migration Summary ---');

  console.log(`Test files scanned: ${stats.scanned}`);
  console.log(`Eligible titles: ${stats.matched}`);
  console.log(`Files updated: ${stats.changedFiles}`);
  console.log(`Titles updated: ${stats.changedTitles}`);
  console.log(`Titles skipped: ${stats.skippedTitles}`);
  console.log(`Files skipped: ${stats.skippedFiles}`);
  console.log(`Backups created: ${stats.backupsCreated}`);
  console.log(`Errors: ${stats.errors}`);

  if (options.check) {
    if (stats.matched > 0) {
      console.log('\nCHECK FAILED: eligible titles remain.');
    } else if (
      stats.skippedTitles > 0 ||
      stats.skippedFiles > 0
    ) {
      console.log('\nCHECK INCOMPLETE: some files were skipped.');
    } else {
      console.log('\nCHECK PASSED: no eligible titles remain.');
    }

    return;
  }

  if (!options.write) {
    console.log('\nDRY RUN: no source files were modified.');
    console.log('Use --write to apply the migration.');
  }
}

// =============================================================================
// 16. MAIN
// =============================================================================

function main() {
  parseArgs(process.argv.slice(2));

  if (options.help) {
    showHelp();
    return 0;
  }

  const root = validateRoot(options.root);

  log(`Root: ${root}`);

  log(
    `Mode: ${
      options.check
        ? 'CHECK'
        : options.write
          ? 'WRITE'
          : 'DRY RUN'
    }`,
  );

  walk(root, root);
  printSummary();

  if (stats.errors > 0) {
    return 1;
  }

  if (options.check && stats.matched > 0) {
    return 1;
  }

  if (
    options.check &&
    (stats.skippedTitles > 0 || stats.skippedFiles > 0)
  ) {
    return 2;
  }

  return 0;
}

// =============================================================================
// 17. EXECUTION
// =============================================================================

try {
  process.exitCode = main();
} catch (err) {
  console.error(`[fix-titles] FATAL: ${err.message}`);
  process.exitCode = 1;
}

// =============================================================================
// END OF MEDORBITS SAFE TEST TITLE QUOTE MIGRATION
// =============================================================================
