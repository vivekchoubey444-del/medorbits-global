#!/usr/bin/env node
/**
 * MedOrbits - Package Lock Repair Utility
 * File: tools/repair-package-lock.js
 * Version: 3.0.0
 *
 * Requirements:
 *   - Node.js >= 22.0.0
 *   - npm >= 10.8.0
 *
 * Default:
 *   node tools/repair-package-lock.js
 *
 * Check:
 *   node tools/repair-package-lock.js --check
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
 *   - Backups are never automatically deleted.
 *   - Failed repairs restore the original lockfile.
 *   - Newly generated invalid lockfiles are removed on failure.
 *   - package.json is checked for unexpected modifications.
 *   - Dependency lifecycle scripts are disabled.
 *   - No application code, database, deployment, or Git operations.
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";


/* ==========================================================================
   01. VERSION AND CONFIGURATION
   ========================================================================== */

const VERSION = "3.0.0";

const MIN_NODE = [22, 0, 0];
const MIN_NPM = [10, 8, 0];

const MAX_JSON_SIZE = 20 * 1024 * 1024;
const NPM_TIMEOUT = 15 * 60 * 1000;

const SCRIPT_DIR = path.dirname(
  fileURLToPath(import.meta.url),
);

const DEFAULT_ROOT = path.resolve(
  SCRIPT_DIR,
  "..",
);

const EXIT = Object.freeze({
  OK: 0,
  ISSUES: 1,
  ERROR: 2,
  INTERRUPTED: 130,
});


/* ==========================================================================
   02. LOGGING
   ========================================================================== */

function log(message = "") {
  console.log(`[MedOrbits Lock Repair] ${message}`);
}

function warn(message) {
  console.warn(`[MedOrbits Lock Repair] WARNING: ${message}`);
}

function error(message) {
  console.error(`[MedOrbits Lock Repair] ERROR: ${message}`);
}

function fail(message, code = EXIT.ERROR) {
  error(message);
  process.exitCode = code;
}


/* ==========================================================================
   03. COMMAND-LINE ARGUMENTS
   ========================================================================== */

function parseArgs(argv) {
  const options = {
    root: DEFAULT_ROOT,
    fix: false,
    help: false,
    version: false,
  };

  let modeSpecified = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];

    switch (arg) {
      case "--fix":
        if (modeSpecified && !options.fix) {
          throw new Error(
            "--fix and --check cannot be used together.",
          );
        }

        options.fix = true;
        modeSpecified = true;
        break;

      case "--check":
        if (modeSpecified && options.fix) {
          throw new Error(
            "--fix and --check cannot be used together.",
          );
        }

        options.fix = false;
        modeSpecified = true;
        break;

      case "--root": {
        const value = argv[i + 1];

        if (!value || value.startsWith("--")) {
          throw new Error(
            "--root requires a directory path.",
          );
        }

        options.root = path.resolve(value);
        i += 1;
        break;
      }

      case "--help":
      case "-h":
        options.help = true;
        break;

      case "--version":
        options.version = true;
        break;

      default:
        throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return options;
}


/* ==========================================================================
   04. HELP
   ========================================================================== */

function showHelp() {
  console.log(`
MedOrbits Package Lock Repair Utility v${VERSION}

USAGE
  node tools/repair-package-lock.js [options]

OPTIONS
  --check       Validate package.json and package-lock.json (default)
  --fix         Back up and regenerate package-lock.json
  --root PATH   Set repository root directory
  --version     Display utility version
  --help        Display this help

EXAMPLES
  node tools/repair-package-lock.js
  node tools/repair-package-lock.js --check
  node tools/repair-package-lock.js --fix
  node tools/repair-package-lock.js --root .
  node tools/repair-package-lock.js --root /path/to/MedOrbits --fix

REPAIR BEHAVIOR
  - Creates a backup before modifying an existing lockfile.
  - Uses npm install --package-lock-only.
  - Disables dependency lifecycle scripts.
  - Disables npm audit and funding operations.
  - Validates the generated lockfile.
  - Restores the original lockfile if repair fails.
  - Retains recovery backups.

SECURITY
  - Read-only by default.
  - No Git operations.
  - No deployment operations.
  - No application source modifications.
  - No database operations.
  - No package installation beyond lockfile generation.
`);
}


/* ==========================================================================
   05. VERSION VALIDATION
   ========================================================================== */

function parseVersion(value) {
  const match = String(value).trim().match(
    /^v?(\d+)\.(\d+)\.(\d+)(?:[-+][0-9A-Za-z.-]+)?$/,
  );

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
    if (parsed[i] > minimum[i]) {
      return true;
    }

    if (parsed[i] < minimum[i]) {
      return false;
    }
  }

  return true;
}


/* ==========================================================================
   06. RUNTIME VALIDATION
   ========================================================================== */

function checkRuntime() {
  if (!versionAtLeast(process.version, MIN_NODE)) {
    throw new Error(
      `Node.js ${MIN_NODE.join(".")} or newer is required. ` +
      `Found ${process.version}.`,
    );
  }

  const result = spawnSync(
    "npm",
    ["--version"],
    {
      encoding: "utf8",
      timeout: 15000,
      windowsHide: true,
      shell: process.platform === "win32",
    },
  );

  if (result.error) {
    throw new Error(
      `Unable to execute npm --version: ${result.error.message}`,
    );
  }

  if (result.signal) {
    throw new Error(
      `npm version check was interrupted by ${result.signal}.`,
    );
  }

  if (result.status !== 0) {
    throw new Error(
      `npm --version failed: ${result.stderr || "Unknown error."}`,
    );
  }

  const npmVersion = result.stdout.trim();

  if (!versionAtLeast(npmVersion, MIN_NPM)) {
    throw new Error(
      `npm ${MIN_NPM.join(".")} or newer is required. ` +
      `Found ${npmVersion}.`,
    );
  }

  log(`Node.js: ${process.version}`);
  log(`npm: ${npmVersion}`);

  return npmVersion;
}


/* ==========================================================================
   07. ROOT AND PATH VALIDATION
   ========================================================================== */

function assertSafeDirectory(directory) {
  const resolved = path.resolve(directory);

  let stat;

  try {
    stat = fs.lstatSync(resolved);
  } catch (cause) {
    throw new Error(
      `Unable to inspect repository root: ${resolved}`,
      { cause },
    );
  }

  if (stat.isSymbolicLink()) {
    throw new Error(
      `Repository root must not be a symbolic link: ${resolved}`,
    );
  }

  if (!stat.isDirectory()) {
    throw new Error(
      `Repository root is not a directory: ${resolved}`,
    );
  }

  return fs.realpathSync(resolved);
}

function assertSafeFilePath(root, filePath, label) {
  const resolvedRoot = path.resolve(root);
  const resolvedFile = path.resolve(filePath);

  const relative = path.relative(
    resolvedRoot,
    resolvedFile,
  );

  if (
    relative === "" ||
    relative === ".." ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative)
  ) {
    throw new Error(
      `${label} is outside the repository root.`,
    );
  }

  let current = resolvedRoot;

  for (const segment of relative.split(path.sep)) {
    current = path.join(current, segment);

    try {
      const stat = fs.lstatSync(current);

      if (stat.isSymbolicLink()) {
        throw new Error(
          `${label} contains a symbolic link: ${current}`,
        );
      }
    } catch (cause) {
      if (cause.code === "ENOENT") {
        continue;
      }

      throw cause;
    }
  }

  return resolvedFile;
}


/* ==========================================================================
   08. SAFE FILE READING
   ========================================================================== */

function readBytes(filePath, label) {
  let initialStat;

  try {
    initialStat = fs.lstatSync(filePath);
  } catch (cause) {
    if (cause.code === "ENOENT") {
      return null;
    }

    throw new Error(
      `Unable to inspect ${label}: ${cause.message}`,
      { cause },
    );
  }

  if (initialStat.isSymbolicLink()) {
    throw new Error(
      `${label} must not be a symbolic link.`,
    );
  }

  if (!initialStat.isFile()) {
    throw new Error(
      `${label} is not a regular file.`,
    );
  }

  if (initialStat.size > MAX_JSON_SIZE) {
    throw new Error(
      `${label} exceeds the ${MAX_JSON_SIZE} byte safety limit.`,
    );
  }

  const flags =
    fs.constants.O_RDONLY |
    (fs.constants.O_NOFOLLOW || 0);

  const descriptor = fs.openSync(
    filePath,
    flags,
  );

  try {
    const currentStat = fs.fstatSync(descriptor);

    if (!currentStat.isFile()) {
      throw new Error(
        `${label} is not a regular file.`,
      );
    }

    if (currentStat.size > MAX_JSON_SIZE) {
      throw new Error(
        `${label} exceeds the file-size safety limit.`,
      );
    }

    const content = fs.readFileSync(
      descriptor,
    );

    if (content.length > MAX_JSON_SIZE) {
      throw new Error(
        `${label} exceeds the file-size safety limit.`,
      );
    }

    return {
      content,
      stat: currentStat,
      hash: sha256(content),
    };
  } finally {
    fs.closeSync(descriptor);
  }
}

function readJsonFile(filePath, label) {
  const file = readBytes(filePath, label);

  if (!file) {
    return null;
  }

  let source = file.content.toString("utf8");

  if (source.charCodeAt(0) === 0xFEFF) {
    source = source.slice(1);
  }

  let data;

  try {
    data = JSON.parse(source);
  } catch (cause) {
    throw new Error(
      `${label} contains invalid JSON: ${cause.message}`,
      { cause },
    );
  }

  if (
    data === null ||
    typeof data !== "object" ||
    Array.isArray(data)
  ) {
    throw new Error(
      `${label} must contain a JSON object.`,
    );
  }

  return {
    data,
    content: file.content,
    hash: file.hash,
    stat: file.stat,
  };
}


/* ==========================================================================
   09. HASH AND COMPARISON UTILITIES
   ========================================================================== */

function sha256(value) {
  return crypto
    .createHash("sha256")
    .update(value)
    .digest("hex");
}

function normalize(value) {
  if (Array.isArray(value)) {
    return value.map(normalize);
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [
          key,
          normalize(value[key]),
        ]),
    );
  }

  return value;
}

function sameJson(first, second) {
  return JSON.stringify(normalize(first)) ===
    JSON.stringify(normalize(second));
}

function sameFileContent(first, second) {
  return Buffer.compare(first, second) === 0;
}


/* ==========================================================================
   10. PACKAGE MANIFEST VALIDATION
   ========================================================================== */

function validatePackage(packageJson) {
  const issues = [];

  if (
    !packageJson ||
    typeof packageJson !== "object" ||
    Array.isArray(packageJson)
  ) {
    return [
      "package.json must contain a JSON object.",
    ];
  }

  if (
    typeof packageJson.name !== "string" ||
    !packageJson.name.trim()
  ) {
    issues.push(
      "package.json is missing a valid name.",
    );
  }

  if (
    typeof packageJson.version !== "string" ||
    !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(
      packageJson.version,
    )
  ) {
    issues.push(
      "package.json is missing a valid semantic version.",
    );
  }

  if (
    packageJson.type !== undefined &&
    !["module", "commonjs"].includes(packageJson.type)
  ) {
    issues.push(
      'package.json "type" must be "module" or "commonjs".',
    );
  }

  const dependencyFields = [
    "dependencies",
    "devDependencies",
    "optionalDependencies",
    "peerDependencies",
  ];

  for (const field of dependencyFields) {
    if (packageJson[field] === undefined) {
      continue;
    }

    const value = packageJson[field];

    if (
      !value ||
      typeof value !== "object" ||
      Array.isArray(value)
    ) {
      issues.push(
        `package.json "${field}" must be an object.`,
      );
      continue;
    }

    for (const [name, version] of Object.entries(value)) {
      if (
        typeof name !== "string" ||
        !name.trim() ||
        typeof version !== "string" ||
        !version.trim()
      ) {
        issues.push(
          `Invalid dependency declaration in "${field}".`,
        );
      }
    }
  }

  return issues;
}


/* ==========================================================================
   11. LOCKFILE VALIDATION
   ========================================================================== */

function validateLockfile(packageJson, lockJson) {
  const issues = [];

  if (
    !lockJson ||
    typeof lockJson !== "object" ||
    Array.isArray(lockJson)
  ) {
    return [
      "package-lock.json must contain a JSON object.",
    ];
  }

  if (
    lockJson.lockfileVersion !== 2 &&
    lockJson.lockfileVersion !== 3
  ) {
    issues.push(
      `Unsupported lockfileVersion: ${String(lockJson.lockfileVersion)}. ` +
      "Expected 2 or 3.",
    );
  }

  if (
    lockJson.name &&
    lockJson.name !== packageJson.name
  ) {
    issues.push(
      `Lockfile name mismatch: expected "${packageJson.name}", ` +
      `found "${lockJson.name}".`,
    );
  }

  if (
    lockJson.version &&
    lockJson.version !== packageJson.version
  ) {
    issues.push(
      `Lockfile version mismatch: expected "${packageJson.version}", ` +
      `found "${lockJson.version}".`,
    );
  }

  if (
    !lockJson.packages ||
    typeof lockJson.packages !== "object" ||
    Array.isArray(lockJson.packages)
  ) {
    issues.push(
      'Lockfile is missing the "packages" object.',
    );

    return issues;
  }

  const rootPackage = lockJson.packages[""];

  if (
    !rootPackage ||
    typeof rootPackage !== "object" ||
    Array.isArray(rootPackage)
  ) {
    issues.push(
      'Lockfile is missing the root packages[""] entry.',
    );

    return issues;
  }

  if (
    rootPackage.name &&
    rootPackage.name !== packageJson.name
  ) {
    issues.push(
      `Root package name mismatch: expected "${packageJson.name}", ` +
      `found "${rootPackage.name}".`,
    );
  }

  if (
    rootPackage.version &&
    rootPackage.version !== packageJson.version
  ) {
    issues.push(
      `Root package version mismatch: expected "${packageJson.version}", ` +
      `found "${rootPackage.version}".`,
    );
  }

  const dependencyFields = [
    "dependencies",
    "devDependencies",
    "optionalDependencies",
    "peerDependencies",
  ];

  for (const field of dependencyFields) {
    const expected = packageJson[field] || {};
    const actual = rootPackage[field] || {};

    if (
      !actual ||
      typeof actual !== "object" ||
      Array.isArray(actual)
    ) {
      issues.push(
        `Lockfile root "${field}" must be an object.`,
      );
      continue;
    }

    if (!sameJson(expected, actual)) {
      issues.push(
        `Root ${field} in package-lock.json does not match package.json.`,
      );
    }
  }

  for (const [packagePath, metadata] of Object.entries(lockJson.packages)) {
    if (
      !metadata ||
      typeof metadata !== "object" ||
      Array.isArray(metadata)
    ) {
      issues.push(
        `Invalid lockfile package entry: ${packagePath || "<root>"}.`,
      );
    }

    if (
      packagePath.startsWith("/") ||
      packagePath.split("/").includes("..")
    ) {
      issues.push(
        `Unsafe lockfile package path: ${packagePath}.`,
      );
    }
  }

  return issues;
}


/* ==========================================================================
   12. BACKUP MANAGEMENT
   ========================================================================== */

function makeBackup(lockPath, originalBytes) {
  if (!originalBytes) {
    return null;
  }

  const timestamp = new Date()
    .toISOString()
    .replace(/[:.]/g, "-");

  const randomSuffix = crypto
    .randomBytes(5)
    .toString("hex");

  const backupPath = [
    lockPath,
    "backup",
    timestamp,
    process.pid,
    randomSuffix,
  ].join("-");

  const flags =
    fs.constants.O_WRONLY |
    fs.constants.O_CREAT |
    fs.constants.O_EXCL |
    (fs.constants.O_NOFOLLOW || 0);

  const descriptor = fs.openSync(
    backupPath,
    flags,
    0o600,
  );

  try {
    fs.writeFileSync(
      descriptor,
      originalBytes,
    );

    fs.fsyncSync(descriptor);
  } catch (cause) {
    try {
      fs.unlinkSync(backupPath);
    } catch {
      // Preserve the original write error.
    }

    throw cause;
  } finally {
    fs.closeSync(descriptor);
  }

  const originalStat = fs.statSync(lockPath);

  fs.chmodSync(
    backupPath,
    originalStat.mode & 0o777,
  );

  log(`Backup created: ${path.basename(backupPath)}`);
  log(`Backup SHA-256: ${sha256(originalBytes)}`);

  return backupPath;
}


/* ==========================================================================
   13. LOCKFILE RESTORATION
   ========================================================================== */

function restoreBackup(
  backupPath,
  lockPath,
  expectedCurrentHash,
) {
  if (!backupPath) {
    return false;
  }

  const current = readBytes(
    lockPath,
    "package-lock.json",
  );

  if (
    expectedCurrentHash &&
    current &&
    current.hash !== expectedCurrentHash
  ) {
    throw new Error(
      "package-lock.json changed unexpectedly after repair. " +
      "Automatic restoration was stopped to avoid overwriting another change.",
    );
  }

  if (!expectedCurrentHash && current) {
    throw new Error(
      "A package-lock.json file appeared during repair. " +
      "Automatic restoration was stopped.",
    );
  }

  const backup = readBytes(
    backupPath,
    "lockfile backup",
  );

  if (!backup) {
    throw new Error(
      "Original lockfile backup is missing.",
    );
  }

  const temporaryPath = path.join(
    path.dirname(lockPath),
    `.package-lock-restore-${process.pid}-${crypto.randomBytes(6).toString("hex")}.tmp`,
  );

  const flags =
    fs.constants.O_WRONLY |
    fs.constants.O_CREAT |
    fs.constants.O_EXCL |
    (fs.constants.O_NOFOLLOW || 0);

  const descriptor = fs.openSync(
    temporaryPath,
    flags,
    0o600,
  );

  try {
    fs.writeFileSync(
      descriptor,
      backup.content,
    );

    fs.fsyncSync(descriptor);
  } finally {
    fs.closeSync(descriptor);
  }

  try {
    fs.renameSync(
      temporaryPath,
      lockPath,
    );
  } catch (cause) {
    try {
      fs.unlinkSync(temporaryPath);
    } catch {
      // Preserve the original rename error.
    }

    throw cause;
  }

  if (
    sha256(fs.readFileSync(lockPath)) !== backup.hash
  ) {
    throw new Error(
      "Restored lockfile hash does not match the original backup.",
    );
  }

  return true;
}


/* ==========================================================================
   14. NPM LOCKFILE GENERATION
   ========================================================================== */

function runNpmRepair(root) {
  const args = [
    "install",
    "--package-lock-only",
    "--ignore-scripts",
    "--no-audit",
    "--no-fund",
    "--no-progress",
    "--no-update-notifier",
  ];

  log("Regenerating package-lock.json...");
  log("Dependency lifecycle scripts are disabled.");
  log("npm audit and funding operations are disabled.");

  const result = spawnSync(
    "npm",
    args,
    {
      cwd: root,
      encoding: "utf8",
      stdio: "inherit",
      timeout: NPM_TIMEOUT,
      windowsHide: true,
      shell: process.platform === "win32",
      env: {
        ...process.env,
        NPM_CONFIG_IGNORE_SCRIPTS: "true",
        NPM_CONFIG_AUDIT: "false",
        NPM_CONFIG_FUND: "false",
        NPM_CONFIG_UPDATE_NOTIFIER: "false",
        NPM_CONFIG_PROGRESS: "false",
      },
    },
  );

  if (result.error) {
    throw new Error(
      `npm repair could not start: ${result.error.message}`,
    );
  }

  if (result.signal) {
    throw new Error(
      `npm repair was interrupted by ${result.signal}.`,
    );
  }

  if (result.status === null) {
    throw new Error(
      "npm repair did not return an exit status.",
    );
  }

  if (result.status !== 0) {
    throw new Error(
      `npm repair failed with exit code ${result.status}.`,
    );
  }

  log("npm lockfile generation command completed.");
}


/* ==========================================================================
   15. PACKAGE MANIFEST INTEGRITY
   ========================================================================== */

function verifyPackageManifest(
  packagePath,
  originalHash,
) {
  const current = readBytes(
    packagePath,
    "package.json",
  );

  if (!current) {
    throw new Error(
      "package.json disappeared during lockfile repair.",
    );
  }

  if (current.hash !== originalHash) {
    throw new Error(
      "package.json changed during lockfile repair. " +
      "The utility will not silently accept a manifest modification.",
    );
  }

  return true;
}


/* ==========================================================================
   16. POST-REPAIR VALIDATION
   ========================================================================== */

function validateRepairedFiles(
  packagePath,
  lockPath,
  originalPackageHash,
) {
  verifyPackageManifest(
    packagePath,
    originalPackageHash,
  );

  const packageResult = readJsonFile(
    packagePath,
    "package.json",
  );

  const lockResult = readJsonFile(
    lockPath,
    "package-lock.json",
  );

  if (!packageResult || !lockResult) {
    throw new Error(
      "Required package files are missing after repair.",
    );
  }

  const issues = [
    ...validatePackage(packageResult.data),
    ...validateLockfile(
      packageResult.data,
      lockResult.data,
    ),
  ];

  if (issues.length > 0) {
    issues.forEach(warn);

    throw new Error(
      "Generated lockfile failed post-repair validation.",
    );
  }

  return {
    packageHash: packageResult.hash,
    lockHash: lockResult.hash,
  };
}


/* ==========================================================================
   17. REPAIR TRANSACTION
   ========================================================================== */

function repairLockfile(
  root,
  packagePath,
  lockPath,
  originalPackage,
  originalLock,
) {
  let backupPath = null;
  let generatedLockHash = null;

  try {
    // Verify that source files have not changed since validation.
    const currentPackage = readBytes(
      packagePath,
      "package.json",
    );

    if (
      !currentPackage ||
      currentPackage.hash !== originalPackage.hash
    ) {
      throw new Error(
        "package.json changed before repair started.",
      );
    }

    const currentLock = readBytes(
      lockPath,
      "package-lock.json",
    );

    if (
      (originalLock === null && currentLock !== null) ||
      (
        originalLock !== null &&
        (
          currentLock === null ||
          currentLock.hash !== originalLock.hash
        )
      )
    ) {
      throw new Error(
        "package-lock.json changed before repair started.",
      );
    }

    if (originalLock) {
      backupPath = makeBackup(
        lockPath,
        originalLock.content,
      );
    }

    runNpmRepair(root);

    const repairedLock = readBytes(
      lockPath,
      "package-lock.json",
    );

    if (!repairedLock) {
      throw new Error(
        "npm did not generate package-lock.json.",
      );
    }

    generatedLockHash = repairedLock.hash;

    validateRepairedFiles(
      packagePath,
      lockPath,
      originalPackage.hash,
    );

    log("Lockfile repair completed successfully.");
    log("package.json integrity verified.");

    if (backupPath) {
      log(`Recovery backup retained: ${backupPath}`);
    } else {
      log("No previous lockfile existed; a new lockfile was created.");
    }

    return true;
  } catch (repairError) {
    warn(`Repair failed: ${repairError.message}`);

    try {
      if (backupPath) {
        restoreBackup(
          backupPath,
          lockPath,
          generatedLockHash,
        );

        warn("Original package-lock.json restored.");
        warn(`Recovery backup retained: ${backupPath}`);
      } else {
        const current = readBytes(
          lockPath,
          "package-lock.json",
        );

        if (current) {
          if (
            generatedLockHash &&
            current.hash !== generatedLockHash
          ) {
            throw new Error(
              "Generated lockfile changed unexpectedly. " +
              "It was not removed.",
            );
          }

          if (!generatedLockHash) {
            throw new Error(
              "A lockfile appeared during failed repair. " +
              "It was not removed.",
            );
          }

          fs.unlinkSync(lockPath);
          warn("Newly generated lockfile removed.");
        }
      }
    } catch (restoreError) {
      warn(
        `Automatic recovery failed: ${restoreError.message}`,
      );

      if (backupPath) {
        warn(`Manual recovery backup: ${backupPath}`);
      }
    }

    throw repairError;
  }
}


/* ==========================================================================
   18. READ-ONLY CHECK MODE
   ========================================================================== */

function runCheck(
  packageJson,
  lockJson,
) {
  if (!lockJson) {
    warn("package-lock.json does not exist.");
    warn("Run this utility with --fix to generate it.");

    fail(
      "Lockfile check failed.",
      EXIT.ISSUES,
    );

    return false;
  }

  const issues = validateLockfile(
    packageJson,
    lockJson.data,
  );

  if (issues.length > 0) {
    issues.forEach(warn);

    fail(
      "Lockfile validation failed. Review the issues, then use --fix if regeneration is intended.",
      EXIT.ISSUES,
    );

    return false;
  }

  log("package.json and package-lock.json are consistent.");
  log("No files were changed.");

  return true;
}


/* ==========================================================================
   19. MAIN APPLICATION
   ========================================================================== */

function main() {
  let options;

  try {
    options = parseArgs(
      process.argv.slice(2),
    );
  } catch (cause) {
    fail(cause.message);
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

    const root = assertSafeDirectory(
      options.root,
    );

    const packagePath = assertSafeFilePath(
      root,
      path.join(root, "package.json"),
      "package.json",
    );

    const lockPath = assertSafeFilePath(
      root,
      path.join(root, "package-lock.json"),
      "package-lock.json",
    );

    log(`Repository: ${root}`);

    const packageResult = readJsonFile(
      packagePath,
      "package.json",
    );

    if (!packageResult) {
      throw new Error(
        "package.json was not found in the repository root.",
      );
    }

    const packageIssues = validatePackage(
      packageResult.data,
    );

    if (packageIssues.length > 0) {
      packageIssues.forEach(warn);

      fail(
        "package.json validation failed.",
        EXIT.ISSUES,
      );

      return;
    }

    log(`Package: ${packageResult.data.name}`);
    log(`Version: ${packageResult.data.version}`);

    const lockResult = readJsonFile(
      lockPath,
      "package-lock.json",
    );

    if (!options.fix) {
      runCheck(
        packageResult.data,
        lockResult,
      );

      return;
    }

    repairLockfile(
      root,
      packagePath,
      lockPath,
      packageResult,
      lockResult,
    );
  } catch (cause) {
    fail(
      cause.message,
      EXIT.ERROR,
    );
  }
}


/* ==========================================================================
   20. PROCESS ENTRY POINT
   ========================================================================== */

process.on("SIGINT", () => {
  warn("Interrupted by user.");
  process.exit(EXIT.INTERRUPTED);
});

process.on("SIGTERM", () => {
  warn("Terminated by operating system.");
  process.exit(EXIT.INTERRUPTED);
});

main();