
'use strict';

/**
 * MedOrbits - Package Lockfile Generator
 * File: api/scripts/generate-lockfile.js
 *
 * Generates api/package-lock.json using npm.
 * Does not manually fabricate dependency versions.
 */

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const API_ROOT = path.resolve(__dirname, '..');
const PACKAGE_FILE = path.join(API_ROOT, 'package.json');
const LOCK_FILE = path.join(API_ROOT, 'package-lock.json');

function fail(message) {
  console.error(`[LOCKFILE ERROR] ${message}`);
  process.exitCode = 1;
}

function main() {
  if (!fs.existsSync(PACKAGE_FILE)) {
    fail('api/package.json was not found.');
    return;
  }

  let pkg;

  try {
    pkg = JSON.parse(fs.readFileSync(PACKAGE_FILE, 'utf8'));
  } catch (error) {
    fail(`Invalid package.json: ${error.message}`);
    return;
  }

  if (!pkg.name || !pkg.version || !pkg.dependencies) {
    fail('package.json is missing required package metadata.');
    return;
  }

  const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';

  console.log('[MedOrbits] Generating package-lock.json...');
  console.log(`[MedOrbits] API directory: ${API_ROOT}`);

  const result = spawnSync(
    npmCommand,
    [
      'install',
      '--package-lock-only',
      '--ignore-scripts',
      '--no-audit',
      '--no-fund'
    ],
    {
      cwd: API_ROOT,
      encoding: 'utf8',
      stdio: 'inherit',
      windowsHide: true,
      timeout: 180000
    }
  );

  if (result.error) {
    fail(`Could not start npm: ${result.error.message}`);
    return;
  }

  if (result.status !== 0) {
    fail(`npm exited with status ${result.status}.`);
    return;
  }

  if (!fs.existsSync(LOCK_FILE)) {
    fail('npm completed but package-lock.json was not created.');
    return;
  }

  try {
    const lock = JSON.parse(fs.readFileSync(LOCK_FILE, 'utf8'));

    if (
      lock.name !== pkg.name ||
      lock.version !== pkg.version ||
      lock.lockfileVersion < 2 ||
      !lock.packages
    ) {
      fail('Generated lockfile does not match package.json.');
      return;
    }
  } catch (error) {
    fail(`Generated lockfile is invalid: ${error.message}`);
    return;
  }

  console.log('[PASS] package-lock.json generated and validated.');
}

main();
