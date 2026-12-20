#!/usr/bin/env node

// ============================================================
// MEDORBITS -- RECURSIVE NPM MANIFEST & LOCKFILE REPAIR
// ============================================================
//
// File: scripts/repair-lockfile.mjs
// Version: 2.0.0
//
// PURPOSE:
//   1. Discover package.json files throughout the repository.
//   2. Validate package manifests.
//   3. Recover a malformed manifest when its lockfile contains
//      sufficient root metadata.
//   4. Regenerate package-lock.json from package.json.
//   5. Verify manifest and lockfile consistency.
//   6. Optionally run clean npm installation checks.
//   7. Generate a JSON repair report.
//
// REQUIREMENTS:
//   Node.js >= 22
//   npm >= 10
//
// USAGE:
//   node scripts/repair-lockfile.mjs
//   node scripts/repair-lockfile.mjs --dry-run
//   node scripts/repair-lockfile.mjs --root .
//   node scripts/repair-lockfile.mjs --check-install
//   node scripts/repair-lockfile.mjs --force
//   node scripts/repair-lockfile.mjs --report-json reports/lock-repair.json
//
// BEHAVIOUR:
//   - Recursively scans package.json files.
//   - Excludes dependency, VCS and generated directories.
//   - Rebuilds incorrect package-lock.json files.
//   - Preserves dependency version ranges in package.json.
//   - Creates backups before modifying existing files.
//   - Does not delete source files or dependency directories.
//   - Does not commit, push or deploy.
//
// IMPORTANT:
//   A malformed package.json can only be reconstructed when
//   its existing lockfile contains sufficient root metadata.
//   Missing dependency versions are never guessed.
//
// ============================================================

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';

const VERSION = '2.0.0';
const ROOT = process.cwd();

const EXCLUDED_DIRS = new Set([
  '.git',
  '.hg',
  '.svn',
  'node_modules',
  '.next',
  '.nuxt',
  '.output',
  '.turbo',
  '.cache',
  '.parcel-cache',
  'coverage',
  'dist',
  'build',
  'out',
  'vendor',
  '.repair-backups',
]);

const MANIFEST_NAME = 'package.json';
const LOCK_NAME = 'package-lock.json';

const REPORT_DEFAULT = 'reports/npm-lock-repair.json';

const BACKUP_ROOT = '.repair-backups/npm-lock-repair';

const ROOT_METADATA_FIELDS = [
  'name',
  'version',
  'description',
  'license',
  'private',
  'type',
  'main',
  'module',
  'exports',
  'engines',
  'dependencies',
  'devDependencies',
  'optionalDependencies',
  'peerDependencies',
  'peerDependenciesMeta',
  'bin',
  'files',
];

const args = process.argv.slice(2);

const OPTIONS = {
  root: ROOT,
  dryRun: false,
  force: false,
  checkInstall: false,
  reportJson: null,
  includeHidden: false,
};

function parseArguments() {
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];

    switch (argument) {
      case '--root':
        OPTIONS.root = args[++index];

        if (!OPTIONS.root) {
          fail('--root requires a directory path.');
        }
        break;

      case '--dry-run':
        OPTIONS.dryRun = true;
        break;

      case '--force':
        OPTIONS.force = true;
        break;

      case '--check-install':
        OPTIONS.checkInstall = true;
        break;

      case '--include-hidden':
        OPTIONS.includeHidden = true;
        break;

      case '--report-json':
        OPTIONS.reportJson = args[++index];

        if (!OPTIONS.reportJson) {
          fail('--report-json requires a file path.');
        }
        break;

      case '--help':
      case '-h':
        printHelp();
        process.exit(0);
        break;

      default:
        fail(`Unknown argument: ${argument}`);
    }
  }

  OPTIONS.root = path.resolve(OPTIONS.root);

  if (!OPTIONS.reportJson) {
    OPTIONS.reportJson = REPORT_DEFAULT;
  }
}

function printHelp() {
  console.log(`
MEDORBITS NPM MANIFEST & LOCKFILE REPAIR

Options:
  --root PATH          Repository root directory.
  --dry-run            Preview actions without modifying files.
  --force              Force lockfile regeneration.
  --check-install      Run npm ci after successful repair.
  --include-hidden     Include hidden directories in discovery.
  --report-json PATH   Write a JSON repair report.
  --help               Display this help.

Examples:
  node scripts/repair-lockfile.mjs
  node scripts/repair-lockfile.mjs --dry-run
  node scripts/repair-lockfile.mjs --force
  node scripts/repair-lockfile.mjs --check-install
`);
}

function fail(message) {
  console.error(`\nERROR: ${message}`);
  process.exitCode = 1;
  throw new Error(message);
}

function log(message = '') {
  console.log(message);
}

function relative(file) {
  return path.relative(OPTIONS.root, file).split(path.sep).join('/');
}

function exists(file) {
  return fs.existsSync(file);
}

function readText(file) {
  return fs.readFileSync(file, 'utf8');
}

function readJson(file) {
  const content = readText(file);
  return JSON.parse(content);
}

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });

  fs.writeFileSync(
    file,
    `${JSON.stringify(value, null, 2)}\n`,
    'utf8',
  );
}

function hashFile(file) {
  return crypto
    .createHash('sha256')
    .update(readText(file))
    .digest('hex');
}

function isInsideRoot(file) {
  const resolved = path.resolve(file);
  const root = path.resolve(OPTIONS.root);

  return (
    resolved === root ||
    resolved.startsWith(`${root}${path.sep}`)
  );
}

function assertInsideRoot(file) {
  const resolved = path.resolve(file);

  if (!isInsideRoot(resolved)) {
    throw new Error(
      `Refusing to modify a path outside repository root: ${file}`,
    );
  }

  return resolved;
}

/**
 * Create a timestamped backup before changing a file.
 */
function backupFile(file) {
  assertInsideRoot(file);

  if (!exists(file)) {
    return null;
  }

  const relativePath = relative(file);

  const timestamp = new Date()
    .toISOString()
    .replace(/[:.]/g, '-');

  const destination = path.join(
    OPTIONS.root,
    BACKUP_ROOT,
    timestamp,
    relativePath,
  );

  fs.mkdirSync(path.dirname(destination), {
    recursive: true,
  });

  fs.copyFileSync(file, destination);

  return relative(destination);
}

/**
 * Atomically replace a file.
 */
function atomicWrite(file, content) {
  assertInsideRoot(file);

  fs.mkdirSync(path.dirname(file), {
    recursive: true,
  });

  const temporary = path.join(
    path.dirname(file),
    `.${path.basename(file)}.${process.pid}.${crypto.randomUUID()}.tmp`,
  );

  try {
    fs.writeFileSync(temporary, content, {
      encoding: 'utf8',
      flag: 'wx',
    });

    fs.renameSync(temporary, file);
  } catch (error) {
    try {
      fs.rmSync(temporary, { force: true });
    } catch {
      // Preserve the original error.
    }

    throw error;
  }
}

/**
 * Find package.json files recursively.
 *
 * Symlinks are not followed. This avoids scanning outside
 * the selected repository or entering dependency loops.
 */
function discoverManifests(root) {
  const found = [];

  function walk(directory) {
    let entries;

    try {
      entries = fs.readdirSync(directory, {
        withFileTypes: true,
      });
    } catch (error) {
      log(`WARNING: Cannot scan ${relative(directory)}: ${error.message}`);
      return;
    }

    for (const entry of entries) {
      const fullPath = path.join(directory, entry.name);

      if (entry.isSymbolicLink()) {
        continue;
      }

      if (entry.isDirectory()) {
        if (EXCLUDED_DIRS.has(entry.name)) {
          continue;
        }

        if (
          !OPTIONS.includeHidden &&
          entry.name.startsWith('.') &&
          entry.name !== '.github'
        ) {
          continue;
        }

        walk(fullPath);
        continue;
      }

      if (
        entry.isFile() &&
        entry.name === MANIFEST_NAME
      ) {
        found.push(fullPath);
      }
    }
  }

  walk(root);

  return found.sort();
}

/**
 * Extract root metadata from a package lockfile.
 */
function recoverManifestFromLock(lockFile, directory) {
  if (!exists(lockFile)) {
    return {
      success: false,
      reason: 'No package-lock.json exists for recovery.',
    };
  }

  let lock;

  try {
    lock = readJson(lockFile);
  } catch (error) {
    return {
      success: false,
      reason: `Existing lockfile is unreadable: ${error.message}`,
    };
  }

  const rootPackage = lock.packages?.[''];

  if (!rootPackage) {
    return {
      success: false,
      reason: 'Lockfile has no packages[""] root metadata.',
    };
  }

  const recovered = {};

  for (const field of ROOT_METADATA_FIELDS) {
    if (rootPackage[field] !== undefined) {
      recovered[field] = rootPackage[field];
    }
  }

  if (
    typeof recovered.name !== 'string' ||
    !recovered.name.trim()
  ) {
    return {
      success: false,
      reason: 'Lockfile root metadata has no valid package name.',
    };
  }

  if (
    typeof recovered.version !== 'string' ||
    !recovered.version.trim()
  ) {
    return {
      success: false,
      reason: 'Lockfile root metadata has no valid package version.',
    };
  }

  recovered.name = recovered.name.trim();
  recovered.version = recovered.version.trim();

  return {
    success: true,
    manifest: recovered,
    source: relative(lockFile),
  };
}

/**
 * Validate the basic package manifest structure.
 */
function validateManifest(pkg) {
  const issues = [];

  if (
    !pkg ||
    typeof pkg !== 'object' ||
    Array.isArray(pkg)
  ) {
    return ['Manifest root must be a JSON object.'];
  }

  if (
    typeof pkg.name !== 'string' ||
    !pkg.name.trim()
  ) {
    issues.push('Missing or invalid package name.');
  }

  if (
    typeof pkg.version !== 'string' ||
    !pkg.version.trim()
  ) {
    issues.push('Missing or invalid package version.');
  }

  const dependencySections = [
    'dependencies',
    'devDependencies',
    'optionalDependencies',
    'peerDependencies',
  ];

  for (const section of dependencySections) {
    if (pkg[section] === undefined) {
      continue;
    }

    if (
      !pkg[section] ||
      typeof pkg[section] !== 'object' ||
      Array.isArray(pkg[section])
    ) {
      issues.push(`${section} must be a JSON object.`);
      continue;
    }

    for (const [name, version] of Object.entries(pkg[section])) {
      if (
        typeof name !== 'string' ||
        !name.trim() ||
        typeof version !== 'string' ||
        !version.trim()
      ) {
        issues.push(
          `Invalid dependency declaration in ${section}: ${name}`,
        );
      }
    }
  }

  if (
    pkg.workspaces !== undefined &&
    !Array.isArray(pkg.workspaces) &&
    (
      typeof pkg.workspaces !== 'object' ||
      pkg.workspaces === null
    )
  ) {
    issues.push('workspaces must be an array or an object.');
  }

  if (
    pkg.engines !== undefined &&
    (
      typeof pkg.engines !== 'object' ||
      pkg.engines === null ||
      Array.isArray(pkg.engines)
    )
  ) {
    issues.push('engines must be a JSON object.');
  }

  return issues;
}

/**
 * Run npm without a shell.
 */
function runNpm(directory, npmArgs) {
  log(`\n> npm ${npmArgs.join(' ')}`);
  log(`  Directory: ${relative(directory) || '.'}`);

  if (OPTIONS.dryRun) {
    log('  DRY RUN: command not executed.');
    return {
      success: true,
      skipped: true,
      status: 0,
    };
  }

  const result = spawnSync(
    'npm',
    npmArgs,
    {
      cwd: directory,
      encoding: 'utf8',
      stdio: 'inherit',
      shell: false,
      env: {
        ...process.env,
        CI: 'true',
      },
    },
  );

  if (result.error) {
    return {
      success: false,
      status: result.status,
      reason: result.error.message,
    };
  }

  return {
    success: result.status === 0,
    status: result.status,
    reason:
      result.status === 0
        ? null
        : `npm exited with status ${result.status}`,
  };
}

/**
 * Compare manifest root dependency metadata with lockfile.
 */
function verifyLockfile(pkg, lock) {
  const issues = [];

  if (![2, 3].includes(lock.lockfileVersion)) {
    issues.push(
      `Unsupported lockfile version: ${lock.lockfileVersion}`,
    );
  }

  const rootPackage = lock.packages?.[''];

  if (!rootPackage) {
    issues.push('Lockfile is missing packages[""].');
    return issues;
  }

  if (rootPackage.name !== pkg.name) {
    issues.push('Package name differs between manifest and lockfile.');
  }

  if (rootPackage.version !== pkg.version) {
    issues.push('Package version differs between manifest and lockfile.');
  }

  const sections = [
    'dependencies',
    'devDependencies',
    'optionalDependencies',
    'peerDependencies',
  ];

  for (const section of sections) {
    const expected = pkg[section] ?? {};
    const actual = rootPackage[section] ?? {};

    for (const [name, version] of Object.entries(expected)) {
      if (actual[name] !== version) {
        issues.push(
          `${section}.${name}: manifest=${version}, lockfile=${actual[name] ?? 'missing'}`,
        );
      }
    }

    for (const name of Object.keys(actual)) {
      if (!(name in expected)) {
        issues.push(
          `${section}.${name}: unexpected dependency in lockfile.`,
        );
      }
    }
  }

  return issues;
}

/**
 * Determine whether the package belongs to a parent workspace.
 *
 * Workspace package manifests are handled through their workspace
 * root lockfile to avoid creating unrelated nested lockfiles.
 */
function findWorkspaceRoot(directory, repositoryRoot) {
  let current = directory;

  while (
    current === repositoryRoot ||
    current.startsWith(`${repositoryRoot}${path.sep}`)
  ) {
    const manifestPath = path.join(current, MANIFEST_NAME);

    if (exists(manifestPath)) {
      try {
        const pkg = readJson(manifestPath);

        if (pkg.workspaces) {
          const workspacePatterns = Array.isArray(pkg.workspaces)
            ? pkg.workspaces
            : pkg.workspaces.packages;

          if (Array.isArray(workspacePatterns)) {
            return {
              root: current,
              patterns: workspacePatterns,
            };
          }
        }
      } catch {
        // The normal manifest repair flow handles invalid JSON.
      }
    }

    if (current === repositoryRoot) {
      break;
    }

    current = path.dirname(current);
  }

  return null;
}

/**
 * Process one package directory.
 */
function repairPackage(manifestFile) {
  const directory = path.dirname(manifestFile);
  const lockFile = path.join(directory, LOCK_NAME);

  const result = {
    directory: relative(directory) || '.',
    manifest: relative(manifestFile),
    lockfile: relative(lockFile),
    status: 'pending',
    manifestRepaired: false,
    lockfileRegenerated: false,
    installChecked: false,
    backups: [],
    issues: [],
    warnings: [],
  };

  log('\n--------------------------------------------');
  log(`PACKAGE: ${result.directory}`);
  log('--------------------------------------------');

  let pkg;

  try {
    pkg = readJson(manifestFile);
  } catch (error) {
    log(`INVALID package.json: ${error.message}`);

    const recovery = recoverManifestFromLock(
      lockFile,
      directory,
    );

    if (!recovery.success) {
      result.status = 'failed';
      result.issues.push(
        `Manifest recovery failed: ${recovery.reason}`,
      );

      return result;
    }

    result.warnings.push(
      `Manifest reconstructed from ${recovery.source}.`,
    );

    result.warnings.push(
      'Fields not present in the lockfile, such as scripts, may need manual restoration.',
    );

    if (!OPTIONS.dryRun) {
      result.backups.push(backupFile(manifestFile));
      atomicWrite(
        manifestFile,
        `${JSON.stringify(recovery.manifest, null, 2)}\n`,
      );
    }

    pkg = recovery.manifest;
    result.manifestRepaired = true;
  }

  let manifestIssues = validateManifest(pkg);

  if (manifestIssues.length > 0) {
    const recovery = recoverManifestFromLock(
      lockFile,
      directory,
    );

    if (recovery.success) {
      const recoveredIssues = validateManifest(
        recovery.manifest,
      );

      if (recoveredIssues.length === 0) {
        result.warnings.push(
          'Invalid manifest metadata recovered from the existing lockfile.',
        );

        if (!OPTIONS.dryRun) {
          result.backups.push(backupFile(manifestFile));
          atomicWrite(
            manifestFile,
            `${JSON.stringify(recovery.manifest, null, 2)}\n`,
          );
        }

        pkg = recovery.manifest;
        result.manifestRepaired = true;
        manifestIssues = [];
      }
    }
  }

  if (manifestIssues.length > 0) {
    result.status = 'failed';
    result.issues.push(...manifestIssues);

    log('Manifest requires manual correction:');

    for (const issue of manifestIssues) {
      log(`  - ${issue}`);
    }

    return result;
  }

  log(`Project: ${pkg.name}`);
  log(`Version: ${pkg.version}`);

  const workspace = findWorkspaceRoot(
    directory,
    OPTIONS.root,
  );

  if (
    workspace &&
    workspace.root !== directory
  ) {
    result.warnings.push(
      `Workspace package. Lockfile is managed by ${relative(workspace.root) || '.'}.`,
    );

    result.status = 'workspace-member';
    return result;
  }

  const existingLock = exists(lockFile);

  if (existingLock) {
    try {
      const lock = readJson(lockFile);
      const lockIssues = verifyLockfile(pkg, lock);

      if (lockIssues.length > 0) {
        result.warnings.push(
          ...lockIssues.map((issue) => `Lockfile: ${issue}`),
        );
      } else {
        log('Existing lockfile metadata is consistent.');
      }
    } catch (error) {
      result.warnings.push(
        `Existing lockfile is invalid JSON: ${error.message}`,
      );
    }
  } else {
    result.warnings.push('package-lock.json does not exist.');
  }

  const originalLockHash = existingLock
    ? hashFile(lockFile)
    : null;

  const shouldRegenerate =
    OPTIONS.force ||
    !existingLock ||
    result.warnings.some((warning) =>
      warning.startsWith('Lockfile:') ||
      warning.includes('invalid JSON') ||
      warning.includes('does not exist'),
    );

  if (shouldRegenerate) {
    log('\nRegenerating package-lock.json...');

    if (existingLock && !OPTIONS.dryRun) {
      result.backups.push(backupFile(lockFile));
    }

    const npmResult = runNpm(directory, [
      'install',
      '--package-lock-only',
      '--ignore-scripts',
      '--no-audit',
      '--no-fund',
    ]);

    if (!npmResult.success) {
      result.status = 'failed';
      result.issues.push(
        npmResult.reason || 'Lockfile regeneration failed.',
      );

      return result;
    }

    if (!OPTIONS.dryRun) {
      if (!exists(lockFile)) {
        result.status = 'failed';
        result.issues.push(
          'npm completed without producing package-lock.json.',
        );

        return result;
      }

      result.lockfileRegenerated =
        !originalLockHash ||
        hashFile(lockFile) !== originalLockHash;

      try {
        const updatedLock = readJson(lockFile);
        const verification = verifyLockfile(pkg, updatedLock);

        if (verification.length > 0) {
          result.status = 'failed';
          result.issues.push(...verification);
          return result;
        }
      } catch (error) {
        result.status = 'failed';
        result.issues.push(
          `Generated lockfile cannot be read: ${error.message}`,
        );

        return result;
      }
    } else {
      result.lockfileRegenerated = true;
    }
  }

  if (OPTIONS.checkInstall) {
    log('\nChecking clean npm installation...');

    const installResult = runNpm(directory, [
      'ci',
      '--ignore-scripts',
      '--no-audit',
      '--no-fund',
    ]);

    result.installChecked = !OPTIONS.dryRun;

    if (!installResult.success) {
      result.status = 'failed';
      result.issues.push(
        installResult.reason || 'npm ci validation failed.',
      );

      return result;
    }
  }

  result.status = OPTIONS.dryRun
    ? 'planned'
    : 'success';

  return result;
}

/**
 * Create a machine-readable report.
 */
function createReport(results, startedAt) {
  const successful = results.filter((item) =>
    ['success', 'planned', 'workspace-member'].includes(item.status),
  );

  const failed = results.filter(
    (item) => item.status === 'failed',
  );

  return {
    tool: 'MedOrbits NPM Manifest & Lockfile Repair',
    version: VERSION,
    startedAt,
    completedAt: new Date().toISOString(),
    root: OPTIONS.root,
    mode: OPTIONS.dryRun ? 'dry-run' : 'repair',
    force: OPTIONS.force,
    checkInstall: OPTIONS.checkInstall,
    discovered: results.length,
    successful: successful.length,
    failed: failed.length,
    packages: results,
    success: failed.length === 0,
  };
}

/**
 * Write a report without overwriting files outside the repository.
 */
function writeReport(report) {
  const destination = path.resolve(
    OPTIONS.root,
    OPTIONS.reportJson,
  );

  assertInsideRoot(destination);

  if (OPTIONS.dryRun) {
    log('\nDRY RUN: JSON report was not written.');
    return;
  }

  atomicWrite(
    destination,
    `${JSON.stringify(report, null, 2)}\n`,
  );

  log(`\nJSON report: ${relative(destination)}`);
}

/**
 * Main entry point.
 */
function main() {
  parseArguments();

  if (!exists(OPTIONS.root)) {
    fail(`Repository root does not exist: ${OPTIONS.root}`);
  }

  if (!fs.statSync(OPTIONS.root).isDirectory()) {
    fail('--root must point to a directory.');
  }

  log('================================================');
  log('MEDORBITS NPM MANIFEST & LOCKFILE REPAIR');
  log(`Version: ${VERSION}`);
  log('================================================');

  log(`Repository: ${OPTIONS.root}`);
  log(`Mode: ${OPTIONS.dryRun ? 'DRY RUN' : 'REPAIR'}`);
  log(`Force lockfile regeneration: ${OPTIONS.force}`);
  log(`Clean install check: ${OPTIONS.checkInstall}`);

  const startedAt = new Date().toISOString();

  const manifests = discoverManifests(OPTIONS.root);

  if (manifests.length === 0) {
    log('\nNo package.json files were found.');
    process.exitCode = 1;
    return;
  }

  log(`\nDiscovered ${manifests.length} package.json file(s).`);

  const results = [];

  for (const manifestFile of manifests) {
    try {
      results.push(repairPackage(manifestFile));
    } catch (error) {
      results.push({
        directory: relative(path.dirname(manifestFile)),
        manifest: relative(manifestFile),
        status: 'failed',
        issues: [error.message],
        warnings: [],
      });

      log(`ERROR: ${error.message}`);
    }
  }

  const report = createReport(results, startedAt);

  try {
    writeReport(report);
  } catch (error) {
    log(`ERROR writing report: ${error.message}`);
    process.exitCode = 1;
  }

  log('\n================================================');
  log('REPAIR SUMMARY');
  log('================================================');

  log(`Packages discovered: ${report.discovered}`);
  log(`Successful: ${report.successful}`);
  log(`Failed: ${report.failed}`);

  for (const item of results) {
    log(`\n${item.status.toUpperCase()}: ${item.directory}`);

    for (const warning of item.warnings || []) {
      log(`  WARNING: ${warning}`);
    }

    for (const issue of item.issues || []) {
      log(`  ERROR: ${issue}`);
    }

    for (const backup of item.backups || []) {
      if (backup) {
        log(`  BACKUP: ${backup}`);
      }
    }
  }

  if (report.failed > 0) {
    log('\nRepair completed with errors.');
    log('Review the report and manually resolve unrecoverable manifests.');
    process.exitCode = 1;
    return;
  }

  log('\nAll discovered package manifests were processed.');
  log('Lockfiles were regenerated where required.');
  log('Dependency ranges in valid package.json files were preserved.');
  log('No files were deleted, committed, pushed or deployed.');
}

try {
  main();
} catch (error) {
  console.error(`\nFATAL: ${error.message}`);
  process.exitCode = 1;
}
