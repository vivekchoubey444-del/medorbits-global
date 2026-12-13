/**
 * ============================================================
 * MedOrbits -- Package Validation Script
 * File: /.github/scripts/package-validate.js
 * Version: 5.0.0
 * ============================================================
 *
 * Purpose:
 *   Validate package.json and optional package-lock.json
 *   without imposing restrictive package policies.
 *
 * Policy:
 *   - Private packages: allowed.
 *   - Public packages: allowed.
 *   - Any valid package name: allowed.
 *   - Any version string: allowed.
 *   - Flexible Node.js/npm engine declarations: allowed.
 *   - Optional dependencies: allowed.
 *   - Optional scripts: allowed.
 *   - Missing package-lock.json: allowed.
 *   - Lockfile synchronization: not enforced.
 *   - npm installation: not performed.
 *   - npm publication: not performed.
 *
 * Exit codes:
 *   0 = Validation passed.
 *   1 = Validation failed due to malformed files.
 *
 * Usage:
 *   node .github/scripts/package-validate.js
 *   node .github/scripts/package-validate.js --strict-json
 *
 * ============================================================
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const SCRIPT_DIRECTORY = path.dirname(fileURLToPath(import.meta.url));
const REPOSITORY_ROOT = path.resolve(SCRIPT_DIRECTORY, "../..");

const OPTIONS = {
  strictJson: process.argv.includes("--strict-json"),
  verbose: process.argv.includes("--verbose"),
};

const FILES = {
  package: path.join(REPOSITORY_ROOT, "package.json"),
  lock: path.join(REPOSITORY_ROOT, "package-lock.json"),
};

const STATE = {
  errors: [],
  warnings: [],
  notices: [],
  checks: 0,
};

function log(message = "") {
  console.log(message);
}

function section(title) {
  log("");
  log("============================================================");
  log(` ${title}`);
  log("============================================================");
}

function success(message) {
  log(`  PASS  ${message}`);
}

function notice(message) {
  STATE.notices.push(message);
  log(`  INFO  ${message}`);
}

function warning(message) {
  STATE.warnings.push(message);
  log(`  WARN  ${message}`);
}

function error(message) {
  STATE.errors.push(message);
  log(`  FAIL  ${message}`);
}

function check(message, callback) {
  STATE.checks += 1;

  try {
    const result = callback();

    if (result === false) {
      error(message);
      return false;
    }

    success(message);
    return true;
  } catch (exception) {
    error(`${message}: ${exception.message}`);
    return false;
  }
}

function readJson(filePath, label, required = false) {
  if (!fs.existsSync(filePath)) {
    if (required) {
      error(`${label} is missing.`);
    } else {
      notice(`${label} is optional and was not found.`);
    }

    return null;
  }

  try {
    const content = fs.readFileSync(filePath, "utf8");

    if (!content.trim()) {
      throw new Error("File is empty.");
    }

    const parsed = JSON.parse(content);

    if (
      parsed === null ||
      typeof parsed !== "object" ||
      Array.isArray(parsed)
    ) {
      throw new Error("Expected a JSON object.");
    }

    success(`${label} contains valid JSON.`);
    return parsed;
  } catch (exception) {
    error(`${label} is invalid: ${exception.message}`);
    return null;
  }
}

function validatePackageStructure(pkg) {
  section("PACKAGE STRUCTURE");

  check("package.json is a JSON object", () => {
    return (
      pkg !== null &&
      typeof pkg === "object" &&
      !Array.isArray(pkg)
    );
  });

  if (!pkg) {
    return;
  }

  const optionalFields = [
    "name",
    "version",
    "description",
    "main",
    "module",
    "type",
    "exports",
    "imports",
    "scripts",
    "dependencies",
    "devDependencies",
    "peerDependencies",
    "optionalDependencies",
    "engines",
    "packageManager",
    "repository",
    "license",
    "author",
    "keywords",
    "files",
    "bin",
    "workspaces",
  ];

  for (const field of optionalFields) {
    if (Object.hasOwn(pkg, field)) {
      notice(`Optional package field detected: ${field}`);
    }
  }

  if (Object.hasOwn(pkg, "private")) {
    notice(`Package privacy setting: ${String(pkg.private)}`);
  } else {
    notice("Package privacy setting is not specified.");
  }

  for (const field of [
    "dependencies",
    "devDependencies",
    "peerDependencies",
    "optionalDependencies",
    "scripts",
  ]) {
    if (
      Object.hasOwn(pkg, field) &&
      (
        pkg[field] === null ||
        typeof pkg[field] !== "object" ||
        Array.isArray(pkg[field])
      )
    ) {
      warning(
        `${field} should normally be an object; no policy enforcement applied.`
      );
    }
  }

  if (OPTIONS.verbose) {
    log("");
    log("Package metadata:");
    log(JSON.stringify(pkg, null, 2));
  }
}

function validateLockfile(lock) {
  section("LOCKFILE VALIDATION");

  if (!lock) {
    notice("No usable package-lock.json was found.");
    notice("Lockfile is not required by this validation policy.");
    return;
  }

  check("package-lock.json is a JSON object", () => {
    return (
      typeof lock === "object" &&
      lock !== null &&
      !Array.isArray(lock)
    );
  });

  if (Object.hasOwn(lock, "lockfileVersion")) {
    notice(`Lockfile version: ${lock.lockfileVersion}`);
  } else {
    notice("Lockfile version is not specified.");
  }

  if (Object.hasOwn(lock, "packages")) {
    notice("Lockfile packages metadata is present.");
  }

  if (Object.hasOwn(lock, "dependencies")) {
    notice("Legacy lockfile dependencies metadata is present.");
  }

  notice("Lockfile synchronization is not enforced.");
}

function validateRepositoryFiles() {
  section("OPTIONAL REPOSITORY FILES");

  const optionalFiles = [
    ".npmrc",
    ".nvmrc",
    "npm-shrinkwrap.json",
    "pnpm-lock.yaml",
    "yarn.lock",
  ];

  for (const relativePath of optionalFiles) {
    const absolutePath = path.join(
      REPOSITORY_ROOT,
      relativePath
    );

    if (fs.existsSync(absolutePath)) {
      success(`${relativePath} is present.`);
    } else {
      notice(`${relativePath} is optional.`);
    }
  }
}

function printSummary() {
  section("VALIDATION SUMMARY");

  log(`Checks performed: ${STATE.checks}`);
  log(`Warnings:         ${STATE.warnings.length}`);
  log(`Notices:          ${STATE.notices.length}`);
  log(`Errors:           ${STATE.errors.length}`);

  log("");
  log("Policy:");
  log("  Private packages:          ALLOWED");
  log("  Public packages:           ALLOWED");
  log("  Custom package names:      ALLOWED");
  log("  Custom versions:           ALLOWED");
  log("  Flexible engine settings:  ALLOWED");
  log("  Optional dependencies:     ALLOWED");
  log("  Optional scripts:          ALLOWED");
  log("  Missing lockfile:          ALLOWED");
  log("  Lockfile synchronization:  NOT REQUIRED");
  log("  Dependency installation:   DISABLED");
  log("  Package publication:       DISABLED");

  log("");

  if (STATE.errors.length > 0) {
    log("RESULT: FAILED");

    for (const item of STATE.errors) {
      log(`  - ${item}`);
    }

    return 1;
  }

  log("RESULT: PASSED");
  log("Package validation completed successfully.");

  return 0;
}

function main() {
  section("MEDORBITS PACKAGE VALIDATION");

  log(`Repository: ${REPOSITORY_ROOT}`);
  log(`Runtime:    ${process.version}`);
  log(`Strict JSON: ${OPTIONS.strictJson ? "enabled" : "disabled"}`);

  section("PACKAGE JSON");

  const pkg = readJson(
    FILES.package,
    "package.json",
    true
  );

  if (pkg) {
    validatePackageStructure(pkg);
  }

  const lock = readJson(
    FILES.lock,
    "package-lock.json",
    false
  );

  if (lock) {
    validateLockfile(lock);
  }

  validateRepositoryFiles();

  return printSummary();
}

try {
  const exitCode = main();
  process.exitCode = exitCode;
} catch (exception) {
  console.error("");
  console.error("Unexpected package validation error:");
  console.error(exception.stack ?? exception.message);
  process.exitCode = 1;
}
