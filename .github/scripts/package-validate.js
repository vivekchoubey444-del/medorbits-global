/**
 * ============================================================
 * MEDORBITS GLOBAL | PACKAGE VALIDATION ENGINE
 * File: .github/scripts/package-validate.js
 * Version: 6.0.0
 * Policy: MO-PACKAGE-VALIDATION-001
 * Runtime: Node.js >= 20
 * ============================================================
 *
 * PURPOSE
 *   - Validate package.json and optional package-lock.json.
 *   - Inspect npm workspace declarations.
 *   - Validate package metadata and common field structures.
 *   - Detect duplicate JSON keys in strict mode.
 *   - Inspect optional package-manager configuration files.
 *   - Generate machine-readable validation reports.
 *   - Export GitHub Actions outputs.
 *
 * PERMISSIVE POLICY
 *   - Private packages: allowed.
 *   - Public packages: allowed.
 *   - Custom package names: allowed.
 *   - Custom version strings: allowed.
 *   - Flexible engine declarations: allowed.
 *   - Optional dependencies: allowed.
 *   - Optional scripts: allowed.
 *   - Missing package-lock.json: allowed.
 *   - Lockfile synchronization: not enforced.
 *   - Multiple package managers: not prohibited.
 *   - npm installation: never performed.
 *   - npm publication: never performed.
 *   - Package files: never modified.
 *
 * EXIT CODES
 *   0 = Validation passed.
 *   1 = Validation failed.
 *   2 = Invalid CLI arguments.
 *
 * USAGE
 *   node .github/scripts/package-validate.js
 *   node .github/scripts/package-validate.js --strict-json
 *   node .github/scripts/package-validate.js --verbose
 *   node .github/scripts/package-validate.js --report
 *   node .github/scripts/package-validate.js --workspace
 *
 * ============================================================
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const SCRIPT_DIRECTORY = path.dirname(fileURLToPath(import.meta.url));
const REPOSITORY_ROOT = path.resolve(SCRIPT_DIRECTORY, "../..");

const VERSION = "6.0.0";
const POLICY_ID = "MO-PACKAGE-VALIDATION-001";

const EXIT_CODES = Object.freeze({
  SUCCESS: 0,
  FAILURE: 1,
  ARGUMENT_ERROR: 2,
});

const OPTIONAL_REPOSITORY_FILES = Object.freeze([
  ".npmrc",
  ".nvmrc",
  ".node-version",
  "npm-shrinkwrap.json",
  "pnpm-lock.yaml",
  "yarn.lock",
  "bun.lock",
  "bun.lockb",
]);

const PACKAGE_OBJECT_FIELDS = Object.freeze([
  "dependencies",
  "devDependencies",
  "peerDependencies",
  "optionalDependencies",
  "scripts",
  "engines",
  "publishConfig",
  "funding",
  "directories",
  "os",
  "cpu",
]);

const PACKAGE_ARRAY_FIELDS = Object.freeze([
  "keywords",
  "files",
  "bundledDependencies",
  "bundleDependencies",
  "os",
  "cpu",
]);

const OPTIONS = {
  strictJson: false,
  verbose: false,
  report: false,
  workspace: false,
  strict: false,
  help: false,
  reportDirectory: ".github/reports",
};

const STATE = {
  startedAt: new Date().toISOString(),
  errors: [],
  warnings: [],
  notices: [],
  checks: 0,
  packages: [],
  files: [],
  reportPath: null,
};

const FILES = Object.freeze({
  package: path.join(REPOSITORY_ROOT, "package.json"),
  lock: path.join(REPOSITORY_ROOT, "package-lock.json"),
});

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

function parseArguments(argv) {
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];

    switch (argument) {
      case "--strict-json":
        OPTIONS.strictJson = true;
        break;

      case "--verbose":
        OPTIONS.verbose = true;
        break;

      case "--report":
        OPTIONS.report = true;
        break;

      case "--workspace":
        OPTIONS.workspace = true;
        break;

      case "--strict":
        OPTIONS.strict = true;
        break;

      case "--help":
      case "-h":
        OPTIONS.help = true;
        break;

      case "--report-dir": {
        const value = argv[index + 1];

        if (!value || value.startsWith("--")) {
          throw new Error("--report-dir requires a directory.");
        }

        OPTIONS.reportDirectory = value;
        index += 1;
        break;
      }

      default:
        throw new Error(`Unknown argument: ${argument}`);
    }
  }
}

function printHelp() {
  log(`
MedOrbits Package Validation Engine v${VERSION}

Usage:
  node .github/scripts/package-validate.js [options]

Options:
  --strict-json     Reject duplicate JSON keys.
  --strict          Treat validation warnings as failures.
  --verbose         Print package metadata.
  --workspace       Inspect declared npm workspace manifests.
  --report          Generate JSON validation report.
  --report-dir DIR  Set report output directory.
  --help, -h        Display this help.

No dependency installation or package modification is performed.
`);
}

function isPlainObject(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
}

function sha256(content) {
  return crypto
    .createHash("sha256")
    .update(content)
    .digest("hex");
}

/**
 * Strict JSON parser with duplicate-key detection.
 * JSON.parse remains the final syntax validator.
 */
function findDuplicateKeys(source) {
  const duplicates = [];
  const stack = [];
  let index = 0;

  function skipWhitespace() {
    while (
      index < source.length &&
      /\s/.test(source[index])
    ) {
      index += 1;
    }
  }

  function parseString() {
    const start = index;
    index += 1;

    while (index < source.length) {
      const character = source[index];

      if (character === "\\") {
        index += 2;
        continue;
      }

      if (character === '"') {
        index += 1;

        return JSON.parse(
          source.slice(start, index)
        );
      }

      index += 1;
    }

    throw new Error("Unterminated JSON string.");
  }

  while (index < source.length) {
    skipWhitespace();

    const character = source[index];

    if (character === '"') {
      const keyStart = index;
      const value = parseString();

      skipWhitespace();

      if (source[index] === ":") {
        const current = stack.at(-1);

        if (current?.type === "object") {
          if (current.keys.has(value)) {
            duplicates.push({
              key: value,
              offset: keyStart,
            });
          }

          current.keys.add(value);
        }
      }

      continue;
    }

    if (character === "{") {
      stack.push({
        type: "object",
        keys: new Set(),
      });

      index += 1;
      continue;
    }

    if (character === "[") {
      stack.push({
        type: "array",
      });

      index += 1;
      continue;
    }

    if (character === "}" || character === "]") {
      stack.pop();
      index += 1;
      continue;
    }

    index += 1;
  }

  return duplicates;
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
    const stat = fs.lstatSync(filePath);

    if (stat.isSymbolicLink() || !stat.isFile()) {
      throw new Error("Expected a regular, non-symlink file.");
    }

    const content = fs.readFileSync(filePath, "utf8");

    if (!content.trim()) {
      throw new Error("File is empty.");
    }

    if (OPTIONS.strictJson) {
      const duplicates = findDuplicateKeys(content);

      if (duplicates.length > 0) {
        const details = duplicates
          .map((item) => `"${item.key}" at offset ${item.offset}`)
          .join(", ");

        throw new Error(`Duplicate JSON keys detected: ${details}`);
      }
    }

    const parsed = JSON.parse(content);

    if (!isPlainObject(parsed)) {
      throw new Error("Expected a JSON object.");
    }

    success(`${label} contains valid JSON.`);

    STATE.files.push({
      path: path.relative(REPOSITORY_ROOT, filePath),
      sizeBytes: stat.size,
      sha256: sha256(content),
      valid: true,
    });

    return parsed;
  } catch (exception) {
    error(`${label} is invalid: ${exception.message}`);

    STATE.files.push({
      path: path.relative(REPOSITORY_ROOT, filePath),
      valid: false,
      error: exception.message,
    });

    return null;
  }
}

function validateObjectField(pkg, field) {
  if (!Object.hasOwn(pkg, field)) {
    return;
  }

  const value = pkg[field];

  if (!isPlainObject(value)) {
    warning(
      `${field} is not an object. No package policy restriction applied.`
    );
    return;
  }

  for (const [key, item] of Object.entries(value)) {
    if (typeof item !== "string") {
      warning(
        `${field}.${key} is not a string.`
      );
    }
  }
}

function validateArrayField(pkg, field) {
  if (!Object.hasOwn(pkg, field)) {
    return;
  }

  if (!Array.isArray(pkg[field])) {
    warning(`${field} is not an array.`);
  }
}

function validatePackageStructure(pkg, label = "package.json") {
  section(`PACKAGE STRUCTURE: ${label}`);

  if (!check(`${label} is a JSON object`, () => isPlainObject(pkg))) {
    return;
  }

  const optionalFields = [
    "name",
    "version",
    "description",
    "main",
    "module",
    "browser",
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
    "contributors",
    "keywords",
    "files",
    "bin",
    "workspaces",
    "publishConfig",
    "funding",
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

  for (const field of PACKAGE_OBJECT_FIELDS) {
    validateObjectField(pkg, field);
  }

  for (const field of PACKAGE_ARRAY_FIELDS) {
    validateArrayField(pkg, field);
  }

  if (
    Object.hasOwn(pkg, "type") &&
    !["module", "commonjs"].includes(pkg.type)
  ) {
    warning(
      'The "type" field is not "module" or "commonjs".'
    );
  }

  if (
    Object.hasOwn(pkg, "workspaces") &&
    !Array.isArray(pkg.workspaces) &&
    !isPlainObject(pkg.workspaces)
  ) {
    warning("workspaces should be an array or an object.");
  }

  if (Object.hasOwn(pkg, "engines")) {
    notice("Runtime engine declarations are accepted without policy enforcement.");
  }

  if (Object.hasOwn(pkg, "scripts")) {
    notice("Package scripts are inspected but never executed.");
  }

  if (Object.hasOwn(pkg, "dependencies")) {
    notice("Runtime dependencies are accepted.");
  }

  if (Object.hasOwn(pkg, "devDependencies")) {
    notice("Development dependencies are accepted.");
  }

  if (Object.hasOwn(pkg, "optionalDependencies")) {
    notice("Optional dependencies are accepted.");
  }

  STATE.packages.push({
    name: typeof pkg.name === "string" ? pkg.name : null,
    version: typeof pkg.version === "string" ? pkg.version : null,
    private: pkg.private === true,
    packageManager:
      typeof pkg.packageManager === "string"
        ? pkg.packageManager
        : null,
    dependencyCounts: {
      dependencies: countKeys(pkg.dependencies),
      devDependencies: countKeys(pkg.devDependencies),
      peerDependencies: countKeys(pkg.peerDependencies),
      optionalDependencies: countKeys(pkg.optionalDependencies),
    },
  });

  if (OPTIONS.verbose) {
    log("");
    log("Package metadata:");

    log(
      JSON.stringify(
        {
          name: pkg.name,
          version: pkg.version,
          private: pkg.private,
          type: pkg.type,
          engines: pkg.engines,
          packageManager: pkg.packageManager,
          scripts: pkg.scripts,
          workspaces: pkg.workspaces,
        },
        null,
        2
      )
    );
  }
}

function countKeys(value) {
  return isPlainObject(value)
    ? Object.keys(value).length
    : 0;
}

function validateLockfile(lock) {
  section("LOCKFILE VALIDATION");

  if (!lock) {
    notice("No usable package-lock.json was found.");
    notice("Lockfile is not required by this validation policy.");
    return;
  }

  check(
    "package-lock.json is a JSON object",
    () => isPlainObject(lock)
  );

  if (Object.hasOwn(lock, "lockfileVersion")) {
    notice(`Lockfile version: ${String(lock.lockfileVersion)}`);
  } else {
    warning("Lockfile version is not specified.");
  }

  if (Object.hasOwn(lock, "name")) {
    notice(`Lockfile package name: ${String(lock.name)}`);
  }

  if (Object.hasOwn(lock, "version")) {
    notice(`Lockfile package version: ${String(lock.version)}`);
  }

  if (Object.hasOwn(lock, "packages")) {
    if (isPlainObject(lock.packages)) {
      success("Lockfile packages metadata is an object.");
    } else {
      warning("Lockfile packages metadata is not an object.");
    }
  }

  if (Object.hasOwn(lock, "dependencies")) {
    if (isPlainObject(lock.dependencies)) {
      success("Legacy lockfile dependencies metadata is an object.");
    } else {
      warning("Lockfile dependencies metadata is not an object.");
    }
  }

  notice("Lockfile synchronization is not enforced.");
}

function expandWorkspacePattern(pattern) {
  if (
    typeof pattern !== "string" ||
    !pattern.trim() ||
    pattern.startsWith("!") ||
    path.isAbsolute(pattern)
  ) {
    warning(`Unsupported workspace pattern: ${String(pattern)}`);
    return [];
  }

  const normalized = pattern
    .replaceAll("\\", "/")
    .replace(/\/+$/, "");

  if (
    normalized.split("/").includes("..") ||
    normalized.includes("**")
  ) {
    warning(`Workspace pattern skipped for safety: ${pattern}`);
    return [];
  }

  const segments = normalized.split("/");
  const wildcardIndex = segments.findIndex((segment) =>
    /[*?[\]{}]/.test(segment)
  );

  const baseSegments =
    wildcardIndex === -1
      ? segments
      : segments.slice(0, wildcardIndex);

  const baseDirectory = path.resolve(
    REPOSITORY_ROOT,
    ...baseSegments
  );

  if (
    baseDirectory !== REPOSITORY_ROOT &&
    !baseDirectory.startsWith(`${REPOSITORY_ROOT}${path.sep}`)
  ) {
    warning(`Workspace pattern escapes repository: ${pattern}`);
    return [];
  }

  if (!fs.existsSync(baseDirectory)) {
    return [];
  }

  const results = [];

  function visit(directory, depth = 0) {
    if (depth > 12) {
      return;
    }

    let entries;

    try {
      entries = fs.readdirSync(directory, {
        withFileTypes: true,
      });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (
        entry.isSymbolicLink() ||
        !entry.isDirectory() ||
        [
          "node_modules",
          ".git",
          ".next",
          "dist",
          "build",
          "coverage",
        ].includes(entry.name)
      ) {
        continue;
      }

      const child = path.join(directory, entry.name);

      if (matchesWorkspacePattern(
        path.relative(REPOSITORY_ROOT, child).replaceAll("\\", "/"),
        normalized
      )) {
        results.push(path.join(child, "package.json"));
      }

      visit(child, depth + 1);
    }
  }

  if (wildcardIndex === -1) {
    results.push(path.join(baseDirectory, "package.json"));
  } else {
    visit(baseDirectory);
  }

  return results;
}

function matchesWorkspacePattern(relativePath, pattern) {
  const regex = new RegExp(
    `^${pattern
      .split("/")
      .map((part) => {
        if (part === "*") return "[^/]+";
        if (part === "?") return "[^/]";
        return part.replace(/[.+^${}()|\\]/g, "\\$&");
      })
      .join("/")}$`
  );

  return regex.test(relativePath);
}

function validateWorkspaces(pkg) {
  section("NPM WORKSPACE VALIDATION");

  if (!OPTIONS.workspace) {
    notice("Workspace inspection is disabled. Use --workspace to enable.");
    return;
  }

  const workspaceConfig = pkg?.workspaces;

  if (!workspaceConfig) {
    notice("No npm workspaces are declared.");
    return;
  }

  const patterns = Array.isArray(workspaceConfig)
    ? workspaceConfig
    : workspaceConfig.packages;

  if (!Array.isArray(patterns)) {
    warning("Workspace packages declaration is not an array.");
    return;
  }

  const discovered = new Set();

  for (const pattern of patterns) {
    if (typeof pattern !== "string") {
      warning("Non-string workspace pattern encountered.");
      continue;
    }

    if (pattern.startsWith("!")) {
      notice(`Negative workspace pattern not expanded: ${pattern}`);
      continue;
    }

    for (const manifest of expandWorkspacePattern(pattern)) {
      discovered.add(path.resolve(manifest));
    }
  }

  if (discovered.size === 0) {
    notice("No workspace package manifests were discovered.");
    return;
  }

  for (const manifest of [...discovered].sort()) {
    const relative = path.relative(REPOSITORY_ROOT, manifest);

    if (!fs.existsSync(manifest)) {
      warning(`Workspace manifest is missing: ${relative}`);
      continue;
    }

    const workspacePackage = readJson(
      manifest,
      `Workspace ${relative}`,
      true
    );

    if (workspacePackage) {
      validatePackageStructure(
        workspacePackage,
        relative
      );
    }
  }

  notice(`Workspace manifests discovered: ${discovered.size}`);
}

function validateRepositoryFiles() {
  section("OPTIONAL REPOSITORY FILES");

  for (const relativePath of OPTIONAL_REPOSITORY_FILES) {
    const absolutePath = path.join(
      REPOSITORY_ROOT,
      relativePath
    );

    try {
      if (!fs.existsSync(absolutePath)) {
        notice(`${relativePath} is optional and not present.`);
        continue;
      }

      const stat = fs.lstatSync(absolutePath);

      if (stat.isSymbolicLink()) {
        warning(`${relativePath} is a symbolic link.`);
        continue;
      }

      if (!stat.isFile()) {
        warning(`${relativePath} is not a regular file.`);
        continue;
      }

      success(`${relativePath} is present.`);
    } catch (exception) {
      warning(`${relativePath}: ${exception.message}`);
    }
  }
}

function resolveReportDirectory() {
  const destination = path.resolve(
    REPOSITORY_ROOT,
    OPTIONS.reportDirectory
  );

  if (
    destination !== REPOSITORY_ROOT &&
    !destination.startsWith(`${REPOSITORY_ROOT}${path.sep}`)
  ) {
    throw new Error("Report directory must remain inside the repository.");
  }

  return destination;
}

function writeReport() {
  if (!OPTIONS.report) {
    return;
  }

  section("REPORT GENERATION");

  try {
    const directory = resolveReportDirectory();

    fs.mkdirSync(directory, {
      recursive: true,
    });

    const directoryStat = fs.lstatSync(directory);

    if (directoryStat.isSymbolicLink() || !directoryStat.isDirectory()) {
      throw new Error("Report directory is not a regular directory.");
    }

    const report = {
      schemaVersion: "1.0.0",
      generator: {
        name: "MedOrbits Package Validation Engine",
        version: VERSION,
        policy: POLICY_ID,
      },
      repository: path.basename(REPOSITORY_ROOT),
      runtime: {
        node: process.version,
        platform: process.platform,
        architecture: process.arch,
      },
      options: { ...OPTIONS },
      summary: {
        checks: STATE.checks,
        errors: STATE.errors.length,
        warnings: STATE.warnings.length,
        notices: STATE.notices.length,
        packages: STATE.packages.length,
      },
      packages: STATE.packages,
      files: STATE.files,
      errors: STATE.errors,
      warnings: STATE.warnings,
      notices: STATE.notices,
      startedAt: STATE.startedAt,
      completedAt: new Date().toISOString(),
    };

    const filename = `package-validation-${Date.now()}.json`;
    const destination = path.join(directory, filename);
    const temporary = `${destination}.tmp`;

    const content = `${JSON.stringify(report, null, 2)}\n`;

    fs.writeFileSync(temporary, content, {
      encoding: "utf8",
      flag: "wx",
    });

    fs.renameSync(temporary, destination);

    STATE.reportPath = path.relative(
      REPOSITORY_ROOT,
      destination
    );

    success(`Report generated: ${STATE.reportPath}`);
  } catch (exception) {
    error(`Report generation failed: ${exception.message}`);
  }
}

function writeGitHubOutputs() {
  const outputFile = process.env.GITHUB_OUTPUT;

  if (!outputFile) {
    return;
  }

  try {
    const outputs = [
      `validation_status=${STATE.errors.length === 0 ? "passed" : "failed"}`,
      `validation_checks=${STATE.checks}`,
      `validation_errors=${STATE.errors.length}`,
      `validation_warnings=${STATE.warnings.length}`,
      `validated_packages=${STATE.packages.length}`,
      `validation_report=${STATE.reportPath ?? ""}`,
    ].join("\n") + "\n";

    fs.appendFileSync(outputFile, outputs, "utf8");
    success("GitHub Actions outputs exported.");
  } catch (exception) {
    error(`GitHub Actions output export failed: ${exception.message}`);
  }
}

function printSummary() {
  section("VALIDATION SUMMARY");

  log(`Version:          ${VERSION}`);
  log(`Policy:           ${POLICY_ID}`);
  log(`Checks performed: ${STATE.checks}`);
  log(`Packages:         ${STATE.packages.length}`);
  log(`Warnings:         ${STATE.warnings.length}`);
  log(`Notices:          ${STATE.notices.length}`);
  log(`Errors:           ${STATE.errors.length}`);

  log("");
  log("PERMISSIVE PACKAGE POLICY");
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
  log("  Package modification:      DISABLED");

  log("");

  if (STATE.errors.length > 0) {
    log("RESULT: FAILED");

    for (const item of STATE.errors) {
      log(`  - ${item}`);
    }

    return EXIT_CODES.FAILURE;
  }

  if (OPTIONS.strict && STATE.warnings.length > 0) {
    log("RESULT: FAILED (STRICT MODE)");
    log("Warnings are treated as failures.");

    return EXIT_CODES.FAILURE;
  }

  log("RESULT: PASSED");
  log("Package validation completed successfully.");

  return EXIT_CODES.SUCCESS;
}

function main() {
  section("MEDORBITS PACKAGE VALIDATION ENGINE");

  log(`Version:     ${VERSION}`);
  log(`Policy:      ${POLICY_ID}`);
  log(`Repository:  ${REPOSITORY_ROOT}`);
  log(`Runtime:     ${process.version}`);
  log(`Strict JSON: ${OPTIONS.strictJson ? "enabled" : "disabled"}`);
  log(`Strict mode: ${OPTIONS.strict ? "enabled" : "disabled"}`);

  if (Number(process.versions.node.split(".")[0]) < 20) {
    error("Node.js 20 or newer is required.");
    return printSummary();
  }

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

  validateWorkspaces(pkg);
  validateRepositoryFiles();

  writeReport();

  return printSummary();
}

try {
  parseArguments(process.argv.slice(2));

  if (OPTIONS.help) {
    printHelp();
  } else {
    const exitCode = main();

    writeGitHubOutputs();

    if (
      OPTIONS.strict &&
      STATE.errors.length === 0 &&
      STATE.warnings.length > 0
    ) {
      process.exitCode = EXIT_CODES.FAILURE;
    } else {
      process.exitCode = exitCode;
    }
  }
} catch (exception) {
  console.error("");
  console.error(`Package validation error: ${exception.message}`);

  process.exitCode = exception.message.startsWith("Unknown argument:") ||
    exception.message.includes("--report-dir")
    ? EXIT_CODES.ARGUMENT_ERROR
    : EXIT_CODES.FAILURE;
}
