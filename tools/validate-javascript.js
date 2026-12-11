#!/usr/bin/env node
/**
 * =============================================================================
 * MEDORBITS -- JAVASCRIPT SYNTAX VALIDATOR
 * File: tools/validate-javascript.js
 * Version: 2.0.0
 *
 * Purpose:
 *   Validate JavaScript syntax across the repository.
 *
 * Features:
 *   - Node.js built-in syntax validation
 *   - ESM, CommonJS and module detection
 *   - Repository-aware file discovery
 *   - Exclusion of generated and dependency directories
 *   - Symbolic-link rejection
 *   - Detailed error reporting
 *   - CI-compatible exit codes
 *   - No source-file modifications
 *
 * Runtime:
 *   Node.js >= 22
 *
 * Usage:
 *   node tools/validate-javascript.js
 *   npm run check:syntax
 * =============================================================================
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const VERSION = '2.0.0';

const ROOT = process.cwd();

const EXCLUDED_DIRECTORIES = new Set([
  '.git',
  'node_modules',
  '.next',
  '.nuxt',
  '.output',
  '.vercel',
  '.netlify',
  'dist',
  'build',
  'coverage',
  'vendor',
  '.venv',
  'venv',
  '__pycache__',
  '.pytest_cache',
  '.mypy_cache',
  '.ruff_cache',
  '.turbo',
  '.cache',
  'artifacts',
  'test-results',
  'playwright-report',
]);

const EXTENSIONS = new Set([
  '.js',
  '.mjs',
  '.cjs',
]);

const MAX_ERRORS = 1000;

let discovered = 0;
let passed = 0;
let failed = 0;
let skipped = 0;

const failures = [];

/**
 * Check whether a directory should be excluded.
 */
function isExcludedDirectory(name) {
  return EXCLUDED_DIRECTORIES.has(name);
}

/**
 * Verify that a path is inside the repository root.
 */
function isInsideRoot(target) {
  const relative = path.relative(ROOT, target);

  return (
    relative === '' ||
    (
      !relative.startsWith(`..${path.sep}`) &&
      relative !== '..' &&
      !path.isAbsolute(relative)
    )
  );
}

/**
 * Collect JavaScript files recursively.
 */
function discoverFiles(directory, results = []) {
  let entries;

  try {
    entries = fs.readdirSync(directory, {
      withFileTypes: true,
    });
  } catch (error) {
    failures.push({
      file: directory,
      message: `Unable to read directory: ${error.message}`,
    });

    return results;
  }

  for (const entry of entries) {
    const absolutePath = path.join(
      directory,
      entry.name,
    );

    if (entry.isSymbolicLink()) {
      skipped += 1;
      continue;
    }

    if (entry.isDirectory()) {
      if (isExcludedDirectory(entry.name)) {
        skipped += 1;
        continue;
      }

      discoverFiles(absolutePath, results);
      continue;
    }

    if (!entry.isFile()) {
      continue;
    }

    if (!EXTENSIONS.has(path.extname(entry.name))) {
      continue;
    }

    if (!isInsideRoot(absolutePath)) {
      failures.push({
        file: absolutePath,
        message: 'File resolves outside the repository root.',
      });

      continue;
    }

    results.push(absolutePath);
  }

  return results;
}

/**
 * Convert absolute path into repository-relative path.
 */
function relativePath(filename) {
  return path
    .relative(ROOT, filename)
    .split(path.sep)
    .join('/');
}

/**
 * Validate one JavaScript file.
 */
function validateFile(filename) {
  const relative = relativePath(filename);

  try {
    const content = fs.readFileSync(filename, 'utf8');

    if (content.startsWith('\uFEFF')) {
      throw new Error(
        'UTF-8 BOM detected. Remove the BOM before validation.',
      );
    }

    if (content.includes('\u0000')) {
      throw new Error(
        'Unexpected NULL byte detected.',
      );
    }

    const result = spawnSync(
      process.execPath,
      ['--check', filename],
      {
        cwd: ROOT,
        encoding: 'utf8',
        timeout: 30000,
        maxBuffer: 5 * 1024 * 1024,
        windowsHide: true,
      },
    );

    if (result.error) {
      throw result.error;
    }

    if (result.signal) {
      throw new Error(
        `Node.js terminated with signal ${result.signal}.`,
      );
    }

    if (result.status !== 0) {
      throw new Error(
        (
          result.stderr ||
          result.stdout ||
          'Unknown JavaScript syntax error.'
        ).trim(),
      );
    }

    passed += 1;

    console.log(`PASS  ${relative}`);

  } catch (error) {
    failed += 1;

    failures.push({
      file: relative,
      message: error.message,
    });

    console.error(`FAIL  ${relative}`);
  }
}

/**
 * Main execution.
 */
function main() {
  console.log('');
  console.log('==================================================');
  console.log('MEDORBITS JAVASCRIPT SYNTAX VALIDATOR');
  console.log(`Version: ${VERSION}`);
  console.log(`Node.js: ${process.version}`);
  console.log('==================================================');
  console.log('');

  const nodeMajor = Number(
    process.versions.node.split('.')[0],
  );

  if (nodeMajor < 22) {
    console.error(
      'ERROR: Node.js >= 22 is required.',
    );

    process.exitCode = 1;
    return;
  }

  if (!fs.existsSync(ROOT)) {
    console.error(
      `ERROR: Repository root does not exist: ${ROOT}`,
    );

    process.exitCode = 1;
    return;
  }

  const files = discoverFiles(ROOT);

  files.sort((a, b) =>
    relativePath(a).localeCompare(relativePath(b)),
  );

  discovered = files.length;

  if (discovered === 0) {
    console.error(
      'ERROR: No JavaScript files were discovered.',
    );

    process.exitCode = 1;
    return;
  }

  console.log(
    `Discovered ${discovered} JavaScript files.`,
  );

  console.log(
    'Validating JavaScript syntax...\n',
  );

  for (const filename of files) {
    if (failed >= MAX_ERRORS) {
      console.error(
        `Maximum error limit reached: ${MAX_ERRORS}.`,
      );

      break;
    }

    validateFile(filename);
  }

  console.log('');
  console.log('==================================================');
  console.log('VALIDATION SUMMARY');
  console.log('==================================================');
  console.log(`Discovered: ${discovered}`);
  console.log(`Passed:     ${passed}`);
  console.log(`Failed:     ${failed}`);
  console.log(`Skipped:    ${skipped}`);

  if (failures.length > 0) {
    console.log('');
    console.error('VALIDATION ERRORS');

    for (const failure of failures) {
      console.error('');
      console.error(`File: ${failure.file}`);
      console.error(failure.message);
    }
  }

  console.log('');
  console.log('==================================================');

  if (failed > 0 || failures.length > 0) {
    console.error(
      'JAVASCRIPT SYNTAX VALIDATION FAILED.',
    );

    process.exitCode = 1;
    return;
  }

  console.log(
    'ALL JAVASCRIPT FILES PASSED SYNTAX VALIDATION.',
  );

  console.log('==================================================');
}

const currentFile = fileURLToPath(import.meta.url);

if (
  path.resolve(currentFile) ===
  path.resolve(process.argv[1] || '')
) {
  main();
}
