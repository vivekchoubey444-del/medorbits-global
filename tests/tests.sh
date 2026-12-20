#!/usr/bin/env bash
# =============================================================================
# MedOrbits -- Test Suite Runner
# File: tests/tests.sh
#
# Purpose:
#   Run approved repository tests, validate test configuration,
#   and execute optional pending tests separately.
#
# Execution:
#   bash tests/tests.sh
#
# Requirements:
#   Node.js >=22.19.0
#   npm >=10.9.0
# =============================================================================

set -Eeuo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

readonly CONFIG_FILE="$ROOT_DIR/config/ci-test-suite.json"
readonly TEST_CONFIG="$ROOT_DIR/package.json"

log() {
  printf '[MedOrbits Tests] %s\n' "$1"
}

fail() {
  printf '[MedOrbits Tests] ERROR: %s\n' "$1" >&2
  exit 1
}

command -v node >/dev/null 2>&1 || fail "Node.js is required."
command -v npm >/dev/null 2>&1 || fail "npm is required."

[[ -f "$TEST_CONFIG" ]] || fail "Root package.json not found."
[[ -f "$CONFIG_FILE" ]] || fail "CI test-suite configuration not found."

node --version
npm --version

log "Validating test-suite configuration."

node --input-type=module - "$CONFIG_FILE" "$ROOT_DIR" <<'NODE'
import fs from 'node:fs';
import path from 'node:path';

const [configFile, rootDir] = process.argv.slice(2);
const config = JSON.parse(fs.readFileSync(configFile, 'utf8'));
const files = config?.verified?.files;

if (!Array.isArray(files) || files.length === 0) {
  throw new Error('Verified test allowlist is empty or invalid.');
}

const seen = new Set();

for (const file of files) {
  if (typeof file !== 'string' || !file.trim()) {
    throw new Error('Invalid test file entry.');
  }

  if (path.isAbsolute(file) || file.split(/[\\/]/).includes('..')) {
    throw new Error(`Unsafe test path: ${file}`);
  }

  if (!file.endsWith('.js') || !file.endsWith('.test.js') && !file.endsWith('.spec.js')) {
    throw new Error(`Unsupported test file: ${file}`);
  }

  if (seen.has(file)) {
    throw new Error(`Duplicate test entry: ${file}`);
  }

  seen.add(file);

  const resolved = path.resolve(rootDir, file);
  const relative = path.relative(rootDir, resolved);

  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error(`Test path escapes repository: ${file}`);
  }

  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
    throw new Error(`Missing test file: ${file}`);
  }
}

console.log(`Validated ${files.length} approved test files.`);
NODE

log "Running approved CI test suite."
npm test

log "Approved test suite completed successfully."