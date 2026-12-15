#!/usr/bin/env node

/**
 * =============================================================================
 * MEDORBITS -- HTML TITLE AUDIT AND REPAIR ENGINE
 * File: fix-titles.js
 * Version: 1.0.0
 *
 * Purpose:
 *   Audit and normalize HTML document titles throughout MedOrbits.
 *
 * Features:
 *   - Discover HTML files recursively.
 *   - Detect missing and duplicate title elements.
 *   - Normalize title whitespace and formatting.
 *   - Preserve existing meaningful titles.
 *   - Generate safe fallback titles from filenames.
 *   - Enforce configurable title length limits.
 *   - Support dry-run and backup modes.
 *   - Produce machine-readable JSON reports.
 *
 * Runtime:
 *   Node.js >= 22
 *
 * Usage:
 *   node fix-titles.js
 *   node fix-titles.js --check
 *   node fix-titles.js --fix
 *   node fix-titles.js --dry-run
 *   node fix-titles.js --directory ./public
 *   node fix-titles.js --max-length 60
 * =============================================================================
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const SCRIPT_DIRECTORY = path.dirname(fileURLToPath(import.meta.url));

const DEFAULTS = Object.freeze({
  directory: SCRIPT_DIRECTORY,
  minLength: 10,
  maxLength: 60,
  backup: false,
  dryRun: false,
  check: false,
  report: '.reports/title-audit.json',
  extensions: ['.html', '.htm'],
  excludedDirectories: [
    '.git',
    'node_modules',
    'vendor',
    'dist',
    'build',
    'coverage',
    '.next',
    '.nuxt',
    '.output',
    '.venv',
    'venv',
    '__pycache__',
    '.reports'
  ]
});

const EXIT_CODES = Object.freeze({
  SUCCESS: 0,
  ISSUES_FOUND: 1,
  EXECUTION_ERROR: 2
});

const TITLE_PATTERN = /<title\b[^>]*>([\s\S]*?)<\/title\s*>/gi;

const HTML_ENTITY_MAP = Object.freeze({
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' '
});

/**
 * Print a message to the terminal.
 */
function log(level, message) {
  const prefix = {
    INFO: '[INFO]',
    WARN: '[WARN]',
    ERROR: '[ERROR]',
    SUCCESS: '[SUCCESS]'
  }[level] ?? '[LOG]';

  process.stdout.write(`${prefix} ${message}\n`);
}

/**
 * Parse CLI arguments.
 */
function getOptions() {
  const { values } = parseArgs({
    options: {
      directory: {
        type: 'string',
        short: 'd'
      },
      'min-length': {
        type: 'string'
      },
      'max-length': {
        type: 'string'
      },
      backup: {
        type: 'boolean',
        default: false
      },
      'dry-run': {
        type: 'boolean',
        default: false
      },
      check: {
        type: 'boolean',
        default: false
      },
      fix: {
        type: 'boolean',
        default: false
      },
      report: {
        type: 'string'
      },
      help: {
        type: 'boolean',
        short: 'h'
      }
    },
    strict: true,
    allowPositionals: false
  });

  if (values.help) {
    printHelp();
    process.exit(EXIT_CODES.SUCCESS);
  }

  const minLength = Number(values['min-length'] ?? DEFAULTS.minLength);
  const maxLength = Number(values['max-length'] ?? DEFAULTS.maxLength);

  if (
    !Number.isInteger(minLength) ||
    !Number.isInteger(maxLength) ||
    minLength < 1 ||
    maxLength < minLength
  ) {
    throw new Error('Invalid title length configuration.');
  }

  const directory = path.resolve(values.directory ?? DEFAULTS.directory);

  return {
    directory,
    minLength,
    maxLength,
    backup: values.backup ?? DEFAULTS.backup,
    dryRun: values['dry-run'] ?? DEFAULTS.dryRun,
    check: values.check ?? DEFAULTS.check,
    fix: values.fix ?? false,
    report: path.resolve(
      directory,
      values.report ?? DEFAULTS.report
    )
  };
}

/**
 * Display usage instructions.
 */
function printHelp() {
  process.stdout.write(`
MedOrbits HTML Title Audit and Repair Engine

Usage:
  node fix-titles.js [options]

Options:
  -d, --directory <path>  Directory to scan
      --min-length <n>    Minimum recommended title length
      --max-length <n>    Maximum recommended title length
      --check             Audit without modifying files
      --fix               Apply safe title corrections
      --dry-run           Show proposed changes without writing
      --backup            Create backups before modifications
      --report <path>     JSON report destination
  -h, --help              Display this help

Examples:
  node fix-titles.js --check
  node fix-titles.js --fix
  node fix-titles.js --fix --backup
  node fix-titles.js --dry-run
  node fix-titles.js --directory ./public --check

`);
}

/**
 * Ensure that the target directory exists.
 */
async function validateDirectory(directory) {
  const stats = await fs.stat(directory);

  if (!stats.isDirectory()) {
    throw new Error(`Not a directory: ${directory}`);
  }
}

/**
 * Check whether a path is inside the scan root.
 */
function isInsideDirectory(root, candidate) {
  const relative = path.relative(root, candidate);

  return (
    relative === '' ||
    (!relative.startsWith(`..${path.sep}`) &&
      relative !== '..' &&
      !path.isAbsolute(relative))
  );
}

/**
 * Recursively discover HTML files.
 */
async function discoverHtmlFiles(root) {
  const files = [];

  async function walk(currentDirectory) {
    const entries = await fs.readdir(currentDirectory, {
      withFileTypes: true
    });

    for (const entry of entries) {
      const absolutePath = path.join(currentDirectory, entry.name);

      if (entry.isSymbolicLink()) {
        continue;
      }

      if (entry.isDirectory()) {
        if (DEFAULTS.excludedDirectories.includes(entry.name)) {
          continue;
        }

        await walk(absolutePath);
        continue;
      }

      if (
        entry.isFile() &&
        DEFAULTS.extensions.includes(path.extname(entry.name).toLowerCase())
      ) {
        files.push(absolutePath);
      }
    }
  }

  await walk(root);

  return files.sort();
}

/**
 * Decode common HTML entities for title analysis.
 */
function decodeHtmlEntities(value) {
  return value.replace(
    /&(#x[\da-f]+|#\d+|[a-z]+);/gi,
    (match, entity) => {
      if (entity.startsWith('#x') || entity.startsWith('#X')) {
        const codePoint = Number.parseInt(entity.slice(2), 16);

        return Number.isSafeInteger(codePoint) &&
          codePoint > 0 &&
          codePoint <= 0x10ffff
          ? String.fromCodePoint(codePoint)
          : match;
      }

      if (entity.startsWith('#')) {
        const codePoint = Number.parseInt(entity.slice(1), 10);

        return Number.isSafeInteger(codePoint) &&
          codePoint > 0 &&
          codePoint <= 0x10ffff
          ? String.fromCodePoint(codePoint)
          : match;
      }

      return HTML_ENTITY_MAP[entity.toLowerCase()] ?? match;
    }
  );
}

/**
 * Normalize title text without removing meaningful content.
 */
function normalizeTitle(value) {
  return decodeHtmlEntities(value)
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Convert a filename into a readable fallback title.
 */
function filenameToTitle(filePath) {
  const basename = path.basename(filePath, path.extname(filePath));

  if (basename.toLowerCase() === 'index') {
    const parent = path.basename(path.dirname(filePath));

    return parent && parent !== '.' ? parent : 'Home';
  }

  return basename
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b[a-z]/g, (character) => character.toUpperCase());
}

/**
 * Safely truncate a title without splitting a Unicode character.
 */
function truncateTitle(title, maxLength) {
  const characters = Array.from(title);

  if (characters.length <= maxLength) {
    return title;
  }

  const truncated = characters.slice(0, maxLength).join('');
  const lastSpace = truncated.lastIndexOf(' ');

  return lastSpace > Math.floor(maxLength * 0.65)
    ? truncated.slice(0, lastSpace).trim()
    : truncated.trim();
}

/**
 * Create a title from the file path.
 */
function createFallbackTitle(filePath, options) {
  const title = filenameToTitle(filePath);
  const branded = `${title} | MedOrbits`;

  return truncateTitle(branded, options.maxLength);
}

/**
 * Analyze existing title elements.
 */
function analyzeTitles(content) {
  const matches = [...content.matchAll(TITLE_PATTERN)];

  return {
    count: matches.length,
    matches,
    title: matches.length === 1
      ? normalizeTitle(matches[0][1])
      : null
  };
}

/**
 * Insert a title into the document head.
 */
function insertTitle(content, title) {
  const titleTag = `<title>${escapeHtml(title)}</title>`;

  if (/<head\b[^>]*>/i.test(content)) {
    return content.replace(
      /(<head\b[^>]*>)/i,
      `$1\n  ${titleTag}`
    );
  }

  if (/<html\b[^>]*>/i.test(content)) {
    return content.replace(
      /(<html\b[^>]*>)/i,
      `$1\n<head>\n  ${titleTag}\n</head>`
    );
  }

  return `<!doctype html>\n<html lang="en">\n<head>\n  ${titleTag}\n</head>\n${content}`;
}

/**
 * Escape special characters for HTML title content.
 */
function escapeHtml(value) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Replace duplicate title elements with one normalized title.
 */
function replaceDuplicateTitles(content, title) {
  let replacementCount = 0;

  const updated = content.replace(TITLE_PATTERN, () => {
    replacementCount += 1;

    return replacementCount === 1
      ? `<title>${escapeHtml(title)}</title>`
      : '';
  });

  return updated;
}

/**
 * Prepare safe replacement content.
 */
function repairContent(content, filePath, analysis, options) {
  let updated = content;
  const changes = [];

  if (analysis.count === 0) {
    const title = createFallbackTitle(filePath, options);

    updated = insertTitle(updated, title);
    changes.push('Inserted missing document title.');

    return {
      content: updated,
      changes
    };
  }

  if (analysis.count > 1) {
    const title = analysis.title || createFallbackTitle(filePath, options);

    updated = replaceDuplicateTitles(updated, title);
    changes.push(`Removed ${analysis.count - 1} duplicate title element(s).`);
  }

  const current = analyzeTitles(updated).title;

  if (!current) {
    return {
      content: updated,
      changes
    };
  }

  const normalized = current.replace(/\s+/g, ' ').trim();

  if (normalized !== current) {
    updated = replaceDuplicateTitles(updated, normalized);
    changes.push('Normalized title whitespace.');
  }

  const finalTitle = analyzeTitles(updated).title;

  if (finalTitle && Array.from(finalTitle).length > options.maxLength) {
    const shortened = truncateTitle(finalTitle, options.maxLength);

    updated = replaceDuplicateTitles(updated, shortened);
    changes.push('Shortened title to configured maximum length.');
  }

  return {
    content: updated,
    changes
  };
}

/**
 * Create a report entry for a file.
 */
function createFileResult(filePath, root, status, details = {}) {
  return {
    file: path.relative(root, filePath).split(path.sep).join('/'),
    status,
    ...details
  };
}

/**
 * Analyze and optionally repair one HTML file.
 */
async function processFile(filePath, root, options) {
  const original = await fs.readFile(filePath, 'utf8');
  const analysis = analyzeTitles(original);

  const issues = [];

  if (analysis.count === 0) {
    issues.push('Missing title element');
  }

  if (analysis.count > 1) {
    issues.push(`Duplicate title elements: ${analysis.count}`);
  }

  if (analysis.title) {
    const length = Array.from(analysis.title).length;

    if (length < options.minLength) {
      issues.push(`Title is shorter than ${options.minLength} characters`);
    }

    if (length > options.maxLength) {
      issues.push(`Title exceeds ${options.maxLength} characters`);
    }
  }

  const repaired = repairContent(original, filePath, analysis, options);
  const changed = repaired.content !== original;

  if (options.check || options.dryRun || !options.fix) {
    return createFileResult(
      filePath,
      root,
      issues.length > 0 ? 'issues-found' : 'valid',
      {
        issues,
        proposedChanges: repaired.changes,
        changed
      }
    );
  }

  if (!changed) {
    return createFileResult(filePath, root, 'valid', {
      issues,
      changed: false
    });
  }

  if (!isInsideDirectory(root, filePath)) {
    throw new Error(`Refusing to modify file outside scan directory: ${filePath}`);
  }

  if (options.backup) {
    await fs.copyFile(filePath, `${filePath}.bak`, fs.constants.COPYFILE_EXCL);
  }

  const temporaryPath = `${filePath}.medorbits-tmp`;

  try {
    await fs.writeFile(temporaryPath, repaired.content, {
      encoding: 'utf8',
      flag: 'wx'
    });

    await fs.rename(temporaryPath, filePath);
  } catch (error) {
    await fs.rm(temporaryPath, { force: true });
    throw error;
  }

  return createFileResult(filePath, root, 'fixed', {
    issues,
    changes: repaired.changes,
    changed: true
  });
}

/**
 * Write the JSON audit report.
 */
async function writeReport(reportPath, report, root) {
  if (!isInsideDirectory(root, reportPath)) {
    throw new Error('Report destination must be inside the scan directory.');
  }

  await fs.mkdir(path.dirname(reportPath), {
    recursive: true
  });

  await fs.writeFile(
    reportPath,
    `${JSON.stringify(report, null, 2)}\n`,
    'utf8'
  );
}

/**
 * Summarize audit results.
 */
function summarize(results) {
  return {
    scanned: results.length,
    valid: results.filter((result) => result.status === 'valid').length,
    issues: results.filter((result) => result.status === 'issues-found').length,
    fixed: results.filter((result) => result.status === 'fixed').length,
    failed: results.filter((result) => result.status === 'failed').length
  };
}

/**
 * Main execution.
 */
async function main() {
  const options = getOptions();

  await validateDirectory(options.directory);

  if (!options.check && !options.dryRun && !options.fix) {
    throw new Error(
      'Specify --check, --dry-run, or --fix to select an execution mode.'
    );
  }

  const files = await discoverHtmlFiles(options.directory);

  log('INFO', `Scanning directory: ${options.directory}`);
  log('INFO', `HTML files discovered: ${files.length}`);

  const results = [];

  for (const filePath of files) {
    try {
      const result = await processFile(filePath, options.directory, options);

      results.push(result);

      if (result.status === 'fixed') {
        log('SUCCESS', `Fixed: ${result.file}`);
      } else if (result.status === 'issues-found') {
        log('WARN', `${result.file}: ${result.issues.join('; ')}`);
      }
    } catch (error) {
      results.push(
        createFileResult(filePath, options.directory, 'failed', {
          error: error.message
        })
      );

      log('ERROR', `${path.relative(options.directory, filePath)}: ${error.message}`);
    }
  }

  const summary = summarize(results);

  const report = {
    application: 'MedOrbits',
    tool: 'HTML Title Audit and Repair Engine',
    version: '1.0.0',
    generatedAt: new Date().toISOString(),
    mode: options.check
      ? 'check'
      : options.dryRun
        ? 'dry-run'
        : 'fix',
    configuration: {
      minLength: options.minLength,
      maxLength: options.maxLength,
      backup: options.backup
    },
    summary,
    results
  };

  await writeReport(options.report, report, options.directory);

  log('INFO', `Scanned: ${summary.scanned}`);
  log('INFO', `Valid: ${summary.valid}`);
  log('INFO', `Issues: ${summary.issues}`);
  log('INFO', `Fixed: ${summary.fixed}`);
  log('INFO', `Failed: ${summary.failed}`);
  log('SUCCESS', `Report saved: ${options.report}`);

  if (summary.failed > 0) {
    process.exitCode = EXIT_CODES.EXECUTION_ERROR;
  } else if (options.check && summary.issues > 0) {
    process.exitCode = EXIT_CODES.ISSUES_FOUND;
  } else if (options.dryRun && summary.issues > 0) {
    process.exitCode = EXIT_CODES.ISSUES_FOUND;
  } else {
    process.exitCode = EXIT_CODES.SUCCESS;
  }
}

main().catch((error) => {
  log('ERROR', error.stack ?? error.message);
  process.exitCode = EXIT_CODES.EXECUTION_ERROR;
});
