#!/usr/bin/env node
/**
 * =============================================================================
 * MEDORBITS GLOBAL | ADVANCED PACKAGE VALIDATION ENGINE
 * File: .github/scripts/package-validate.js
 * Version: 7.0.0
 * Policy: MO-PACKAGE-VALIDATION-001
 * Runtime: Node.js >= 20
 * =============================================================================
 *
 * CAPABILITIES
 *   - Package manifest validation
 *   - Optional lockfile validation
 *   - Strict duplicate JSON key detection
 *   - npm workspace discovery and validation
 *   - Package metadata and dependency inspection
 *   - Engine and script metadata inspection
 *   - Optional package-manager configuration inspection
 *   - JSON and Markdown reports
 *   - Report rotation
 *   - GitHub Actions outputs and annotations
 *   - CI integration
 *   - Configurable file size limits
 *   - Automated repository discovery
 *   - Read-only package validation
 *
 * PERMISSIVE POLICY
 *   - Private and public packages allowed.
 *   - Custom names and versions allowed.
 *   - Flexible engine declarations allowed.
 *   - Optional dependencies and scripts allowed.
 *   - Missing package-lock.json allowed.
 *   - Multiple package managers are not prohibited.
 *   - No dependency installation.
 *   - No package publication.
 *   - No package modification.
 *
 * EXIT CODES
 *   0 = Validation passed
 *   1 = Validation failed
 *   2 = Invalid CLI arguments
 *   130 = Interrupted
 * =============================================================================
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const SCRIPT_DIRECTORY = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = path.resolve(SCRIPT_DIRECTORY, "../..");

const VERSION = "7.0.0";
const POLICY_ID = "MO-PACKAGE-VALIDATION-001";

const EXIT = Object.freeze({
  SUCCESS: 0,
  FAILURE: 1,
  ARGUMENT_ERROR: 2,
  INTERRUPTED: 130,
});

const LIMITS = Object.freeze({
  PACKAGE_BYTES: 10 * 1024 * 1024,
  LOCKFILE_BYTES: 100 * 1024 * 1024,
  CONFIG_BYTES: 2 * 1024 * 1024,
  REPORT_BYTES: 20 * 1024 * 1024,
  WORKSPACE_DEPTH: 12,
  MAX_WORKSPACE_MANIFESTS: 1000,
  MAX_REPORTS: 30,
});

const OBJECT_FIELDS = Object.freeze([
  "dependencies",
  "devDependencies",
  "peerDependencies",
  "optionalDependencies",
  "scripts",
  "engines",
  "publishConfig",
  "directories",
  "bin",
  "exports",
  "imports",
]);

const ARRAY_FIELDS = Object.freeze([
  "keywords",
  "files",
  "bundledDependencies",
  "bundleDependencies",
  "os",
  "cpu",
]);

const OPTIONAL_FILES = Object.freeze([
  ".npmrc",
  ".nvmrc",
  ".node-version",
  "npm-shrinkwrap.json",
  "pnpm-lock.yaml",
  "yarn.lock",
  "bun.lock",
  "bun.lockb",
]);

const OPTIONS = {
  root: DEFAULT_ROOT,
  strictJson: false,
  strict: false,
  verbose: false,
  report: false,
  workspace: false,
  inspectDependencies: true,
  reportDirectory: ".github/reports",
  maxPackageSize: LIMITS.PACKAGE_BYTES,
  maxLockfileSize: LIMITS.LOCKFILE_BYTES,
};

const STATE = {
  startedAt: new Date().toISOString(),
  errors: [],
  warnings: [],
  notices: [],
  checks: 0,
  packages: [],
  files: [],
  workspaces: [],
  reportPath: null,
};

const FILES = {
  get package() {
    return path.join(OPTIONS.root, "package.json");
  },
  get lock() {
    return path.join(OPTIONS.root, "package-lock.json");
  },
};

function log(message = "") {
  console.log(message);
}

function section(title) {
  log("");
  log("=".repeat(68));
  log(` ${title}`);
  log("=".repeat(68));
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
    if (callback() === false) {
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

function isPlainObject(value) {
  if (value === null || typeof value !== "object") {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
}

function sha256(content) {
  return crypto.createHash("sha256").update(content).digest("hex");
}

function countKeys(value) {
  return isPlainObject(value) ? Object.keys(value).length : 0;
}

function relativePath(filePath) {
  return path.relative(OPTIONS.root, filePath).split(path.sep).join("/");
}

function insideRoot(filePath) {
  const relative = path.relative(OPTIONS.root, filePath);

  return (
    relative === "" ||
    (!relative.startsWith(`..${path.sep}`) &&
      relative !== ".." &&
      !path.isAbsolute(relative))
  );
}

function inspectRegularFile(filePath, maxBytes) {
  const stat = fs.lstatSync(filePath);

  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw new Error("Expected a regular, non-symlink file.");
  }

  if (stat.size > maxBytes) {
    throw new Error(`File exceeds the ${maxBytes}-byte limit.`);
  }

  return stat;
}

function parseArguments(argv) {
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];

    switch (argument) {
      case "--root": {
        const value = argv[++index];
        if (!value || value.startsWith("--")) {
          throw new Error("--root requires a directory.");
        }
        OPTIONS.root = path.resolve(value);
        break;
      }

      case "--strict-json":
        OPTIONS.strictJson = true;
        break;

      case "--strict":
        OPTIONS.strict = true;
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

      case "--no-dependencies":
        OPTIONS.inspectDependencies = false;
        break;

      case "--report-dir": {
        const value = argv[++index];
        if (!value || value.startsWith("--")) {
          throw new Error("--report-dir requires a directory.");
        }
        OPTIONS.reportDirectory = value;
        break;
      }

      case "--max-package-size": {
        const value = Number(argv[++index]);
        if (!Number.isSafeInteger(value) || value <= 0) {
          throw new Error("--max-package-size must be a positive integer.");
        }
        OPTIONS.maxPackageSize = value;
        break;
      }

      case "--max-lockfile-size": {
        const value = Number(argv[++index]);
        if (!Number.isSafeInteger(value) || value <= 0) {
          throw new Error("--max-lockfile-size must be a positive integer.");
        }
        OPTIONS.maxLockfileSize = value;
        break;
      }

      case "--help":
      case "-h":
        OPTIONS.help = true;
        break;

      default:
        throw new Error(`Unknown argument: ${argument}`);
    }
  }

  const reportPath = path.resolve(
    OPTIONS.root,
    OPTIONS.reportDirectory
  );

  if (!insideRoot(reportPath)) {
    throw new Error("--report-dir must remain inside the repository.");
  }
}

function printHelp() {
  log(`
MedOrbits Package Validation Engine v${VERSION}

Usage:
  node .github/scripts/package-validate.js [options]

Options:
  --root DIR              Repository root
  --strict-json           Reject duplicate JSON object keys
  --strict                Treat warnings as failures
  --verbose               Print package metadata
  --workspace             Inspect npm workspace manifests
  --no-dependencies       Disable dependency metadata inspection
  --report                Generate JSON and Markdown reports
  --report-dir DIR        Report directory
  --max-package-size N    Maximum package.json size
  --max-lockfile-size N   Maximum lockfile size
  --help, -h              Show help

No dependency installation, package modification or publication.
`);
}

/**
 * Detect duplicate object keys without confusing string values with keys.
 * JSON.parse remains responsible for complete JSON syntax validation.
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
        return JSON.parse(source.slice(start, index));
      }

      index += 1;
    }

    throw new Error("Unterminated JSON string.");
  }

  while (index < source.length) {
    skipWhitespace();

    const character = source[index];

    if (character === '"') {
      const offset = index;
      const value = parseString();

      skipWhitespace();

      if (source[index] === ":") {
        const current = stack.at(-1);

        if (current?.type === "object") {
          if (current.keys.has(value)) {
            duplicates.push({
              key: value,
              offset,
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

function readJson(filePath, label, options = {}) {
  const {
    required = false,
    maxBytes = LIMITS.PACKAGE_BYTES,
  } = options;

  if (!fs.existsSync(filePath)) {
    if (required) {
      error(`${label} is missing.`);
    } else {
      notice(`${label} is optional and was not found.`);
    }

    return null;
  }

  try {
    if (!insideRoot(filePath)) {
      throw new Error("File is outside the repository.");
    }

    const stat = inspectRegularFile(filePath, maxBytes);
    const buffer = fs.readFileSync(filePath);
    const content = buffer.toString("utf8");

    if (content.trim() === "") {
      throw new Error("File is empty.");
    }

    if (content.includes("\u0000")) {
      throw new Error("Unexpected null byte in JSON document.");
    }

    if (OPTIONS.strictJson) {
      const duplicates = findDuplicateKeys(content);

      if (duplicates.length > 0) {
        const details = duplicates
          .slice(0, 20)
          .map((item) => `${JSON.stringify(item.key)} at offset ${item.offset}`)
          .join(", ");

        throw new Error(`Duplicate JSON keys: ${details}`);
      }
    }

    const parsed = JSON.parse(content);

    if (!isPlainObject(parsed)) {
      throw new Error("Expected a JSON object.");
    }

    success(`${label} contains valid JSON.`);

    STATE.files.push({
      path: relativePath(filePath),
      sizeBytes: stat.size,
      sha256: sha256(buffer),
      valid: true,
    });

    return parsed;
  } catch (exception) {
    error(`${label} is invalid: ${exception.message}`);

    STATE.files.push({
      path: relativePath(filePath),
      valid: false,
      error: exception.message,
    });

    return null;
  }
}

function validateObjectField(pkg, field, label) {
  if (!Object.hasOwn(pkg, field)) {
    return;
  }

  const value = pkg[field];

  if (!isPlainObject(value)) {
    warning(`${label}.${field} should be an object.`);
    return;
  }

  for (const [key, item] of Object.entries(value)) {
    if (typeof item !== "string" && field !== "exports" && field !== "imports") {
      warning(`${label}.${field}.${key} is not a string.`);
    }
  }
}

function validateArrayField(pkg, field, label) {
  if (!Object.hasOwn(pkg, field)) {
    return;
  }

  if (!Array.isArray(pkg[field])) {
    warning(`${label}.${field} should be an array.`);
  }
}

function validatePackageStructure(pkg, label = "package.json") {
  section(`PACKAGE STRUCTURE: ${label}`);

  if (!isPlainObject(pkg)) {
    error(`${label} must contain a JSON object.`);
    return;
  }

  STATE.packages.push({
    label,
    name: typeof pkg.name === "string" ? pkg.name : null,
    version: typeof pkg.version === "string" ? pkg.version : null,
    private: pkg.private === true,
    packageManager:
      typeof pkg.packageManager === "string"
        ? pkg.packageManager
        : null,
    dependencies: {
      runtime: countKeys(pkg.dependencies),
      development: countKeys(pkg.devDependencies),
      peer: countKeys(pkg.peerDependencies),
      optional: countKeys(pkg.optionalDependencies),
    },
  });

  for (const field of OBJECT_FIELDS) {
    validateObjectField(pkg, field, label);
  }

  for (const field of ARRAY_FIELDS) {
    validateArrayField(pkg, field, label);
  }

  if (Object.hasOwn(pkg, "funding")) {
    const funding = pkg.funding;

    if (
      typeof funding !== "string" &&
      !isPlainObject(funding) &&
      !Array.isArray(funding)
    ) {
      warning(`${label}.funding has an unsupported structure.`);
    }
  }

  if (
    Object.hasOwn(pkg, "type") &&
    !["module", "commonjs"].includes(pkg.type)
  ) {
    warning(`${label}.type is not module or commonjs.`);
  }

  if (
    Object.hasOwn(pkg, "private") &&
    typeof pkg.private !== "boolean"
  ) {
    warning(`${label}.private is not a boolean.`);
  }

  if (Object.hasOwn(pkg, "workspaces")) {
    const workspaces = pkg.workspaces;

    if (
      !Array.isArray(workspaces) &&
      !isPlainObject(workspaces)
    ) {
      warning(`${label}.workspaces has an unsupported structure.`);
    }
  }

  if (Object.hasOwn(pkg, "scripts")) {
    notice(`${label}: scripts are inspected but never executed.`);
  }

  if (OPTIONS.inspectDependencies) {
    notice(
      `${label}: ${countKeys(pkg.dependencies)} runtime, ` +
      `${countKeys(pkg.devDependencies)} development and ` +
      `${countKeys(pkg.optionalDependencies)} optional dependencies.`
    );
  }

  if (OPTIONS.verbose) {
    log(JSON.stringify({
      name: pkg.name,
      version: pkg.version,
      private: pkg.private,
      type: pkg.type,
      engines: pkg.engines,
      packageManager: pkg.packageManager,
      scripts: pkg.scripts,
      workspaces: pkg.workspaces,
    }, null, 2));
  }
}

function validateLockfile(lock, packageManifest) {
  section("LOCKFILE VALIDATION");

  if (!lock) {
    notice("No usable package-lock.json was found.");
    notice("Lockfile is optional under the permissive policy.");
    return;
  }

  const version = lock.lockfileVersion;

  if (version !== undefined) {
    if (
      !Number.isInteger(version) ||
      ![1, 2, 3].includes(version)
    ) {
      warning(`Unsupported npm lockfileVersion: ${String(version)}`);
    } else {
      success(`Recognized npm lockfile version: ${version}`);
    }
  } else {
    warning("Lockfile version is not specified.");
  }

  if (
    lock.packages !== undefined &&
    !isPlainObject(lock.packages)
  ) {
    warning("Lockfile packages field should be an object.");
  }

  if (
    lock.dependencies !== undefined &&
    !isPlainObject(lock.dependencies)
  ) {
    warning("Lockfile dependencies field should be an object.");
  }

  if (packageManifest && isPlainObject(lock.packages)) {
    const rootPackage = lock.packages[""];

    if (rootPackage !== undefined) {
      if (!isPlainObject(rootPackage)) {
        warning("Lockfile root package entry should be an object.");
      } else {
        for (const key of ["name", "version"]) {
          if (
            rootPackage[key] !== undefined &&
            packageManifest[key] !== undefined &&
            rootPackage[key] !== packageManifest[key]
          ) {
            warning(`Lockfile root ${key} differs from package.json.`);
          }
        }
      }
    }
  }

  notice("Lockfile synchronization is not enforced.");
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function workspacePatternToRegex(pattern) {
  const parts = pattern.replaceAll("\\", "/").split("/");
  let expression = "^";

  for (let index = 0; index < parts.length; index += 1) {
    const part = parts[index];

    if (index > 0) {
      expression += "/";
    }

    if (part === "*") {
      expression += "[^/]+";
    } else if (part === "?") {
      expression += "[^/]";
    } else {
      expression += escapeRegex(part);
    }
  }

  expression += "$";
  return new RegExp(expression);
}

function discoverWorkspaceManifests(patterns) {
  const found = new Set();
  const ignored = new Set([
    ".git",
    "node_modules",
    "dist",
    "build",
    "coverage",
    ".next",
    ".nuxt",
  ]);

  for (const pattern of patterns) {
    if (
      typeof pattern !== "string" ||
      !pattern.trim() ||
      pattern.startsWith("!") ||
      path.isAbsolute(pattern) ||
      pattern.split(/[\\/]/).includes("..") ||
      pattern.includes("**") ||
      /[{}[\]]/.test(pattern)
    ) {
      warning(`Workspace pattern skipped: ${String(pattern)}`);
      continue;
    }

    const normalized = pattern.replaceAll("\\", "/").replace(/\/+$/, "");
    const regex = workspacePatternToRegex(normalized);

    const baseParts = normalized.split("/");
    const wildcardIndex = baseParts.findIndex(
      (part) => /[*?]/.test(part)
    );

    const base = wildcardIndex === -1
      ? baseParts
      : baseParts.slice(0, wildcardIndex);

    const start = path.resolve(OPTIONS.root, ...base);

    if (!insideRoot(start)) {
      warning(`Workspace pattern escapes repository: ${pattern}`);
      continue;
    }

    if (!fs.existsSync(start)) {
      continue;
    }

    const rootStat = fs.lstatSync(start);

    if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) {
      warning(`Workspace base is not a regular directory: ${pattern}`);
      continue;
    }

    function visit(directory, depth = 0) {
      if (
        depth > LIMITS.WORKSPACE_DEPTH ||
        found.size >= LIMITS.MAX_WORKSPACE_MANIFESTS
      ) {
        return;
      }

      let entries;

      try {
        entries = fs.readdirSync(directory, {
          withFileTypes: true,
        });
      } catch (exception) {
        warning(`Unable to inspect workspace directory: ${exception.message}`);
        return;
      }

      for (const entry of entries) {
        if (
          !entry.isDirectory() ||
          entry.isSymbolicLink() ||
          ignored.has(entry.name)
        ) {
          continue;
        }

        const child = path.join(directory, entry.name);
        const relative = relativePath(child);

        if (regex.test(relative)) {
          found.add(path.join(child, "package.json"));
        }

        visit(child, depth + 1);
      }
    }

    if (wildcardIndex === -1) {
      found.add(path.join(start, "package.json"));
    } else {
      visit(start);
    }
  }

  return [...found].sort();
}

function validateWorkspaces(pkg) {
  section("NPM WORKSPACE VALIDATION");

  if (!OPTIONS.workspace) {
    notice("Workspace inspection disabled. Use --workspace to enable.");
    return;
  }

  const config = pkg?.workspaces;

  if (!config) {
    notice("No npm workspaces are declared.");
    return;
  }

  const patterns = Array.isArray(config)
    ? config
    : config.packages;

  if (!Array.isArray(patterns)) {
    warning("Workspace packages declaration is not an array.");
    return;
  }

  const manifests = discoverWorkspaceManifests(patterns);

  for (const manifest of manifests) {
    if (!fs.existsSync(manifest)) {
      warning(`Workspace manifest is missing: ${relativePath(manifest)}`);
      continue;
    }

    const workspacePackage = readJson(
      manifest,
      `Workspace ${relativePath(manifest)}`,
      {
        required: true,
        maxBytes: OPTIONS.maxPackageSize,
      }
    );

    if (workspacePackage) {
      STATE.workspaces.push(relativePath(manifest));
      validatePackageStructure(
        workspacePackage,
        relativePath(manifest)
      );
    }
  }

  notice(`Workspace manifests discovered: ${manifests.length}`);
}

function validateRepositoryFiles() {
  section("OPTIONAL REPOSITORY FILES");

  for (const relative of OPTIONAL_FILES) {
    const filePath = path.join(OPTIONS.root, relative);

    if (!fs.existsSync(filePath)) {
      notice(`${relative} is optional and not present.`);
      continue;
    }

    try {
      const stat = fs.lstatSync(filePath);

      if (stat.isSymbolicLink() || !stat.isFile()) {
        warning(`${relative} is not a regular file.`);
        continue;
      }

      if (stat.size > LIMITS.CONFIG_BYTES && relative.startsWith(".")) {
        warning(`${relative} exceeds the inspection size limit.`);
        continue;
      }

      success(`${relative} is present.`);
    } catch (exception) {
      warning(`${relative}: ${exception.message}`);
    }
  }
}

function validateRuntime() {
  const major = Number(process.versions.node.split(".")[0]);

  check("Node.js >= 20", () => major >= 20);
}

function resolveReportDirectory() {
  const destination = path.resolve(
    OPTIONS.root,
    OPTIONS.reportDirectory
  );

  if (!insideRoot(destination)) {
    throw new Error("Report directory escapes repository root.");
  }

  return destination;
}

function atomicWriteReport(destination, content) {
  const temporary = path.join(
    path.dirname(destination),
    `.${path.basename(destination)}.${process.pid}.${crypto.randomUUID()}.tmp`
  );

  try {
    fs.writeFileSync(temporary, content, {
      encoding: "utf8",
      flag: "wx",
    });

    fs.renameSync(temporary, destination);
  } finally {
    fs.rmSync(temporary, {
      force: true,
    });
  }
}

function pruneReports(directory) {
  const reports = fs.readdirSync(directory)
    .filter((name) => /^package-validation-.*\.json$/.test(name))
    .map((name) => {
      const filePath = path.join(directory, name);
      return {
        filePath,
        name,
        mtime: fs.statSync(filePath).mtimeMs,
      };
    })
    .sort((a, b) => b.mtime - a.mtime);

  for (const report of reports.slice(LIMITS.MAX_REPORTS)) {
    const markdown = report.filePath.replace(/\.json$/, ".md");

    fs.rmSync(report.filePath, { force: true });
    fs.rmSync(markdown, { force: true });
  }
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

    const payload = {
      schemaVersion: "2.0.0",
      generator: {
        name: "MedOrbits Package Validation Engine",
        version: VERSION,
        policy: POLICY_ID,
      },
      repository: path.basename(OPTIONS.root),
      runtime: {
        node: process.version,
        platform: process.platform,
        architecture: process.arch,
      },
      options: {
        strictJson: OPTIONS.strictJson,
        strict: OPTIONS.strict,
        workspace: OPTIONS.workspace,
        inspectDependencies: OPTIONS.inspectDependencies,
      },
      summary: {
        checks: STATE.checks,
        errors: STATE.errors.length,
        warnings: STATE.warnings.length,
        notices: STATE.notices.length,
        packages: STATE.packages.length,
        workspaces: STATE.workspaces.length,
      },
      packages: STATE.packages,
      workspaces: STATE.workspaces,
      files: STATE.files,
      errors: STATE.errors,
      warnings: STATE.warnings,
      notices: STATE.notices,
      startedAt: STATE.startedAt,
      completedAt: new Date().toISOString(),
    };

    const jsonContent = `${JSON.stringify(payload, null, 2)}\n`;

    if (Buffer.byteLength(jsonContent) > LIMITS.REPORT_BYTES) {
      throw new Error("Generated report exceeds the configured size limit.");
    }

    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const filename = `package-validation-${stamp}`;

    const jsonPath = path.join(directory, `${filename}.json`);
    const markdownPath = path.join(directory, `${filename}.md`);

    const markdown = [
      "# MedOrbits Package Validation Report",
      "",
      `- Version: \`${VERSION}\``,
      `- Policy: \`${POLICY_ID}\``,
      `- Status: **${STATE.errors.length ? "FAILED" : "PASSED"}**`,
      `- Repository: \`${payload.repository}\``,
      `- Timestamp: ${payload.completedAt}`,
      "",
      "## Summary",
      "",
      "| Metric | Count |",
      "|---|---:|",
      `| Checks | ${STATE.checks} |`,
      `| Packages | ${STATE.packages.length} |`,
      `| Workspaces | ${STATE.workspaces.length} |`,
      `| Errors | ${STATE.errors.length} |`,
      `| Warnings | ${STATE.warnings.length} |`,
      `| Notices | ${STATE.notices.length} |`,
      "",
      "## Errors",
      "",
      ...(STATE.errors.length
        ? STATE.errors.map((item) => `- ${item}`)
        : ["- None"]),
      "",
      "## Warnings",
      "",
      ...(STATE.warnings.length
        ? STATE.warnings.map((item) => `- ${item}`)
        : ["- None"]),
      "",
      "## Validated files",
      "",
      ...(STATE.files.length
        ? STATE.files.map((item) => `- \`${item.path}\`: ${item.valid ? "valid" : "invalid"}`)
        : ["- None"]),
      "",
    ].join("\n");

    atomicWriteReport(jsonPath, jsonContent);
    atomicWriteReport(markdownPath, markdown);

    STATE.reportPath = path.relative(OPTIONS.root, jsonPath);

    success(`JSON report generated: ${STATE.reportPath}`);
    success(`Markdown report generated: ${path.relative(OPTIONS.root, markdownPath)}`);

    pruneReports(directory);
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
    const status = STATE.errors.length === 0 &&
      !(OPTIONS.strict && STATE.warnings.length > 0)
      ? "passed"
      : "failed";

    const values = {
      validation_status: status,
      validation_checks: STATE.checks,
      validation_errors: STATE.errors.length,
      validation_warnings: STATE.warnings.length,
      validated_packages: STATE.packages.length,
      validated_workspaces: STATE.workspaces.length,
      validation_report: STATE.reportPath ?? "",
    };

    const output = Object.entries(values)
      .map(([key, value]) => `${key}=${String(value).replace(/[\r\n]/g, " ")}`)
      .join("\n") + "\n";

    fs.appendFileSync(outputFile, output, "utf8");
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
  log(`Workspaces:       ${STATE.workspaces.length}`);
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

  const failed = STATE.errors.length > 0 ||
    (OPTIONS.strict && STATE.warnings.length > 0);

  log("");
  log(`RESULT: ${failed ? "FAILED" : "PASSED"}`);

  return failed ? EXIT.FAILURE : EXIT.SUCCESS;
}

function main() {
  section("MEDORBITS PACKAGE VALIDATION ENGINE");

  log(`Version:     ${VERSION}`);
  log(`Policy:      ${POLICY_ID}`);
  log(`Repository:  ${OPTIONS.root}`);
  log(`Runtime:     ${process.version}`);
  log(`Strict JSON: ${OPTIONS.strictJson ? "enabled" : "disabled"}`);
  log(`Strict mode: ${OPTIONS.strict ? "enabled" : "disabled"}`);

  validateRuntime();

  if (STATE.errors.length > 0) {
    return printSummary();
  }

  section("PACKAGE JSON");

  const pkg = readJson(
    FILES.package,
    "package.json",
    {
      required: true,
      maxBytes: OPTIONS.maxPackageSize,
    }
  );

  if (pkg) {
    validatePackageStructure(pkg);
  }

  const lock = readJson(
    FILES.lock,
    "package-lock.json",
    {
      required: false,
      maxBytes: OPTIONS.maxLockfileSize,
    }
  );

  validateLockfile(lock, pkg);
  validateWorkspaces(pkg);
  validateRepositoryFiles();

  writeReport();

  return printSummary();
}

try {
  parseArguments(process.argv.slice(2));

  if (OPTIONS.help) {
    printHelp();
    process.exitCode = EXIT.SUCCESS;
  } else {
    const result = main();
    writeGitHubOutputs();

    const strictFailure =
      OPTIONS.strict &&
      STATE.warnings.length > 0;

    process.exitCode = strictFailure
      ? EXIT.FAILURE
      : result;
  }
} catch (exception) {
  console.error(
    `[package-validation] ${exception.message}`
  );

  process.exitCode = exception.message.startsWith("Unknown argument:") ||
    exception.message.includes("requires a directory") ||
    exception.message.includes("must be a positive integer")
    ? EXIT.ARGUMENT_ERROR
    : EXIT.FAILURE;
}
