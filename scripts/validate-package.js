#!/usr/bin/env node

/**
 * MedOrbits -- npm Lockfile Validator
 *
 * File: /scripts/validate-lockfile.js
 * Version: 1.0.0
 * Policy: MO-NODE-LOCK-001
 *
 * Purpose:
 *   - Validate package.json and package-lock.json.
 *   - Detect missing or malformed lockfiles.
 *   - Verify lockfile version compatibility.
 *   - Check root package metadata consistency.
 *   - Validate dependency declarations.
 *   - Detect invalid package entries.
 *   - Verify resolved package integrity metadata.
 *   - Support root and API package validation.
 *
 * Usage:
 *   node scripts/validate-lockfile.js
 *   node scripts/validate-lockfile.js --root .
 *   node scripts/validate-lockfile.js --root api
 *   node scripts/validate-lockfile.js --all
 *
 * Dependencies:
 *   Node.js built-in modules only.
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const process = require('node:process');

const SCRIPT_VERSION = '1.0.0';

const MINIMUM_LOCKFILE_VERSION = 2;
const MAXIMUM_LOCKFILE_VERSION = 3;

const REQUIRED_FILES = Object.freeze({
  manifest: 'package.json',
  lockfile: 'package-lock.json',
});

const VALID_MODES = Object.freeze(['root', 'all']);

const results = {
  checked: 0,
  passed: 0,
  failed: 0,
  warnings: 0,
  errors: [],
  warningMessages: [],
};

/**
 * Parse command-line arguments.
 *
 * @param {string[]} args
 * @returns {{ root: string, all: boolean }}
 */
function parseArguments(args) {
  let root = process.cwd();
  let all = false;

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];

    if (argument === '--root') {
      const value = args[index + 1];

      if (!value || value.startsWith('--')) {
        throw new Error('--root requires a directory path.');
      }

      root = path.resolve(process.cwd(), value);
      index += 1;
      continue;
    }

    if (argument === '--all') {
      all = true;
      continue;
    }

    if (argument === '--help' || argument === '-h') {
      printUsage();
      process.exit(0);
    }

    throw new Error(`Unknown argument: ${argument}`);
  }

  return { root, all };
}

/**
 * Display usage information.
 */
function printUsage() {
  console.log(`
MedOrbits npm Lockfile Validator

Usage:
  node scripts/validate-lockfile.js [options]

Options:
  --root <directory>  Validate a specific package directory.
  --all               Validate root and API package directories.
  --help, -h           Display this help message.

Examples:
  node scripts/validate-lockfile.js
  node scripts/validate-lockfile.js --root api
  node scripts/validate-lockfile.js --all
`);
}

/**
 * Record a validation result.
 *
 * @param {string} message
 */
function pass(message) {
  results.checked += 1;
  results.passed += 1;
  console.log(`[PASS] ${message}`);
}

/**
 * Record a warning.
 *
 * @param {string} message
 */
function warn(message) {
  results.warnings += 1;
  results.warningMessages.push(message);
  console.warn(`[WARN] ${message}`);
}

/**
 * Record a validation failure.
 *
 * @param {string} message
 */
function fail(message) {
  results.checked += 1;
  results.failed += 1;
  results.errors.push(message);
  console.error(`[FAIL] ${message}`);
}

/**
 * Read and parse a JSON file.
 *
 * @param {string} filePath
 * @returns {object | null}
 */
function readJson(filePath) {
  try {
    const content = fs.readFileSync(filePath, 'utf8');

    if (!content.trim()) {
      throw new Error('File is empty.');
    }

    return JSON.parse(content);
  } catch (error) {
    fail(
      `${path.relative(process.cwd(), filePath)}: ${error.message}`,
    );

    return null;
  }
}

/**
 * Check whether a value is a non-empty string.
 *
 * @param {unknown} value
 * @returns {boolean}
 */
function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Validate package manifest metadata.
 *
 * @param {object} manifest
 * @param {string} directory
 * @returns {boolean}
 */
function validateManifest(manifest, directory) {
  let valid = true;

  if (!isNonEmptyString(manifest.name)) {
    fail(`${directory}: package.json is missing a valid name.`);
    valid = false;
  } else {
    pass(`${directory}: package name is valid.`);
  }

  if (!isNonEmptyString(manifest.version)) {
    fail(`${directory}: package.json is missing a valid version.`);
    valid = false;
  } else {
    pass(`${directory}: package version is present.`);
  }

  if (
    manifest.dependencies !== undefined &&
    (typeof manifest.dependencies !== 'object' ||
      manifest.dependencies === null ||
      Array.isArray(manifest.dependencies))
  ) {
    fail(`${directory}: dependencies must be an object.`);
    valid = false;
  }

  if (
    manifest.devDependencies !== undefined &&
    (typeof manifest.devDependencies !== 'object' ||
      manifest.devDependencies === null ||
      Array.isArray(manifest.devDependencies))
  ) {
    fail(`${directory}: devDependencies must be an object.`);
    valid = false;
  }

  if (
    manifest.optionalDependencies !== undefined &&
    (typeof manifest.optionalDependencies !== 'object' ||
      manifest.optionalDependencies === null ||
      Array.isArray(manifest.optionalDependencies))
  ) {
    fail(`${directory}: optionalDependencies must be an object.`);
    valid = false;
  }

  if (
    manifest.peerDependencies !== undefined &&
    (typeof manifest.peerDependencies !== 'object' ||
      manifest.peerDependencies === null ||
      Array.isArray(manifest.peerDependencies))
  ) {
    fail(`${directory}: peerDependencies must be an object.`);
    valid = false;
  }

  return valid;
}

/**
 * Validate dependency declarations.
 *
 * @param {object} manifest
 * @param {string} directory
 */
function validateDependencyDeclarations(manifest, directory) {
  const dependencySections = [
    'dependencies',
    'devDependencies',
    'optionalDependencies',
    'peerDependencies',
  ];

  for (const section of dependencySections) {
    const dependencies = manifest[section] || {};

    for (const [name, version] of Object.entries(dependencies)) {
      if (!isNonEmptyString(name) || !isNonEmptyString(version)) {
        fail(
          `${directory}: invalid dependency declaration in ${section}.`,
        );
      }
    }
  }

  pass(`${directory}: dependency declarations inspected.`);
}

/**
 * Validate lockfile format and metadata.
 *
 * @param {object} manifest
 * @param {object} lockfile
 * @param {string} directory
 * @returns {boolean}
 */
function validateLockfileMetadata(manifest, lockfile, directory) {
  let valid = true;

  if (
    !Number.isInteger(lockfile.lockfileVersion) ||
    lockfile.lockfileVersion < MINIMUM_LOCKFILE_VERSION ||
    lockfile.lockfileVersion > MAXIMUM_LOCKFILE_VERSION
  ) {
    fail(
      `${directory}: unsupported lockfileVersion. Expected ${MINIMUM_LOCKFILE_VERSION} or ${MAXIMUM_LOCKFILE_VERSION}.`,
    );

    valid = false;
  } else {
    pass(
      `${directory}: lockfile version ${lockfile.lockfileVersion} is supported.`,
    );
  }

  if (lockfile.name !== manifest.name) {
    fail(
      `${directory}: package name mismatch between manifest and lockfile.`,
    );

    valid = false;
  } else {
    pass(`${directory}: package name matches lockfile.`);
  }

  if (lockfile.version !== manifest.version) {
    fail(
      `${directory}: package version mismatch between manifest and lockfile.`,
    );

    valid = false;
  } else {
    pass(`${directory}: package version matches lockfile.`);
  }

  if (
    !lockfile.packages ||
    typeof lockfile.packages !== 'object' ||
    Array.isArray(lockfile.packages)
  ) {
    fail(`${directory}: lockfile packages field is missing or invalid.`);
    valid = false;
  } else {
    pass(`${directory}: lockfile package map is valid.`);
  }

  return valid;
}

/**
 * Compare root package dependency declarations with lockfile metadata.
 *
 * @param {object} manifest
 * @param {object} lockfile
 * @param {string} directory
 */
function validateRootDependencies(manifest, lockfile, directory) {
  const rootPackage = lockfile.packages?.[''];

  if (!rootPackage || typeof rootPackage !== 'object') {
    fail(`${directory}: lockfile root package entry is missing.`);
    return;
  }

  pass(`${directory}: lockfile root package entry exists.`);

  if (
    rootPackage.name !== manifest.name ||
    rootPackage.version !== manifest.version
  ) {
    fail(`${directory}: root package metadata is inconsistent.`);
  } else {
    pass(`${directory}: root package metadata matches.`);
  }

  const sections = [
    'dependencies',
    'devDependencies',
    'optionalDependencies',
    'peerDependencies',
  ];

  for (const section of sections) {
    const declared = manifest[section] || {};
    const locked = rootPackage[section] || {};

    for (const [name, version] of Object.entries(declared)) {
      if (locked[name] !== version) {
        fail(
          `${directory}: ${section}.${name} does not match package-lock.json.`,
        );
      }
    }

    for (const name of Object.keys(locked)) {
      if (!Object.hasOwn(declared, name)) {
        fail(
          `${directory}: unexpected ${section} entry "${name}" in lockfile root metadata.`,
        );
      }
    }
  }

  pass(`${directory}: root dependency declarations inspected.`);
}

/**
 * Validate package entries in the lockfile.
 *
 * @param {object} lockfile
 * @param {string} directory
 */
function validatePackageEntries(lockfile, directory) {
  const packages = lockfile.packages;

  if (!packages || typeof packages !== 'object') {
    return;
  }

  let packageCount = 0;

  for (const [packagePath, metadata] of Object.entries(packages)) {
    if (packagePath === '') {
      continue;
    }

    packageCount += 1;

    if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
      fail(`${directory}: invalid package entry "${packagePath}".`);
      continue;
    }

    if (
      metadata.version !== undefined &&
      !isNonEmptyString(metadata.version)
    ) {
      fail(`${directory}: invalid version in "${packagePath}".`);
    }

    if (
      metadata.resolved !== undefined &&
      !isNonEmptyString(metadata.resolved)
    ) {
      fail(`${directory}: invalid resolved URL in "${packagePath}".`);
    }

    if (
      metadata.integrity !== undefined &&
      !isNonEmptyString(metadata.integrity)
    ) {
      fail(`${directory}: invalid integrity field in "${packagePath}".`);
    }

    if (
      metadata.resolved &&
      /^https?:\/\//i.test(metadata.resolved) &&
      !metadata.integrity
    ) {
      warn(
        `${directory}: registry package "${packagePath}" has no integrity field.`,
      );
    }
  }

  pass(
    `${directory}: inspected ${packageCount} locked package entries.`,
  );
}

/**
 * Validate one npm project directory.
 *
 * @param {string} directory
 * @returns {boolean}
 */
function validateProject(directory) {
  const manifestPath = path.join(directory, REQUIRED_FILES.manifest);
  const lockfilePath = path.join(directory, REQUIRED_FILES.lockfile);

  const relativeDirectory =
    path.relative(process.cwd(), directory) || '.';

  console.log(`\nProject: ${relativeDirectory}`);
  console.log('----------------------------------------');

  if (!fs.existsSync(manifestPath)) {
    fail(`${relativeDirectory}: package.json is missing.`);
    return false;
  }

  if (!fs.statSync(manifestPath).isFile()) {
    fail(`${relativeDirectory}: package.json is not a regular file.`);
    return false;
  }

  if (!fs.existsSync(lockfilePath)) {
    fail(`${relativeDirectory}: package-lock.json is missing.`);
    console.error(
      '[ACTION] Generate the lockfile using npm install --package-lock-only.',
    );
    return false;
  }

  if (!fs.statSync(lockfilePath).isFile()) {
    fail(`${relativeDirectory}: package-lock.json is not a regular file.`);
    return false;
  }

  const manifest = readJson(manifestPath);
  const lockfile = readJson(lockfilePath);

  if (!manifest || !lockfile) {
    return false;
  }

  const manifestValid = validateManifest(manifest, relativeDirectory);

  validateDependencyDeclarations(manifest, relativeDirectory);

  const lockfileValid = validateLockfileMetadata(
    manifest,
    lockfile,
    relativeDirectory,
  );

  if (!manifestValid || !lockfileValid) {
    return false;
  }

  validateRootDependencies(manifest, lockfile, relativeDirectory);
  validatePackageEntries(lockfile, relativeDirectory);

  return true;
}

/**
 * Print final validation summary.
 */
function printSummary() {
  console.log('\n========================================');
  console.log('MedOrbits Lockfile Validation Summary');
  console.log('========================================');
  console.log(`Validator version: ${SCRIPT_VERSION}`);
  console.log(`Checks completed:  ${results.checked}`);
  console.log(`Passed:            ${results.passed}`);
  console.log(`Failed:            ${results.failed}`);
  console.log(`Warnings:          ${results.warnings}`);
  console.log('----------------------------------------');

  if (results.failed > 0) {
    console.error('[RESULT] VALIDATION FAILED');

    console.error('\nFailure details:');

    for (const error of results.errors) {
      console.error(`- ${error}`);
    }
  } else {
    console.log('[RESULT] VALIDATION PASSED');
  }

  if (results.warningMessages.length > 0) {
    console.warn('\nWarnings:');

    for (const warning of results.warningMessages) {
      console.warn(`- ${warning}`);
    }
  }

  console.log('========================================\n');
}

/**
 * Main entry point.
 *
 * @returns {number}
 */
function main() {
  console.log('\nMedOrbits npm Lockfile Validator');
  console.log(`Version: ${SCRIPT_VERSION}`);

  let options;

  try {
    options = parseArguments(process.argv.slice(2));
  } catch (error) {
    console.error(`[ERROR] ${error.message}`);
    printUsage();
    return 2;
  }

  if (!fs.existsSync(options.root) || !fs.statSync(options.root).isDirectory()) {
    console.error(`[ERROR] Project directory does not exist: ${options.root}`);
    return 2;
  }

  if (options.all) {
    const projects = [
      options.root,
      path.join(options.root, 'api'),
    ];

    for (const project of projects) {
      validateProject(project);
    }
  } else {
    validateProject(options.root);
  }

  printSummary();

  return results.failed > 0 ? 1 : 0;
}

process.exitCode = main();
