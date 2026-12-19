#!/usr/bin/env node

'use strict';

/**
 * =============================================================================
 * MEDORBITS GLOBAL -- WEB STAGING ENGINE
 *
 * File: /mobile/scripts/stage-web.mjs
 * Version: 3.2.2
 *
 * Responsibilities:
 * - Validate web application source.
 * - Prepare a clean staging directory.
 * - Copy production web assets.
 * - Validate HTML entry point.
 * - Check local asset references.
 * - Detect unsafe files and secrets.
 * - Generate SHA-256 staging manifest.
 * - Prevent unsafe production staging.
 *
 * Usage:
 *   node scripts/stage-web.mjs
 *   node scripts/stage-web.mjs --production
 *   node scripts/stage-web.mjs --source www
 *   node scripts/stage-web.mjs --output .staging/web
 *   node scripts/stage-web.mjs --clean
 *   node scripts/stage-web.mjs --strict
 *   node scripts/stage-web.mjs --json
 *
 * Defaults:
 *   Source: www
 *   Output: .staging/web
 * =============================================================================
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

// =============================================================================
// PROJECT CONFIGURATION
// =============================================================================

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.resolve(SCRIPT_DIR, '..');

const APP = Object.freeze({
  name: 'MedOrbits Global',
  version: '3.2.2',
  appId: 'com.medorbits.app',
});

const DEFAULTS = Object.freeze({
  source: 'www',
  output: '.staging/web',
  entryPoint: 'index.html',
});

const ALLOWED_FLAGS = new Set([
  '--production',
  '--strict',
  '--clean',
  '--json',
  '--help',
  '-h',
]);

// =============================================================================
// ARGUMENT PARSER
// =============================================================================

function parseArguments(args) {
  const options = {
    source: DEFAULTS.source,
    output: DEFAULTS.output,
    production: false,
    strict: false,
    clean: false,
    json: false,
    help: false,
  };

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];

    if (argument === '--production') {
      options.production = true;
    } else if (argument === '--strict') {
      options.strict = true;
    } else if (argument === '--clean') {
      options.clean = true;
    } else if (argument === '--json') {
      options.json = true;
    } else if (argument === '--help' || argument === '-h') {
      options.help = true;
    } else if (
      argument === '--source' ||
      argument === '--output'
    ) {
      const value = args[index + 1];

      if (!value || value.startsWith('--')) {
        throw new Error(`${argument} requires a path.`);
      }

      options[
        argument === '--source' ? 'source' : 'output'
      ] = value;

      index += 1;
    } else {
      throw new Error(`Unknown argument: ${argument}`);
    }
  }

  return options;
}

let OPTIONS;

try {
  OPTIONS = parseArguments(process.argv.slice(2));
} catch (error) {
  console.error(`Argument error: ${error.message}`);
  process.exit(2);
}

const PRODUCTION = OPTIONS.production;
const STRICT = OPTIONS.strict;

const results = {
  passed: [],
  warnings: [],
  errors: [],
};

// =============================================================================
// RESULT HELPERS
// =============================================================================

function addPassed(message) {
  results.passed.push(message);
}

function addWarning(message) {
  results.warnings.push(message);
}

function addError(message) {
  results.errors.push(message);
}

// =============================================================================
// PATH VALIDATION
// =============================================================================

function resolveProjectPath(relativePath) {
  const absolutePath = path.resolve(MOBILE_ROOT, relativePath);
  const relative = path.relative(MOBILE_ROOT, absolutePath);

  if (
    relative === '..' ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative)
  ) {
    throw new Error(
      `Path must remain inside the mobile project: ${relativePath}`,
    );
  }

  return absolutePath;
}

function isInside(parent, child) {
  const relative = path.relative(parent, child);

  return (
    relative !== '' &&
    relative !== '..' &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative)
  );
}

function ensureNoSymlinkPath(targetPath) {
  const relative = path.relative(MOBILE_ROOT, targetPath);
  const segments = relative.split(path.sep).filter(Boolean);

  let current = MOBILE_ROOT;

  for (const segment of segments) {
    current = path.join(current, segment);

    if (!fs.existsSync(current)) {
      continue;
    }

    if (fs.lstatSync(current).isSymbolicLink()) {
      throw new Error(
        `Symbolic links are not permitted in staging paths: ${current}`,
      );
    }
  }
}

// =============================================================================
// HASHING
// =============================================================================

function sha256(filePath) {
  return crypto
    .createHash('sha256')
    .update(fs.readFileSync(filePath))
    .digest('hex');
}

// =============================================================================
// FILE DISCOVERY
// =============================================================================

function getFiles(directory, baseDirectory = directory) {
  const files = [];

  if (!fs.existsSync(directory)) {
    return files;
  }

  for (const entry of fs.readdirSync(directory, {
    withFileTypes: true,
  })) {
    const absolutePath = path.join(directory, entry.name);

    if (entry.isSymbolicLink()) {
      throw new Error(
        `Symbolic links are not permitted in staged assets: ${absolutePath}`,
      );
    }

    if (entry.isDirectory()) {
      files.push(
        ...getFiles(absolutePath, baseDirectory),
      );

      continue;
    }

    if (entry.isFile()) {
      const stat = fs.statSync(absolutePath);

      files.push({
        absolutePath,
        relativePath: path.relative(
          baseDirectory,
          absolutePath,
        ).split(path.sep).join('/'),
        size: stat.size,
      });
    }
  }

  return files.sort((a, b) =>
    a.relativePath.localeCompare(b.relativePath),
  );
}

// =============================================================================
// SOURCE VALIDATION
// =============================================================================

function validateSource(sourcePath) {
  ensureNoSymlinkPath(sourcePath);

  if (!fs.existsSync(sourcePath)) {
    throw new Error(
      `Web source directory does not exist: ${path.relative(MOBILE_ROOT, sourcePath)}`,
    );
  }

  if (!fs.statSync(sourcePath).isDirectory()) {
    throw new Error('Web source must be a directory.');
  }

  const entryPoint = path.join(
    sourcePath,
    DEFAULTS.entryPoint,
  );

  if (!fs.existsSync(entryPoint)) {
    throw new Error(
      `Missing web entry point: ${DEFAULTS.entryPoint}`,
    );
  }

  if (
    !fs.statSync(entryPoint).isFile() ||
    fs.lstatSync(entryPoint).isSymbolicLink()
  ) {
    throw new Error('Web entry point must be a regular file.');
  }

  addPassed('Web source directory exists.');
  addPassed('Web entry point exists.');
}

// =============================================================================
// HTML VALIDATION
// =============================================================================

function validateHtml(entryPoint) {
  const html = fs.readFileSync(entryPoint, 'utf8');

  if (!/<html[\s>]/i.test(html)) {
    addError(
      'HTML entry point does not contain an HTML root element.',
    );
  } else {
    addPassed('HTML root element is present.');
  }

  if (!/<head[\s>]/i.test(html)) {
    addWarning('HTML document does not contain a head element.');
  }

  if (!/<body[\s>]/i.test(html)) {
    addWarning('HTML document does not contain a body element.');
  }

  if (!/<meta[^>]+charset=/i.test(html)) {
    addWarning('HTML character encoding declaration is missing.');
  }

  if (!/<meta[^>]+name=["']viewport["']/i.test(html)) {
    addWarning('Responsive viewport metadata is missing.');
  }

  if (PRODUCTION) {
    if (/<script[^>]+src=["']http:\/\//i.test(html)) {
      addError(
        'Production HTML contains an HTTP script reference.',
      );
    }

    if (/<link[^>]+href=["']http:\/\//i.test(html)) {
      addError(
        'Production HTML contains an HTTP stylesheet reference.',
      );
    }

    if (/console\.(?:log|debug)\s*\(/.test(html)) {
      addWarning(
        'Production HTML contains console logging.',
      );
    }
  }

  return html;
}

// =============================================================================
// ASSET REFERENCE VALIDATION
// =============================================================================

function validateAssetReferences(html, sourcePath) {
  const references = [
    ...html.matchAll(
      /(?:src|href)=["']([^"'#]+)["']/gi,
    ),
  ];

  const missing = new Set();

  for (const match of references) {
    const reference = match[1].trim();

    if (
      !reference ||
      /^(?:https?:|\/\/|data:|blob:|mailto:|tel:|javascript:)/i.test(reference)
    ) {
      continue;
    }

    const cleanReference = reference.split(/[?#]/)[0];

    if (!cleanReference) {
      continue;
    }

    let decodedReference;

    try {
      decodedReference = decodeURIComponent(cleanReference);
    } catch {
      addWarning(
        `Invalid encoded asset reference: ${reference}`,
      );

      continue;
    }

    if (
      decodedReference.includes('\\') ||
      decodedReference.split('/').includes('..')
    ) {
      addError(`Unsafe asset reference: ${reference}`);
      continue;
    }

    const relativePath = decodedReference.startsWith('/')
      ? decodedReference.slice(1)
      : decodedReference;

    const assetPath = path.resolve(
      sourcePath,
      relativePath,
    );

    if (!isInside(sourcePath, assetPath)) {
      addError(
        `Asset reference escapes web source: ${reference}`,
      );

      continue;
    }

    if (!fs.existsSync(assetPath)) {
      missing.add(reference);
      continue;
    }

    try {
      if (fs.lstatSync(assetPath).isSymbolicLink()) {
        addError(
          `Asset reference resolves to a symbolic link: ${reference}`,
        );
      }
    } catch {
      missing.add(reference);
    }
  }

  if (missing.size > 0) {
    for (const reference of missing) {
      addWarning(
        `Referenced asset was not found: ${reference}`,
      );
    }
  } else {
    addPassed(
      'No missing local HTML asset references detected.',
    );
  }
}

// =============================================================================
// PRODUCTION FILE VALIDATION
// =============================================================================

function validateProductionFiles(files) {
  const fileNames = new Set(
    files.map((file) => file.relativePath),
  );

  for (const optionalFile of [
    'manifest.json',
    'robots.txt',
    'favicon.ico',
  ]) {
    if (fileNames.has(optionalFile)) {
      addPassed(
        `Optional web asset exists: ${optionalFile}`,
      );
    }
  }

  if (files.length === 0) {
    addError('Web source directory is empty.');
  }

  const prohibitedExtensions = new Set([
    '.pem',
    '.key',
    '.p12',
    '.pfx',
  ]);

  for (const file of files) {
    const extension = path.extname(
      file.relativePath,
    ).toLowerCase();

    if (prohibitedExtensions.has(extension)) {
      addError(
        `Potential private signing or certificate file found: ${file.relativePath}`,
      );
    }

    if (
      /(^|\/)\.env(?:\.|$)/i.test(file.relativePath) &&
      !file.relativePath.endsWith('.env.example')
    ) {
      addError(
        `Environment file must not be included in web output: ${file.relativePath}`,
      );
    }

    if (
      /(^|\/)(?:id_rsa|id_ed25519|credentials|secrets?)(?:\.[^/]*)?$/i.test(
        file.relativePath,
      )
    ) {
      addError(
        `Potential secret file found in web output: ${file.relativePath}`,
      );
    }
  }
}

// =============================================================================
// DIRECTORY SIZE
// =============================================================================

function calculateDirectorySize(files) {
  return files.reduce(
    (total, file) => total + file.size,
    0,
  );
}

// =============================================================================
// COPY OPERATION
// =============================================================================

function copyFiles(files, outputPath) {
  fs.mkdirSync(outputPath, {
    recursive: true,
  });

  for (const file of files) {
    const destination = path.join(
      outputPath,
      ...file.relativePath.split('/'),
    );

    fs.mkdirSync(path.dirname(destination), {
      recursive: true,
    });

    fs.copyFileSync(
      file.absolutePath,
      destination,
      fs.constants.COPYFILE_EXCL,
    );
  }
}

// =============================================================================
// STAGING MANIFEST
// =============================================================================

function generateManifest(files, outputPath, stage) {
  const manifest = {
    manifestVersion: 1,
    application: APP.name,
    version: APP.version,
    appId: APP.appId,
    stage,
    generatedAt: new Date().toISOString(),

    sourceDirectory: path.relative(
      MOBILE_ROOT,
      resolveProjectPath(OPTIONS.source),
    ).split(path.sep).join('/'),

    outputDirectory: path.relative(
      MOBILE_ROOT,
      outputPath,
    ).split(path.sep).join('/'),

    entryPoint: DEFAULTS.entryPoint,
    fileCount: files.length,
    totalSizeBytes: calculateDirectorySize(files),

    files: files.map((file) => ({
      path: file.relativePath,
      sizeBytes: file.size,
      sha256: sha256(file.absolutePath),
    })),
  };

  const manifestPath = path.join(
    outputPath,
    'staging-manifest.json',
  );

  fs.writeFileSync(
    manifestPath,
    `${JSON.stringify(manifest, null, 2)}\n`,
    {
      encoding: 'utf8',
      flag: 'wx',
    },
  );

  addPassed('SHA-256 staging manifest generated.');
}

// =============================================================================
// REPORT
// =============================================================================

function printReport(stage, files = []) {
  const failed =
    results.errors.length > 0 ||
    (STRICT && results.warnings.length > 0);

  const report = {
    application: APP.name,
    version: APP.version,
    appId: APP.appId,
    stage,
    source: OPTIONS.source,
    output: OPTIONS.output,
    status: failed ? 'failed' : 'passed',

    passed: results.passed,
    warnings: results.warnings,
    errors: results.errors,

    summary: {
      passed: results.passed.length,
      warnings: results.warnings.length,
      errors: results.errors.length,
      stagedFiles: files.length,
      stagedBytes: calculateDirectorySize(files),
    },
  };

  if (OPTIONS.json) {
    console.log(JSON.stringify(report, null, 2));
    return failed;
  }

  console.log('\nMEDORBITS GLOBAL -- WEB STAGING ENGINE');
  console.log('='.repeat(60));

  console.log(`Application: ${APP.name}`);
  console.log(`Version: ${APP.version}`);
  console.log(`Application ID: ${APP.appId}`);
  console.log(`Stage: ${stage}`);
  console.log(`Source: ${OPTIONS.source}`);
  console.log(`Output: ${OPTIONS.output}`);

  console.log('\nPASSED');
  console.log('-'.repeat(60));

  for (const message of results.passed) {
    console.log(`  PASS  ${message}`);
  }

  console.log('\nWARNINGS');
  console.log('-'.repeat(60));

  if (!results.warnings.length) {
    console.log('  None');
  }

  for (const message of results.warnings) {
    console.log(`  WARN  ${message}`);
  }

  console.log('\nERRORS');
  console.log('-'.repeat(60));

  if (!results.errors.length) {
    console.log('  None');
  }

  for (const message of results.errors) {
    console.log(`  FAIL  ${message}`);
  }

  console.log('\nSUMMARY');
  console.log('-'.repeat(60));
  console.log(`Files:    ${files.length}`);
  console.log(`Size:     ${calculateDirectorySize(files)} bytes`);
  console.log(`Passed:   ${results.passed.length}`);
  console.log(`Warnings: ${results.warnings.length}`);
  console.log(`Errors:   ${results.errors.length}`);
  console.log(`Status:   ${failed ? 'FAILED' : 'PASSED'}`);
  console.log('='.repeat(60));

  return failed;
}

// =============================================================================
// HELP
// =============================================================================

function showHelp() {
  console.log(`
MedOrbits Global -- Web Staging Engine

Options:
  --source <path>   Web source directory (default: www)
  --output <path>   Staging destination (default: .staging/web)
  --production      Enable production checks
  --strict          Treat warnings as errors
  --clean           Replace an existing staging destination
  --json            Output JSON report
  --help, -h        Show help

Examples:
  node scripts/stage-web.mjs
  node scripts/stage-web.mjs --production
  node scripts/stage-web.mjs --production --strict
  node scripts/stage-web.mjs --source www --output .staging/web
  node scripts/stage-web.mjs --clean
`);
}

// =============================================================================
// MAIN EXECUTION
// =============================================================================

function main() {
  if (OPTIONS.help) {
    showHelp();
    return;
  }

  let sourcePath;
  let outputPath;

  try {
    sourcePath = resolveProjectPath(OPTIONS.source);
    outputPath = resolveProjectPath(OPTIONS.output);

    ensureNoSymlinkPath(sourcePath);
    ensureNoSymlinkPath(outputPath);
  } catch (error) {
    addError(error.message);

    printReport(
      PRODUCTION ? 'production' : 'development',
    );

    process.exitCode = 1;
    return;
  }

  // Prevent staging output from replacing source or project root.
  if (
    sourcePath === outputPath ||
    isInside(sourcePath, outputPath) ||
    outputPath === MOBILE_ROOT
  ) {
    addError(
      'Staging output must be separate from the source and project root.',
    );

    printReport(
      PRODUCTION ? 'production' : 'development',
    );

    process.exitCode = 1;
    return;
  }

  // Do not allow the source to be inside the output directory.
  if (isInside(outputPath, sourcePath)) {
    addError(
      'Web source cannot be inside the staging output directory.',
    );

    printReport(
      PRODUCTION ? 'production' : 'development',
    );

    process.exitCode = 1;
    return;
  }

  try {
    validateSource(sourcePath);

    const entryPoint = path.join(
      sourcePath,
      DEFAULTS.entryPoint,
    );

    const html = validateHtml(entryPoint);

    validateAssetReferences(html, sourcePath);

    const files = getFiles(sourcePath);

    validateProductionFiles(files);

    if (results.errors.length > 0) {
      printReport(
        PRODUCTION ? 'production' : 'development',
        files,
      );

      process.exitCode = 1;
      return;
    }

    if (results.warnings.length > 0 && STRICT) {
      addError(
        'Strict mode rejected staging because warnings were detected.',
      );

      printReport(
        PRODUCTION ? 'production' : 'development',
        files,
      );

      process.exitCode = 1;
      return;
    }

    if (fs.existsSync(outputPath)) {
      if (!OPTIONS.clean) {
        throw new Error(
          'Staging destination already exists. Use --clean to replace it.',
        );
      }

      const outputStat = fs.lstatSync(outputPath);

      if (
        outputStat.isSymbolicLink() ||
        !outputStat.isDirectory()
      ) {
        throw new Error(
          'Existing staging destination must be a real directory.',
        );
      }

      fs.rmSync(outputPath, {
        recursive: true,
        force: false,
      });

      addPassed('Existing staging directory safely removed.');
    }

    fs.mkdirSync(outputPath, {
      recursive: true,
    });

    copyFiles(files, outputPath);

    const stagedFiles = getFiles(outputPath);

    generateManifest(
      stagedFiles,
      outputPath,
      PRODUCTION ? 'production' : 'development',
    );

    addPassed('Web application successfully staged.');

    const failed = printReport(
      PRODUCTION ? 'production' : 'development',
      stagedFiles,
    );

    process.exitCode = failed ? 1 : 0;
  } catch (error) {
    addError(error.message);

    printReport(
      PRODUCTION ? 'production' : 'development',
    );

    process.exitCode = 1;
  }
}

// =============================================================================
// START
// =============================================================================

main();
