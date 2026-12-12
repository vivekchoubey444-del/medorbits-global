#!/usr/bin/env node

/**
 * ============================================================
 * MEDORBITS -- NPM LOCKFILE REPAIR
 * File: scripts/repair-lockfile.mjs
 * Version: 1.0.0
 *
 * Purpose:
 *   Synchronize package.json and package-lock.json.
 *   Verify dependency metadata.
 *   Validate clean npm installation.
 *
 * Requirements:
 *   Node.js >= 22
 *   npm >= 10
 *
 * Safety:
 *   - Does not delete package.json.
 *   - Does not delete package-lock.json.
 *   - Does not force dependency upgrades.
 *   - Does not bypass npm ci.
 *   - Does not modify dependency version ranges.
 * ============================================================
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = process.cwd();

const PACKAGE_FILE = path.join(ROOT, 'package.json');
const LOCK_FILE = path.join(ROOT, 'package-lock.json');

function fail(message) {
  console.error(`\nERROR: ${message}`);
  process.exit(1);
}

function run(command, args) {
  console.log(`\n> ${command} ${args.join(' ')}`);

  const result = spawnSync(command, args, {
    cwd: ROOT,
    stdio: 'inherit',
    shell: false,
    env: process.env,
  });

  if (result.error) {
    fail(result.error.message);
  }

  if (result.status !== 0) {
    fail(`${command} exited with status ${result.status}`);
  }
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    fail(`Cannot read ${path.basename(file)}: ${error.message}`);
  }
}

function verifyRootMetadata(pkg, lock) {
  if (!pkg.name || !pkg.version) {
    fail('package.json must contain name and version.');
  }

  if (![2, 3].includes(lock.lockfileVersion)) {
    fail(`Unsupported lockfile version: ${lock.lockfileVersion}`);
  }

  const root = lock.packages?.[''];

  if (!root) {
    fail('package-lock.json is missing root package metadata.');
  }

  if (root.name !== pkg.name || root.version !== pkg.version) {
    fail('Package name or version does not match the lockfile.');
  }

  const sections = [
    'dependencies',
    'devDependencies',
    'optionalDependencies',
  ];

  for (const section of sections) {
    const expected = pkg[section] ?? {};
    const actual = root[section] ?? {};

    for (const [name, version] of Object.entries(expected)) {
      if (actual[name] !== version) {
        fail(`Lockfile mismatch: ${section}.${name}`);
      }
    }
  }

  console.log('\nDependency metadata verified.');
}

function main() {
  console.log('========================================');
  console.log('MEDORBITS NPM LOCKFILE REPAIR');
  console.log('========================================');

  if (!fs.existsSync(PACKAGE_FILE)) {
    fail('package.json is missing.');
  }

  if (!fs.existsSync(LOCK_FILE)) {
    fail('package-lock.json is missing.');
  }

  const pkg = readJson(PACKAGE_FILE);
  const initialLock = readJson(LOCK_FILE);

  console.log(`\nProject: ${pkg.name}`);
  console.log(`Version: ${pkg.version}`);

  console.log('\nStep 1: Synchronizing package lockfile...');

  run('npm', [
    'install',
    '--package-lock-only',
    '--ignore-scripts',
    '--no-audit',
    '--no-fund',
  ]);

  console.log('\nStep 2: Verifying dependency metadata...');

  const updatedPkg = readJson(PACKAGE_FILE);
  const updatedLock = readJson(LOCK_FILE);

  verifyRootMetadata(updatedPkg, updatedLock);

  console.log('\nStep 3: Validating clean installation...');

  run('npm', [
    'ci',
    '--ignore-scripts',
    '--no-audit',
    '--no-fund',
  ]);

  console.log('\n========================================');
  console.log('LOCKFILE REPAIR SUCCESSFUL');
  console.log('========================================');
  console.log('package.json: preserved');
  console.log('package-lock.json: synchronized');
  console.log('Dependency metadata: verified');
  console.log('Clean npm installation: successful');
  console.log('\nReview and commit package-lock.json.');
}

main();
