#!/usr/bin/env bash

set -Eeuo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

readonly TEST_DIR="$ROOT_DIR/tests/e2e"
readonly REPORT_DIR="$ROOT_DIR/reports/e2e"
readonly REPORT_FILE="$REPORT_DIR/results.xml"

mkdir -p "$REPORT_DIR"

echo "MedOrbits -- End-to-End Test Suite"
echo "Repository: $ROOT_DIR"

if ! command -v npm >/dev/null 2>&1; then
  echo "ERROR: npm is not installed." >&2
  exit 1
fi

if ! command -v node >/dev/null 2>&1; then
  echo "ERROR: Node.js is not installed." >&2
  exit 1
fi

if [[ ! -f "$ROOT_DIR/package.json" ]]; then
  echo "ERROR: Root package.json not found." >&2
  exit 1
fi

if [[ ! -d "$TEST_DIR" ]]; then
  echo "ERROR: E2E test directory not found: $TEST_DIR" >&2
  exit 1
fi

if [[ -z "$(find "$TEST_DIR" -type f \( -name '*.test.js' -o -name '*.spec.js' \) -print -quit)" ]]; then
  echo "ERROR: No E2E test files found." >&2
  exit 1
fi

echo "Running E2E tests..."

npm run test:e2e

echo "E2E test execution completed."