
#!/usr/bin/env node

'use strict';

/**
 * MedOrbits npm Lockfile Consistency Validator
 * File: tools/validate-lockfiles.js
 * Version: 2.0.0
 *
 * Requirements:
 *   Node.js >= 22
 *
 * Usage:
 *   node tools/validate-lockfiles.js
 *   node tools/validate-lockfiles.js --strict
 *   node tools/validate-lockfiles.js --help
 *   node tools/validate-lockfiles.js --version
 *
 * Validation:
 *   - Root package.json and package-lock.json.
 *   - API package.json and package-lock.json when configured.
 *   - Lockfile versions 2 and 3.
 *   - Package name and version consistency.
 *   - Declared dependency map consistency.
 *   - Root package metadata.
 *
 * Safety:
 *   - Read-only.
 *   - Does not install dependencies.
 *   - Does not invoke npm.
 *   - Does not invoke a shell.
 *   - Rejects symbolic links.
 *   - Rejects paths outside the repository.
 */

const fs = require('node:fs');
const path = require('node:path');

const ROOT = fs.realpathSync(
  path.resolve(__dirname, '..')
);

const VERSION = '2.0.0';

const TARGETS = Object.freeze([
  {
    label: 'Root',
    directory: '.',
    required: true,
  },
  {
    label: 'API',
    directory: 'api',
    required: false,
  },
]);

const DEPENDENCY_FIELDS = Object.freeze([
  'dependencies',
  'devDependencies',
  'optionalDependencies',
  'peerDependencies',
]);

const SUPPORTED_LOCKFILE_VERSIONS = new Set([2, 3]);

const results = {
  checked: 0,
  passed: 0,
  failed: 0,
  skipped: 0,
};

const failures = [];
const skips = [];

let strictMode = false;

function printHelp() {
  console.log(`
MedOrbits npm Lockfile Consistency Validator v${VERSION}

Usage:
  node tools/validate-lockfiles.js [options]

Options:
  --strict       Treat optional missing manifests as failures.
  --help, -h     Display help.
  --version      Display version.

Targets:
  Root: package.json + package-lock.json
  API:  api/package.json + api/package-lock.json

Validation:
  - Supports npm lockfile versions 2 and 3.
  - Checks package name and version.
  - Checks dependency declarations.
  - Checks lockfile root metadata.
  - Does not install dependencies or modify files.

Exit codes:
  0 = validation passed
  1 = validation failure or strict-mode skip
  2 = configuration or runtime error
`);
}

function isInsideRoot(target) {
  const relative = path.relative(ROOT, target);

  return (
    relative === '' ||
    (
      relative !== '..' &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative)
    )
  );
}

function relativePath(file) {
  return path.relative(ROOT, file)
    .split(path.sep)
    .join('/');
}

function inspectPath(target) {
  if (!isInsideRoot(target)) {
    throw new Error(
      `Path escapes repository root: ${target}`
    );
  }

  const relative = path.relative(ROOT, target);

  let current = ROOT;

  for (const component of relative.split(path.sep).filter(Boolean)) {
    current = path.join(current, component);

    let stat;

    try {
      stat = fs.lstatSync(current);
    } catch (error) {
      if (error.code === 'ENOENT') {
        return {
          exists: false,
          path: current,
        };
      }

      throw new Error(
        `Cannot inspect ${relativePath(current)}: ${error.message}`
      );
    }

    if (stat.isSymbolicLink()) {
      throw new Error(
        `Symbolic links are not permitted: ${relativePath(current)}`
      );
    }
  }

  const realPath = fs.realpathSync(target);

  if (
    !isInsideRoot(realPath) ||
    path.resolve(realPath) !== path.resolve(target)
  ) {
    throw new Error(
      `Resolved path differs from expected path: ${relativePath(target)}`
    );
  }

  return {
    exists: true,
    path: target,
  };
}

function readJson(file) {
  const inspection = inspectPath(file);

  if (!inspection.exists) {
    throw new Error(
      `File not found: ${relativePath(file)}`
    );
  }

  let stat;

  try {
    stat = fs.lstatSync(file);
  } catch (error) {
    throw new Error(
      `Cannot inspect ${relativePath(file)}: ${error.message}`
    );
  }

  if (!stat.isFile()) {
    throw new Error(
      `Not a regular file: ${relativePath(file)}`
    );
  }

  if (stat.size === 0) {
    throw new Error(
      `Empty JSON file: ${relativePath(file)}`
    );
  }

  const MAX_JSON_SIZE = 50 * 1024 * 1024;

  if (stat.size > MAX_JSON_SIZE) {
    throw new Error(
      `JSON file exceeds 50 MB limit: ${relativePath(file)}`
    );
  }

  let content;

  try {
    content = fs.readFileSync(file, 'utf8');
  } catch (error) {
    throw new Error(
      `Cannot read ${relativePath(file)}: ${error.message}`
    );
  }

  try {
    return JSON.parse(content);
  } catch (error) {
    throw new Error(
      `${relativePath(file)}: Invalid JSON: ${error.message}`
    );
  }
}

function isPlainObject(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value)
  );
}

function stable(value) {
  if (Array.isArray(value)) {
    return value.map(stable);
  }

  if (isPlainObject(value)) {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map(key => [key, stable(value[key])])
    );
  }

  return value;
}

function equalJson(left, right) {
  const normalizedLeft = left === undefined
    ? {}
    : left;

  const normalizedRight = right === undefined
    ? {}
    : right;

  return (
    JSON.stringify(stable(normalizedLeft)) ===
    JSON.stringify(stable(normalizedRight))
  );
}

function validateManifestStructure(manifest, label) {
  if (!isPlainObject(manifest)) {
    throw new Error(
      `${label}: package.json must contain a JSON object`
    );
  }

  if (
    typeof manifest.name !== 'string' ||
    !manifest.name.trim()
  ) {
    throw new Error(
      `${label}: package.json is missing a valid name`
    );
  }

  if (
    typeof manifest.version !== 'string' ||
    !manifest.version.trim()
  ) {
    throw new Error(
      `${label}: package.json is missing a valid version`
    );
  }

  for (const field of DEPENDENCY_FIELDS) {
    if (
      manifest[field] !== undefined &&
      !isPlainObject(manifest[field])
    ) {
      throw new Error(
        `${label}: ${field} must be a JSON object`
      );
    }
  }
}

function validateLockStructure(lock, label) {
  if (!isPlainObject(lock)) {
    throw new Error(
      `${label}: package-lock.json must contain a JSON object`
    );
  }

  if (
    !SUPPORTED_LOCKFILE_VERSIONS.has(lock.lockfileVersion)
  ) {
    throw new Error(
      `${label}: unsupported lockfileVersion ${String(lock.lockfileVersion)}; expected 2 or 3`
    );
  }

  if (!isPlainObject(lock.packages)) {
    throw new Error(
      `${label}: lockfile is missing packages metadata`
    );
  }

  const lockRoot = lock.packages[''];

  if (!isPlainObject(lockRoot)) {
    throw new Error(
      `${label}: lockfile is missing packages[""] metadata`
    );
  }

  if (
    typeof lock.name !== 'string' ||
    typeof lock.version !== 'string'
  ) {
    throw new Error(
      `${label}: lockfile name or version metadata is missing`
    );
  }

  return lockRoot;
}

function validateTarget(target) {
  const directory = path.resolve(
    ROOT,
    target.directory
  );

  if (!isInsideRoot(directory)) {
    throw new Error(
      `${target.label}: target directory escapes repository root`
    );
  }

  const directoryInspection = inspectPath(directory);

  if (!directoryInspection.exists) {
    if (target.required) {
      throw new Error(
        `${target.label}: required directory does not exist`
      );
    }

    recordSkip(
      `${target.label}: directory not found`
    );

    return;
  }

  const directoryStat = fs.lstatSync(directory);

  if (!directoryStat.isDirectory()) {
    throw new Error(
      `${target.label}: target is not a directory`
    );
  }

  const manifestPath = path.join(
    directory,
    'package.json'
  );

  const lockPath = path.join(
    directory,
    'package-lock.json'
  );

  const manifestExists = inspectPath(
    manifestPath
  ).exists;

  const lockExists = inspectPath(
    lockPath
  ).exists;

  if (!manifestExists && !lockExists) {
    if (target.required) {
      throw new Error(
        `${target.label}: package.json and package-lock.json are both missing`
      );
    }

    recordSkip(
      `${target.label}: package.json and package-lock.json not found`
    );

    return;
  }

  if (!manifestExists) {
    throw new Error(
      `${target.label}: package.json is missing`
    );
  }

  if (!lockExists) {
    throw new Error(
      `${target.label}: package-lock.json is missing`
    );
  }

  const manifest = readJson(manifestPath);
  const lock = readJson(lockPath);

  validateManifestStructure(
    manifest,
    target.label
  );

  const lockRoot = validateLockStructure(
    lock,
    target.label
  );

  if (
    manifest.name !== lock.name ||
    manifest.name !== lockRoot.name
  ) {
    throw new Error(
      `${target.label}: package name does not match lockfile metadata`
    );
  }

  if (
    manifest.version !== lock.version ||
    manifest.version !== lockRoot.version
  ) {
    throw new Error(
      `${target.label}: package version does not match lockfile metadata`
    );
  }

  for (const field of DEPENDENCY_FIELDS) {
    if (
      !equalJson(
        manifest[field],
        lockRoot[field]
      )
    ) {
      throw new Error(
        `${target.label}: ${field} differs between package.json and package-lock.json`
      );
    }
  }

  recordPass(
    `${target.label}: package manifest and lockfile are consistent (lockfile v${lock.lockfileVersion})`
  );
}

function recordPass(message) {
  results.checked++;
  results.passed++;

  console.log(`[PASS] ${message}`);
}

function recordSkip(message) {
  results.skipped++;
  skips.push(message);

  console.log(`[SKIP] ${message}`);
}

function recordFailure(message) {
  results.failed++;
  failures.push(message);

  console.error(`[FAIL] ${message}`);
}

function validateRoot() {
  const stat = fs.lstatSync(ROOT);

  if (
    stat.isSymbolicLink() ||
    !stat.isDirectory()
  ) {
    throw new Error(
      'Repository root must be a real directory.'
    );
  }
}

function printSummary() {
  console.log('\n============================================================');
  console.log('MedOrbits Lockfile Validation Summary');
  console.log('============================================================');
  console.log(`Checked: ${results.checked}`);
  console.log(`Passed:  ${results.passed}`);
  console.log(`Failed:  ${results.failed}`);
  console.log(`Skipped: ${results.skipped}`);
  console.log('============================================================');

  if (failures.length > 0) {
    console.error('\nFailure details:');

    for (const failure of failures) {
      console.error(` - ${failure}`);
    }
  }

  if (strictMode && results.skipped > 0) {
    console.error(
      '\n[RESULT] FAILED: Strict mode does not allow skipped targets.'
    );

    process.exitCode = 1;
    return;
  }

  if (results.failed > 0) {
    console.error(
      '\n[RESULT] LOCKFILE VALIDATION FAILED.'
    );

    process.exitCode = 1;
    return;
  }

  if (results.skipped > 0) {
    console.log(
      '\n[RESULT] COMPLETED WITH SKIPPED TARGETS.'
    );
  } else {
    console.log(
      '\n[RESULT] ALL CONFIGURED LOCKFILES PASSED.'
    );
  }

  process.exitCode = 0;
}

function main() {
  const args = process.argv.slice(2);

  for (const arg of args) {
    if (arg === '--help' || arg === '-h') {
      printHelp();
      return;
    }

    if (arg === '--version') {
      console.log(
        `MedOrbits Lockfile Validator v${VERSION}`
      );
      return;
    }

    if (arg === '--strict') {
      strictMode = true;
      continue;
    }

    throw new Error(
      `Unknown argument: ${arg}`
    );
  }

  validateRoot();

  console.log('============================================================');
  console.log('MedOrbits npm Lockfile Validation');
  console.log('============================================================');
  console.log(`Repository: ${ROOT}`);
  console.log(`Version:    ${VERSION}`);
  console.log(`Node:       ${process.version}`);
  console.log(`Mode:       ${strictMode ? 'strict' : 'standard'}`);
  console.log('============================================================');

  for (const target of TARGETS) {
    try {
      validateTarget(target);
    } catch (error) {
      recordFailure(error.message);
    }
  }

  printSummary();
}

try {
  main();
} catch (error) {
  console.error(
    `[FATAL] ${error.message}`
  );

  process.exitCode = 2;
}
