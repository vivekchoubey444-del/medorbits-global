#!/usr/bin/env node

// =============================================================================
// MEDORBITS -- NPM VERSION VALIDATOR
// =============================================================================
//
// File: /scripts/check-npm-version.js
// Version: 1.0.0
// Policy: MO-NODE-NPM-001
//
// PURPOSE:
//   - Enforce the minimum supported npm version.
//   - Validate the npm CLI available in the current environment.
//   - Reject unsupported and prerelease versions.
//   - Provide actionable diagnostics for developers and CI/CD.
//
// MINIMUM SUPPORTED VERSION:
//   npm >= 10.8.0
//
// DEPENDENCIES:
//   Node.js built-in modules only.
//
// COMPATIBILITY:
//   Node.js >= 22.13.0
//
// =============================================================================

'use strict';

const { execFileSync } = require('node:child_process');

const MINIMUM_NPM_VERSION = Object.freeze({
  major: 10,
  minor: 8,
  patch: 0,
  prerelease: null,
});

const SCRIPT_NAME = 'MedOrbits npm Version Check';

const VERSION_PATTERN =
  /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

/**
 * Parse a semantic version string.
 *
 * @param {string} version
 * @returns {{
 *   major: number,
 *   minor: number,
 *   patch: number,
 *   prerelease: string | null
 * } | null}
 */
function parseVersion(version) {
  if (typeof version !== 'string') {
    return null;
  }

  const match = VERSION_PATTERN.exec(version.trim());

  if (!match) {
    return null;
  }

  const [, major, minor, patch, prerelease] = match;

  return {
    major: Number(major),
    minor: Number(minor),
    patch: Number(patch),
    prerelease: prerelease ?? null,
  };
}

/**
 * Compare semantic versions.
 *
 * @param {ReturnType<typeof parseVersion>} current
 * @param {ReturnType<typeof parseVersion>} minimum
 * @returns {number}
 */
function compareVersions(current, minimum) {
  for (const field of ['major', 'minor', 'patch']) {
    if (current[field] < minimum[field]) {
      return -1;
    }

    if (current[field] > minimum[field]) {
      return 1;
    }
  }

  if (current.prerelease && !minimum.prerelease) {
    return -1;
  }

  if (!current.prerelease && minimum.prerelease) {
    return 1;
  }

  if (current.prerelease === minimum.prerelease) {
    return 0;
  }

  return current.prerelease < minimum.prerelease ? -1 : 1;
}

/**
 * Format a semantic version.
 *
 * @param {object} version
 * @returns {string}
 */
function formatVersion(version) {
  return `${version.major}.${version.minor}.${version.patch}`;
}

/**
 * Detect npm version using the installed npm CLI.
 *
 * @returns {string}
 */
function detectNpmVersion() {
  const output = execFileSync('npm', ['--version'], {
    encoding: 'utf8',
    timeout: 10000,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  return output.trim();
}

/**
 * Main validation routine.
 *
 * @returns {number}
 */
function main() {
  console.log(`\n${SCRIPT_NAME}`);
  console.log('----------------------------------------');
  console.log(`Node.js: ${process.versions.node}`);

  let detectedVersionString;

  try {
    detectedVersionString = detectNpmVersion();
  } catch {
    console.error('\n[FAIL] Unable to execute the npm CLI.');
    console.error('[ACTION] Install npm and ensure it is available in PATH.');
    return 1;
  }

  const currentVersion = parseVersion(detectedVersionString);

  console.log(`Detected npm: ${detectedVersionString}`);
  console.log(`Required npm: >= ${formatVersion(MINIMUM_NPM_VERSION)}`);
  console.log(`Environment:  ${process.env.NODE_ENV || 'unspecified'}`);
  console.log('----------------------------------------');

  if (!currentVersion) {
    console.error('\n[FAIL] Unable to parse the installed npm version.');
    console.error(`[DETECTED] ${detectedVersionString}`);
    console.error('[ACTION] Install a valid stable npm release.');
    return 1;
  }

  const comparison = compareVersions(
    currentVersion,
    MINIMUM_NPM_VERSION,
  );

  if (comparison < 0) {
    console.error('\n[FAIL] Unsupported npm version.');
    console.error(
      `[REQUIRED] npm ${formatVersion(MINIMUM_NPM_VERSION)} or later.`,
    );
    console.error(`[DETECTED] npm ${detectedVersionString}`);

    console.error('\n[ACTION] Upgrade npm using:');
    console.error('  npm install --global npm@latest');

    console.error('\nVerify the installation:');
    console.error('  npm --version');

    return 1;
  }

  console.log('\n[PASS] npm version is supported.');
  console.log('[PASS] npm version validation completed.\n');

  return 0;
}

try {
  process.exitCode = main();
} catch {
  console.error('\n[ERROR] Unexpected npm version validation failure.');
  process.exitCode = 1;
}
