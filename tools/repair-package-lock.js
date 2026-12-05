
#!/usr/bin/env node
/**
 * MedOrbits -- Package Lock Repair Utility
 * File: tools/repair-package-lock.js
 * Version: 2.0.0
 *
 * Requirements:
 *   - Node.js >= 22
 *   - npm >= 10.8.0
 *
 * Default:
 *   node tools/repair-package-lock.js
 *
 * Repair:
 *   node tools/repair-package-lock.js --fix
 *
 * Custom root:
 *   node tools/repair-package-lock.js --root .
 *
 * Safety:
 *   - Default mode is read-only.
 *   - --fix is required to regenerate package-lock.json.
 *   - Existing lockfiles are backed up before repair.
 *   - Dependency lifecycle scripts are disabled.
 *   - No application code, database, deployment, or Git operations.
 */

import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const VERSION = "2.0.0";
const MIN_NODE = [22, 0, 0];
const MIN_NPM = [10, 8, 0];

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));

const EXIT = {
  OK: 0,
  ISSUES: 1,
  ERROR: 2,
};

function log(message = "") {
  console.log(`[MedOrbits Lock Repair] ${message}`);
}

function warn(message) {
  console.warn(`[MedOrbits Lock Repair] WARNING: ${message}`);
}

function fail(message, code = EXIT.ERROR) {
  console.error(`[MedOrbits Lock Repair] ERROR: ${message}`);
  process.exitCode = code;
}

function parseArgs(argv) {
  const options = {
    root: path.resolve(SCRIPT_DIR, ".."),
    fix: false,
    help: false,
    version: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];

    if (arg === "--fix") {
      options.fix = true;
    } else if (arg === "--check") {
      options.fix = false;
    } else if (arg === "--root") {
      const value = argv[++i];

      if (!value) {
        throw new Error("--root requires a directory path.");
      }

      options.root = path.resolve(value);
    } else if (arg === "--help" || arg === "-h") {
      options.help = true;
    } else if (arg === "--version") {
      options.version = true;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return options;
}

function showHelp() {
  console.log(`
MedOrbits Package Lock Repair Utility v${VERSION}

Usage:
  node tools/repair-package-lock.js [options]

Options:
  --check       Validate package.json and package-lock.json (default)
  --fix         Back up and regenerate package-lock.json
  --root PATH   Set repository root directory
  --version     Display utility version
  --help        Display this help

Examples:
  node tools/repair-package-lock.js
  node tools/repair-package-lock.js --check
  node tools/repair-package-lock.js --fix
  node tools/repair-package-lock.js --root /path/to/MedOrbits --fix

Safety:
  --fix runs npm install --package-lock-only with --ignore-scripts.
  npm may access the configured package registry.
  Existing package-lock.json files are backed up before repair.
`);
}

function parseVersion(value) {
  const match = String(value).match(/^v?(\d+)\.(\d+)\.(\d+)/);

  if (!match) {
    return null;
  }

  return match.slice(1).map(Number);
}

function versionAtLeast(actual, minimum) {
  const parsed = parseVersion(actual);

  if (!parsed) {
    return false;
  }

  for (let i = 0; i < minimum.length; i += 1) {
    if (parsed[i] > minimum[i]) return true;
    if (parsed[i] < minimum[i]) return false;
  }

  return true;
}

function checkRuntime() {
  if (!versionAtLeast(process.version, MIN_NODE)) {
    throw new Error(
      `Node.js ${MIN_NODE.join(".")} or newer is required. Found ${process.version}.`,
    );
  }

  const result = spawnSync("npm", ["--version"], {
    encoding: "utf8",
    timeout: 15000,
    windowsHide: true,
    shell: process.platform === "win32",
  });

  if (result.error || result.status !== 0) {
    throw new Error(
      `Unable to execute npm --version. ${
        result.error?.message || result.stderr || "npm returned an error."
      }`,
    );
  }

  const npmVersion = result.stdout.trim();

  if (!versionAtLeast(npmVersion, MIN_NPM)) {
    throw new Error(
      `npm ${MIN_NPM.join(".")} or newer is required. Found ${npmVersion}.`,
    );
  }

  log(`Node.js: ${process.version}`);
  log(`npm: ${npmVersion}`);
}

function assertSafeDirectory(directory) {
  const resolved = path.resolve(directory);
  const stat = fs.lstatSync(resolved);

  if (stat.isSymbolicLink()) {
    throw new Error(`Repository root must not be a symbolic link: ${resolved}`);
  }

  if (!stat.isDirectory()) {
    throw new Error(`Repository root is not a directory: ${resolved}`);
  }

  return resolved;
}

function readJsonFile(filePath, label) {
  let stat;

  try {
    stat = fs.lstatSync(filePath);
  } catch (error) {
    if (error.code === "ENOENT") {
      return null;
    }

    throw error;
  }

  if (stat.isSymbolicLink()) {
    throw new Error(`${label} must not be a symbolic link.`);
  }

  if (!stat.isFile()) {
    throw new Error(`${label} is not a regular file.`);
  }

  if (stat.size > 20 * 1024 * 1024) {
    throw new Error(`${label} exceeds the 20 MB safety limit.`);
  }

  const flags = fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0);
  const fd = fs.openSync(filePath, flags);

  try {
    const currentStat = fs.fstatSync(fd);

    if (!currentStat.isFile()) {
      throw new Error(`${label} is not a regular file.`);
    }

    const content = fs.readFileSync(fd, "utf8");

    try {
      return JSON.parse(content);
    } catch (error) {
      throw new Error(`${label} contains invalid JSON: ${error.message}`);
    }
  } finally {
    fs.closeSync(fd);
  }
}

function normalize(value) {
  if (Array.isArray(value)) {
    return value.map(normalize);
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, normalize(value[key])]),
    );
  }

  return value;
}

function sameJson(a, b) {
  return JSON.stringify(normalize(a)) === JSON.stringify(normalize(b));
}

function validatePackage(packageJson) {
  const issues = [];

  if (!packageJson || typeof packageJson !== "object") {
    return ["package.json must contain a JSON object."];
  }

  if (typeof packageJson.name !== "string" || !packageJson.name.trim()) {
    issues.push("package.json is missing a valid name.");
  }

  if (
    typeof packageJson.version !== "string" ||
    !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(
      packageJson.version,
    )
  ) {
    issues.push("package.json is missing a valid semantic version.");
  }

  if (
    packageJson.type !== undefined &&
    !["module", "commonjs"].includes(packageJson.type)
  ) {
    issues.push('package.json "type" must be "module" or "commonjs".');
  }

  for (const field of [
    "dependencies",
    "devDependencies",
    "optionalDependencies",
    "peerDependencies",
  ]) {
    if (
      packageJson[field] !== undefined &&
      (!packageJson[field] ||
        typeof packageJson[field] !== "object" ||
        Array.isArray(packageJson[field]))
    ) {
      issues.push(`package.json "${field}" must be an object.`);
    }
  }

  return issues;
}

function validateLockfile(packageJson, lockJson) {
  const issues = [];

  if (!lockJson || typeof lockJson !== "object") {
    return ["package-lock.json must contain a JSON object."];
  }

  if (lockJson.lockfileVersion !== 2 && lockJson.lockfileVersion !== 3) {
    issues.push(
      `Unsupported lockfileVersion: ${String(lockJson.lockfileVersion)}. Expected 2 or 3.`,
    );
  }

  if (lockJson.name && lockJson.name !== packageJson.name) {
    issues.push(
      `Lockfile name mismatch: expected "${packageJson.name}", found "${lockJson.name}".`,
    );
  }

  if (lockJson.version && lockJson.version !== packageJson.version) {
    issues.push(
      `Lockfile version mismatch: expected "${packageJson.version}", found "${lockJson.version}".`,
    );
  }

  const rootPackage = lockJson.packages?.[""];

  if (!rootPackage || typeof rootPackage !== "object") {
    issues.push('Lockfile is missing the root "packages[\"\"]" entry.');
    return issues;
  }

  if (rootPackage.name && rootPackage.name !== packageJson.name) {
    issues.push(
      `Root package name mismatch: expected "${packageJson.name}", found "${rootPackage.name}".`,
    );
  }

  if (rootPackage.version && rootPackage.version !== packageJson.version) {
    issues.push(
      `Root package version mismatch: expected "${packageJson.version}", found "${rootPackage.version}".`,
    );
  }

  for (const field of [
    "dependencies",
    "devDependencies",
    "optionalDependencies",
    "peerDependencies",
  ]) {
    const expected = packageJson[field] || {};
    const actual = rootPackage[field] || {};

    if (!sameJson(expected, actual)) {
      issues.push(
        `Root ${field} in package-lock.json does not match package.json.`,
      );
    }
  }

  return issues;
}

function makeBackup(lockPath) {
  if (!fs.existsSync(lockPath)) {
    return null;
  }

  const timestamp = new Date()
    .toISOString()
    .replace(/[:.]/g, "-");

  const backupPath = `${lockPath}.backup-${timestamp}`;

  fs.copyFileSync(
    lockPath,
    backupPath,
    fs.constants.COPYFILE_EXCL,
  );

  log(`Backup created: ${path.basename(backupPath)}`);

  return backupPath;
}

function runNpmRepair(root) {
  const command = "npm";
  const args = [
    "install",
    "--package-lock-only",
    "--ignore-scripts",
    "--no-audit",
    "--no-fund",
  ];

  log("Regenerating package-lock.json...");
  log("Dependency lifecycle scripts are disabled.");

  const result = spawnSync(command, args, {
    cwd: root,
    encoding: "utf8",
    stdio: "inherit",
    timeout: 15 * 60 * 1000,
    windowsHide: true,
    shell: process.platform === "win32",
    env: {
      ...process.env,
      npm_config_ignore_scripts: "true",
      npm_config_audit: "false",
      npm_config_fund: "false",
    },
  });

  if (result.error) {
    throw new Error(`npm repair could not start: ${result.error.message}`);
  }

  if (result.signal) {
    throw new Error(`npm repair was interrupted by ${result.signal}.`);
  }

  if (result.status !== 0) {
    throw new Error(`npm repair failed with exit code ${result.status}.`);
  }
}

function restoreBackup(backupPath, lockPath) {
  if (!backupPath) {
    return false;
  }

  const currentStat = fs.existsSync(lockPath)
    ? fs.lstatSync(lockPath)
    : null;

  if (currentStat?.isSymbolicLink()) {
    throw new Error(
      "Cannot safely restore backup because package-lock.json became a symbolic link.",
    );
  }

  const temporaryPath = path.join(
    path.dirname(lockPath),
    `.package-lock.restore-${process.pid}-${Date.now()}.tmp`,
  );

  fs.copyFileSync(backupPath, temporaryPath, fs.constants.COPYFILE_EXCL);
  fs.renameSync(temporaryPath, lockPath);

  return true;
}

function main() {
  let options;

  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    fail(error.message);
    return;
  }

  if (options.help) {
    showHelp();
    return;
  }

  if (options.version) {
    console.log(VERSION);
    return;
  }

  try {
    checkRuntime();

    const root = assertSafeDirectory(options.root);
    const packagePath = path.join(root, "package.json");
    const lockPath = path.join(root, "package-lock.json");

    log(`Repository: ${root}`);

    const packageJson = readJsonFile(packagePath, "package.json");

    if (!packageJson) {
      throw new Error("package.json was not found in the repository root.");
    }

    const packageIssues = validatePackage(packageJson);

    if (packageIssues.length > 0) {
      packageIssues.forEach((issue) => warn(issue));
      fail("package.json validation failed.", EXIT.ISSUES);
      return;
    }

    log(`Package: ${packageJson.name}`);
    log(`Version: ${packageJson.version}`);

    const lockJson = readJsonFile(lockPath, "package-lock.json");

    if (!options.fix) {
      if (!lockJson) {
        warn("package-lock.json does not exist.");
        warn("Run this utility with --fix to generate it.");
        fail("Lockfile check failed.", EXIT.ISSUES);
        return;
      }

      const issues = validateLockfile(packageJson, lockJson);

      if (issues.length > 0) {
        issues.forEach((issue) => warn(issue));
        fail(
          "Lockfile validation failed. Review the issues, then use --fix if regeneration is intended.",
          EXIT.ISSUES,
        );
        return;
      }

      log("package.json and package-lock.json are consistent.");
      log("No files were changed.");
      return;
    }

    const backupPath = makeBackup(lockPath);

    try {
      runNpmRepair(root);

      const repairedPackage = readJsonFile(
        packagePath,
        "package.json",
      );

      const repairedLock = readJsonFile(
        lockPath,
        "package-lock.json",
      );

      if (!repairedPackage || !repairedLock) {
        throw new Error("Required package files are missing after repair.");
      }

      const postRepairIssues = [
        ...validatePackage(repairedPackage),
        ...validateLockfile(repairedPackage, repairedLock),
      ];

      if (postRepairIssues.length > 0) {
        postRepairIssues.forEach((issue) => warn(issue));
        throw new Error("Generated lockfile did not pass validation.");
      }

      log("Lockfile repair completed successfully.");
      log("package.json was not intentionally modified.");

      if (backupPath) {
        log(`Original lockfile backup: ${path.basename(backupPath)}`);
      }
    } catch (error) {
      warn(`Repair failed: ${error.message}`);

      if (backupPath) {
        try {
          restoreBackup(backupPath, lockPath);
          warn("Original package-lock.json was restored from backup.");
        } catch (restoreError) {
          warn(`Automatic restoration failed: ${restoreError.message}`);
          warn(`Manual backup location: ${backupPath}`);
        }
      } else {
        warn("No previous lockfile existed to restore.");
      }

      fail("Lockfile repair did not complete.", EXIT.ERROR);
    }
  } catch (error) {
    fail(error.message, EXIT.ERROR);
  }
}

main();
