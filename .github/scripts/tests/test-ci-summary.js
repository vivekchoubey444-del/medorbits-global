
/**
 * MedOrbits -- CI Summary Test Suite
 * File: .github/scripts/tests/test-ci-summary.js
 *
 * Tests the CI summary generator in isolated temporary directories.
 *
 * Run:
 *   node .github/scripts/tests/test-ci-summary.js
 *
 * Requirements:
 *   Node.js >= 22
 *
 * No third-party dependencies.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
  existsSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(SCRIPT_DIR, "../../..");
const CI_SUMMARY_SCRIPT = path.join(
  PROJECT_ROOT,
  ".github",
  "scripts",
  "ci-summary.js",
);

const TEST_TIMEOUT = 15_000;

let passed = 0;
let failed = 0;
let tempRoot;

function createTempDirectory() {
  return mkdtempSync(
    path.join(os.tmpdir(), "medorbits-ci-summary-test-"),
  );
}

function runSummary(env = {}, args = []) {
  return spawnSync(
    process.execPath,
    [CI_SUMMARY_SCRIPT, ...args],
    {
      cwd: tempRoot,
      encoding: "utf8",
      timeout: TEST_TIMEOUT,
      env: {
        ...process.env,
        ...env,
      },
      windowsHide: true,
    },
  );
}

function test(name, callback) {
  try {
    callback();
    passed += 1;
    process.stdout.write(`PASS ${name}\n`);
  } catch (error) {
    failed += 1;
    process.stderr.write(`FAIL ${name}\n`);
    process.stderr.write(
      `${error instanceof Error ? error.stack : String(error)}\n`,
    );
  }
}

function assertSuccessful(result) {
  assert.equal(
    result.error,
    undefined,
    `Process error: ${result.error?.message ?? "unknown"}`,
  );

  assert.equal(
    result.status,
    0,
    `Expected exit code 0.\nstdout:\n${result.stdout}\nstderr:\n${result.stderr}`,
  );
}

function assertFailure(result) {
  assert.equal(
    result.error,
    undefined,
    `Process error: ${result.error?.message ?? "unknown"}`,
  );

  assert.notEqual(
    result.status,
    0,
    `Expected non-zero exit code.\nstdout:\n${result.stdout}\nstderr:\n${result.stderr}`,
  );
}

function readSummary(filePath) {
  assert.ok(existsSync(filePath), `Summary file missing: ${filePath}`);
  return readFileSync(filePath, "utf8");
}

function runTests() {
  if (!existsSync(CI_SUMMARY_SCRIPT)) {
    throw new Error(
      `CI summary script not found: ${CI_SUMMARY_SCRIPT}`,
    );
  }

  tempRoot = createTempDirectory();

  const summaryPath = path.join(tempRoot, "github-step-summary.md");

  test("generates a successful CI summary", () => {
    const result = runSummary({
      CI_STATUS: "success",
      CI_TOTAL: "10",
      CI_PASSED: "10",
      CI_FAILED: "0",
      CI_SKIPPED: "0",
      CI_WARNINGS: "0",
      CI_ERRORS: "0",
    });

    assertSuccessful(result);
    assert.match(result.stdout, /success/i);
  });

  test("generates a failed CI summary", () => {
    const result = runSummary({
      CI_STATUS: "failure",
      CI_TOTAL: "10",
      CI_PASSED: "8",
      CI_FAILED: "2",
      CI_SKIPPED: "0",
      CI_WARNINGS: "0",
      CI_ERRORS: "0",
    });

    assertFailure(result);
  });

  test("reports warning status when warnings exist", () => {
    const result = runSummary({
      CI_STATUS: "success",
      CI_TOTAL: "10",
      CI_PASSED: "9",
      CI_FAILED: "0",
      CI_SKIPPED: "1",
      CI_WARNINGS: "2",
      CI_ERRORS: "0",
    });

    assertSuccessful(result);
    assert.match(result.stdout, /warning/i);
  });

  test("reports failure when errors exist", () => {
    const result = runSummary({
      CI_STATUS: "success",
      CI_TOTAL: "10",
      CI_PASSED: "9",
      CI_FAILED: "0",
      CI_SKIPPED: "1",
      CI_WARNINGS: "0",
      CI_ERRORS: "1",
    });

    assertFailure(result);
  });

  test("reports failure when failed tests are non-zero", () => {
    const result = runSummary({
      CI_STATUS: "success",
      CI_TOTAL: "5",
      CI_PASSED: "4",
      CI_FAILED: "1",
      CI_SKIPPED: "0",
      CI_WARNINGS: "0",
      CI_ERRORS: "0",
    });

    assertFailure(result);
  });

  test("supports skipped tests", () => {
    const result = runSummary({
      CI_STATUS: "success",
      CI_TOTAL: "10",
      CI_PASSED: "7",
      CI_FAILED: "0",
      CI_SKIPPED: "3",
      CI_WARNINGS: "0",
      CI_ERRORS: "0",
    });

    assertSuccessful(result);
  });

  test("writes summary to GITHUB_STEP_SUMMARY", () => {
    const result = runSummary({
      CI_STATUS: "success",
      CI_TOTAL: "4",
      CI_PASSED: "4",
      CI_FAILED: "0",
      CI_SKIPPED: "0",
      CI_WARNINGS: "0",
      CI_ERRORS: "0",
      GITHUB_STEP_SUMMARY: summaryPath,
    });

    assertSuccessful(result);

    const summary = readSummary(summaryPath);

    assert.ok(summary.length > 0);
    assert.match(summary, /CI/i);
  });

  test("appends to an existing summary file", () => {
    writeFileSync(summaryPath, "# Existing workflow summary\n");

    const result = runSummary({
      CI_STATUS: "success",
      CI_TOTAL: "2",
      CI_PASSED: "2",
      CI_FAILED: "0",
      CI_SKIPPED: "0",
      CI_WARNINGS: "0",
      CI_ERRORS: "0",
      GITHUB_STEP_SUMMARY: summaryPath,
    });

    assertSuccessful(result);

    const summary = readSummary(summaryPath);

    assert.match(summary, /Existing workflow summary/);
    assert.ok(summary.length > "# Existing workflow summary\n".length);
  });

  test("handles Markdown-sensitive details without crashing", () => {
    const result = runSummary({
      CI_STATUS: "success",
      CI_TOTAL: "1",
      CI_PASSED: "1",
      CI_FAILED: "0",
      CI_SKIPPED: "0",
      CI_WARNINGS: "0",
      CI_ERRORS: "0",
      CI_DETAILS: "Validation | security *check* [complete]",
    });

    assertSuccessful(result);
  });

  test("rejects invalid numeric input", () => {
    const result = runSummary({
      CI_STATUS: "success",
      CI_TOTAL: "invalid",
      CI_PASSED: "1",
      CI_FAILED: "0",
      CI_SKIPPED: "0",
      CI_WARNINGS: "0",
      CI_ERRORS: "0",
    });

    assertFailure(result);
  });

  test("handles unknown CI status without crashing", () => {
    const result = runSummary({
      CI_STATUS: "unknown",
      CI_TOTAL: "0",
      CI_PASSED: "0",
      CI_FAILED: "0",
      CI_SKIPPED: "0",
      CI_WARNINGS: "0",
      CI_ERRORS: "0",
    });

    assert.equal(
      result.error,
      undefined,
      `Process error: ${result.error?.message ?? "unknown"}`,
    );
  });

  test("does not modify unrelated repository files", () => {
    const marker = path.join(tempRoot, "preserve-me.txt");
    const original = "MedOrbits test preservation marker";

    writeFileSync(marker, original);

    const result = runSummary({
      CI_STATUS: "success",
      CI_TOTAL: "1",
      CI_PASSED: "1",
      CI_FAILED: "0",
      CI_SKIPPED: "0",
      CI_WARNINGS: "0",
      CI_ERRORS: "0",
    });

    assertSuccessful(result);
    assert.equal(readFileSync(marker, "utf8"), original);
  });
}

try {
  process.stdout.write("MedOrbits CI Summary Tests\n");
  process.stdout.write("==========================\n\n");

  runTests();
} catch (error) {
  failed += 1;
  process.stderr.write(
    `TEST SETUP ERROR: ${error instanceof Error ? error.stack : String(error)}\n`,
  );
} finally {
  if (tempRoot) {
    rmSync(tempRoot, { recursive: true, force: true });
  }

  process.stdout.write("\nTest results\n");
  process.stdout.write("------------\n");
  process.stdout.write(`Passed: ${passed}\n`);
  process.stdout.write(`Failed: ${failed}\n`);
  process.stdout.write(`Total:  ${passed + failed}\n`);
}

process.exitCode = failed === 0 ? 0 : 1;
