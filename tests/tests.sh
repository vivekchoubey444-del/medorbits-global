#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL
# Test Suite Runner
# File: tests/tests.sh
# Version: 2.0.0
#
# PURPOSE
#   - Validate the CI test-suite configuration.
#   - Enforce the minimum supported Node.js and npm versions.
#   - Validate approved test files against the repository allowlist.
#   - Reject unsafe, duplicate, missing, or unsupported test paths.
#   - Execute the approved root npm test command.
#
# REQUIREMENTS
#   - Node.js >= 22.19.0
#   - npm >= 10.9.0
#
# EXECUTION
#   bash tests/tests.sh
# =============================================================================

set -Eeuo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

readonly CONFIG_FILE="$ROOT_DIR/config/ci-test-suite.json"
readonly PACKAGE_FILE="$ROOT_DIR/package.json"

log() {
  printf '[MedOrbits Tests] %s\n' "$1"
}

fail() {
  printf '[MedOrbits Tests] ERROR: %s\n' "$1" >&2
  exit 1
}

# ---------------------------------------------------------------------------
# Runtime prerequisites
# ---------------------------------------------------------------------------

command -v node >/dev/null 2>&1 || fail "Node.js is required."
command -v npm >/dev/null 2>&1 || fail "npm is required."

[[ -f "$PACKAGE_FILE" ]] || fail "Root package.json not found."
[[ -f "$CONFIG_FILE" ]] || fail "CI test-suite configuration not found."

NODE_VERSION="$(node --version)"
NPM_VERSION="$(npm --version)"

log "Node.js: $NODE_VERSION"
log "npm: $NPM_VERSION"

# ---------------------------------------------------------------------------
# Runtime version validation
# ---------------------------------------------------------------------------

node --input-type=module <<'NODE' || exit 1
import process from 'node:process';

function parseVersion(value, label) {
  const match = value.match(/^v?(\d+)\.(\d+)\.(\d+)/);

  if (!match) {
    throw new Error(`Unable to parse ${label} version: ${value}`);
  }

  return match.slice(1).map(Number);
}

function isBelow(actual, minimum) {
  for (let index = 0; index < 3; index++) {
    if (actual[index] < minimum[index]) return true;
    if (actual[index] > minimum[index]) return false;
  }

  return false;
}

const nodeVersion = parseVersion(process.version, 'Node.js');

if (isBelow(nodeVersion, [22, 19, 0])) {
  throw new Error(
    `Node.js >=22.19.0 is required. Found ${process.version}.`
  );
}
NODE

npm_version_check="$(
  npm --version
)"

node --input-type=module - "$npm_version_check" <<'NODE' || exit 1
const version = process.argv[2];
const match = version.match(/^(\d+)\.(\d+)\.(\d+)/);

if (!match) {
  throw new Error(`Unable to parse npm version: ${version}`);
}

const actual = match.slice(1).map(Number);
const minimum = [10, 9, 0];

for (let index = 0; index < 3; index++) {
  if (actual[index] < minimum[index]) {
    throw new Error(
      `npm >=10.9.0 is required. Found ${version}.`
    );
  }

  if (actual[index] > minimum[index]) {
    break;
  }
}
NODE

# ---------------------------------------------------------------------------
# Test-suite configuration validation
# ---------------------------------------------------------------------------

log "Validating test-suite configuration."

node --input-type=module - "$CONFIG_FILE" "$ROOT_DIR" "$PACKAGE_FILE" <<'NODE'
import fs from 'node:fs';
import path from 'node:path';

const [configFile, rootDir, packageFile] = process.argv.slice(2);

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

let config;

try {
  config = JSON.parse(fs.readFileSync(configFile, 'utf8'));
} catch (error) {
  throw new Error(
    `Unable to read or parse CI test configuration: ${error.message}`
  );
}

const files = config?.verified?.files;

assert(
  Array.isArray(files) && files.length > 0,
  'Verified test allowlist is empty or invalid.'
);

const seen = new Set();

for (const file of files) {
  assert(
    typeof file === 'string' && file.trim().length > 0,
    'Invalid test file entry.'
  );

  assert(
    file === file.trim(),
    `Test path contains leading or trailing whitespace: ${file}`
  );

  assert(
    !path.isAbsolute(file),
    `Absolute test paths are not allowed: ${file}`
  );

  const normalized = file.replaceAll('\\', '/');
  const segments = normalized.split('/');

  assert(
    !segments.includes('..'),
    `Parent-directory traversal is not allowed: ${file}`
  );

  assert(
    !normalized.startsWith('./') &&
    !normalized.includes('//'),
    `Non-canonical test path: ${file}`
  );

  assert(
    file.endsWith('.test.js') || file.endsWith('.spec.js'),
    `Unsupported test file. Expected .test.js or .spec.js: ${file}`
  );

  assert(
    !seen.has(normalized),
    `Duplicate test entry: ${file}`
  );

  seen.add(normalized);

  const resolved = path.resolve(rootDir, normalized);
  const relative = path.relative(rootDir, resolved);

  assert(
    relative !== '..' &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative),
    `Test path escapes repository: ${file}`
  );

  assert(
    fs.existsSync(resolved),
    `Missing test file: ${file}`
  );

  const stat = fs.statSync(resolved);

  assert(
    stat.isFile(),
    `Test entry is not a regular file: ${file}`
  );

  const realRoot = fs.realpathSync(rootDir);
  const realFile = fs.realpathSync(resolved);
  const realRelative = path.relative(realRoot, realFile);

  assert(
    realRelative !== '..' &&
    !realRelative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(realRelative),
    `Test file resolves outside the repository: ${file}`
  );
}

const packageJson = JSON.parse(
  fs.readFileSync(packageFile, 'utf8')
);

assert(
  packageJson.scripts &&
  typeof packageJson.scripts.test === 'string' &&
  packageJson.scripts.test.trim().length > 0,
  'Root package.json must define a non-empty test script.'
);

console.log(`Validated ${files.length} approved test files.`);
console.log('Validated root npm test script.');
NODE

# ---------------------------------------------------------------------------
# Approved test execution
# ---------------------------------------------------------------------------

log "Running approved CI test suite."

npm test

log "Approved test suite completed successfully."
