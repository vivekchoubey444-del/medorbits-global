#!/usr/bin/env node

'use strict';

/**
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
 * - Check asset references.
 * - Generate staging manifest.
 * - Prevent unsafe production staging.
 *
 * Usage:
 *   node scripts/stage-web.mjs
 *   node scripts/stage-web.mjs --production
 *   node scripts/stage-web.mjs --source www
 *   node scripts/stage-web.mjs --output .staging/web
 *   node scripts/stage-web.mjs --clean
 *   node scripts/stage-web.mjs --strict
 *
 * Default:
 *   Source: www
 *   Output: .staging/web
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.resolve(SCRIPT_DIR, '..');

const APP = Object.freeze({
  name: 'MedOrbits Global',
  version: '3.2.2',
  appId: 'com.medorbits.global',
});

const DEFAULTS = Object.freeze({
  source: 'www',
  output: '.staging/web',
  entryPoint: 'index.html',
});

const FLAGS = new Set(
  process.argv.slice(2).filter((arg) => arg.startsWith('--')),
);

const POSITIONAL = process.argv.slice(2).filter(
  (arg) => !arg.startsWith('--'),
);

const OPTIONS = parseArguments(process.argv.slice(2));

const PRODUCTION = OPTIONS.production;
const STRICT = OPTIONS.strict;
const CLEAN = OPTIONS.clean;

const results = {
  passed: [],
  warnings: [],
  errors: [],
};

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

      options[argument === '--source' ? 'source' : 'output'] = value;
      index += 1;
    } else {
      throw new Error(`Unknown argument: ${argument}`);
    }
  }

  return options;
}

function addPassed(message) {
  results.passed.push(message);
}

function addWarning(message) {
  results.warnings.push(message);
}

function addError(message) {
  results.errors.push(message);
}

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

function sha256(filePath) {
  return crypto
    .createHash('sha256')
    .update(fs.readFileSync(filePath))
    .digest('hex');
}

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
      files.push(...getFiles(absolutePath, baseDirectory));
    } else if (entry.isFile()) {
      files.push({
        absolutePath,
        relativePath: path
          .relative(baseDirectory, absolutePath)
          .split(path.sep)
          .join('/'),
        size: fs.statSync(absolutePath).size,
      });
    }
  }

  return files;
}

function validateSource(sourcePath) {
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

  if (!fs.statSync(entryPoint).isFile()) {
    throw new Error('Web entry point must be a regular file.');
  }

  addPassed('Web source directory exists.');
  addPassed('Web entry point exists.');
}

function validateHtml(entryPoint) {
  const html = fs.readFileSync(entryPoint, 'utf8');

  if (!/<html[\s>]/i.test(html)) {
    addError('HTML entry point does not contain an HTML root element.');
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
      addError('Production HTML contains an HTTP script reference.');
    }

    if (/<link[^>]+href=["']http:\/\//i.test(html)) {
      addError('Production HTML contains an HTTP stylesheet reference.');
    }

    if (/console\.(?:log|debug)\s*\(/.test(html)) {
      addWarning('Production HTML contains console logging.');
    }
  }

  return html;
}

function validateAssetReferences(html, sourcePath) {
  const references = [
    ...html.matchAll(
      /(?:src|href)=["']([^"'#]+)["']/gi,
    ),
  ];

  const missing = [];

  for (const match of references) {
    const reference = match[1].trim();

    if (
      !reference ||
      reference.startsWith('http://') ||
      reference.startsWith('https://') ||
      reference.startsWith('//') ||
      reference.startsWith('data:') ||
      reference.startsWith('blob:') ||
      reference.startsWith('mailto:') ||
      reference.startsWith('tel:') ||
      reference.startsWith('javascript:')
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
      addWarning(`Invalid encoded asset reference: ${reference}`);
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

    const assetPath = path.resolve(sourcePath, relativePath);

    if (!assetPath.startsWith(`${sourcePath}${path.sep}`)) {
      addError(`Asset reference escapes web source: ${reference}`);
      continue;
    }

    if (!fs.existsSync(assetPath)) {
      missing.push(reference);
    }
  }

  if (missing.length > 0) {
    for (const reference of [...new Set(missing)]) {
      addWarning(`Referenced asset was not found: ${reference}`);
    }
  } else {
    addPassed('No missing local HTML asset references detected.');
  }
}

function validateProductionFiles(files) {
  const fileNames = new Set(
    files.map((file) => file.relativePath),
  );

  const optionalFiles = [
    'manifest.json',
    'robots.txt',
    'favicon.ico',
  ];

  for (const file of optionalFiles) {
    if (fileNames.has(file)) {
      addPassed(`Optional web asset exists: ${file}`);
    }
  }

  if (fileNames.size === 0) {
    addError('Web source directory is empty.');
  }

  const prohibitedExtensions = [
    '.pem',
    '.key',
    '.p12',
    '.pfx',
  ];

  for (const file of files) {
    if (
      prohibitedExtensions.includes(
        path.extname(file.relativePath).toLowerCase(),
      )
    ) {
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

function calculateDirectorySize(files) {
  return files.reduce(
    (total, file) => total + file.size,
    0,
  );
}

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
    );
  }
}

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
      OPTIONS.source,
    ),
    outputDirectory: path.relative(
      MOBILE_ROOT,
      OPTIONS.output,
    ),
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

  addPassed('Staging manifest generated.');
}

function printReport(stage, files = []) {
  const failed =
    results.errors.length > 0 ||
    (STRICT && results.warnings.length > 0);

  const report = {
    application: APP.name,
    version: APP.version,
    stage,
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

  console.log('\nMEDORBITS GLOBAL -- WEB STAGING');
  console.log('='.repeat(56));
  console.log(`Application: ${APP.name}`);
  console.log(`Version: ${APP.version}`);
  console.log(`Stage: ${stage}`);

  console.log('\nPASSED');
  for (const message of results.passed) {
    console.log(`  PASS  ${message}`);
  }

  console.log('\nWARNINGS');
  if (!results.warnings.length) {
    console.log('  None');
  }

  for (const message of results.warnings) {
    console.log(`  WARN  ${message}`);
  }

  console.log('\nERRORS');
  if (!results.errors.length) {
    console.log('  None');
  }

  for (const message of results.errors) {
    console.log(`  FAIL  ${message}`);
  }

  console.log('\nSUMMARY');
  console.log('-'.repeat(56));
  console.log(`Files:    ${files.length}`);
  console.log(`Size:     ${calculateDirectorySize(files)} bytes`);
  console.log(`Warnings: ${results.warnings.length}`);
  console.log(`Errors:   ${results.errors.length}`);
  console.log(`Status:   ${failed ? 'FAILED' : 'PASSED'}`);
  console.log('='.repeat(56));

  return failed;
}

function showHelp() {
  console.log(`
MedOrbits Global -- Web Staging

Options:
  --source <path>   Web source directory (default: www)
  --output <path>   Staging destination (default: .staging/web)
  --production      Enable production checks
  --strict          Treat warnings as errors
  --clean           Remove the staging destination before copying
  --json            Output JSON report
  --help, -h        Show help

Examples:
  node scripts/stage-web.mjs
  node scripts/stage-web.mjs --production --strict
  node scripts/stage-web.mjs --source www --output .staging/web
  node scripts/stage-web.mjs --clean
`);
}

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
  } catch (error) {
    addError(error.message);
    process.exitCode = 1;
    return;
  }

  const relativeSource = path.relative(
    MOBILE_ROOT,
    sourcePath,
  );

  const relativeOutput = path.relative(
    MOBILE_ROOT,
    outputPath,
  );

  if (
    relativeSource === relativeOutput ||
    relativeOutput.startsWith(`${relativeSource}${path.sep}`)
  ) {
    addError('Staging output cannot be inside the source directory.');
    process.exitCode = 1;
    return;
  }

  const outputParent = path.dirname(outputPath);

  if (
    fs.existsSync(outputPath) &&
    fs.realpathSync(outputPath) === fs.realpathSync(MOBILE_ROOT)
  ) {
    addError('Staging output cannot be the project root.');
    process.exitCode = 1;
    return;
  }

  if (!fs.existsSync(outputParent)) {
    fs.mkdirSync(outputParent, {
      recursive: true,
    });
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
      const failed = printReport(
        PRODUCTION ? 'production' : 'development',
        files,
      );

      process.exitCode = failed ? 1 : 0;
      return;
    }

    if (fs.existsSync(outputPath)) {
      if (!CLEAN) {
        throw new Error(
          'Staging destination already exists. Use --clean to replace it.',
        );
      }

      fs.rmSync(outputPath, {
        recursive: true,
        force: true,
      });

      addPassed('Existing staging directory removed.');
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

    const failed = printReport(
      PRODUCTION ? 'production' : 'development',
    );

    process.exitCode = failed ? 1 : 0;
  }
}

main();
