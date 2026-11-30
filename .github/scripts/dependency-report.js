
#!/usr/bin/env node
"use strict";

/**
 * ============================================================================
 * MEDORBITS -- DEPENDENCY REPORT GENERATOR
 * File: .github/scripts/dependency-report.js
 * Version: 3.0.0
 *
 * Purpose:
 *   Generate and validate a structured report of project dependencies.
 *
 * Features:
 *   - Production, development, optional and peer dependency reporting
 *   - Bundled dependency reporting
 *   - Package metadata and dependency specification validation
 *   - npm lockfile version and consistency checks
 *   - Dependency count summaries
 *   - Package scripts and engine metadata
 *   - JSON and Markdown report generation
 *   - Safe repository-confined output paths
 *   - Atomic report file writing
 *   - Strict CI validation mode
 *   - Machine-readable stdout in JSON mode
 *
 * Requirements:
 *   - Node.js 20+
 *   - package.json
 *   - package-lock.json recommended
 *
 * Usage:
 *   node .github/scripts/dependency-report.js
 *   node .github/scripts/dependency-report.js --json
 *   node .github/scripts/dependency-report.js --markdown
 *   node .github/scripts/dependency-report.js --json --output reports/dependencies.json
 *   node .github/scripts/dependency-report.js --markdown --output reports/dependencies.md
 *   node .github/scripts/dependency-report.js --strict
 *
 * Exit codes:
 *   0 = Report generated successfully
 *   1 = Validation errors or strict-mode warnings
 *   2 = Execution or configuration error
 * ============================================================================
 */

const fs = require("node:fs");
const path = require("node:path");

// ============================================================================
// CONFIGURATION
// ============================================================================

const VERSION = "3.0.0";
const MIN_NODE_MAJOR = 20;

const ROOT = fs.realpathSync(
  path.resolve(__dirname, "../..")
);

const PACKAGE_FILE = path.join(ROOT, "package.json");
const LOCK_FILE = path.join(ROOT, "package-lock.json");

const SUPPORTED_LOCKFILE_VERSIONS = new Set([1, 2, 3]);

const DEPENDENCY_FIELDS = [
  "dependencies",
  "devDependencies",
  "optionalDependencies",
  "peerDependencies"
];

// ============================================================================
// LOGGING
// ============================================================================

function log(message) {
  process.stderr.write(`[MedOrbits] ${message}\n`);
}

function warn(message) {
  process.stderr.write(`[WARNING] ${message}\n`);
}

function error(message) {
  process.stderr.write(`[ERROR] ${message}\n`);
}

// ============================================================================
// PATH SAFETY
// ============================================================================

function isInsideRoot(targetPath) {
  const relative = path.relative(ROOT, targetPath);

  return (
    relative === "" ||
    (
      relative !== ".." &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative)
    )
  );
}

function assertInsideRoot(targetPath, description = "Path") {
  const absolutePath = path.resolve(ROOT, targetPath);

  if (!isInsideRoot(absolutePath)) {
    throw new Error(
      `${description} must remain inside the repository.`
    );
  }

  return absolutePath;
}

function assertNoSymlinkComponents(targetPath) {
  const absolutePath = path.resolve(targetPath);

  if (!isInsideRoot(absolutePath)) {
    throw new Error("Path escapes the repository root.");
  }

  const relative = path.relative(ROOT, absolutePath);
  const parts = relative
    ? relative.split(path.sep)
    : [];

  let current = ROOT;

  for (const part of parts) {
    current = path.join(current, part);

    try {
      const stats = fs.lstatSync(current);

      if (stats.isSymbolicLink()) {
        throw new Error(
          `Symbolic links are not permitted in report paths: ${current}`
        );
      }
    } catch (err) {
      if (err.code === "ENOENT") {
        break;
      }

      throw err;
    }
  }

  return absolutePath;
}

function assertRegularFile(filePath, description) {
  const absolutePath = assertNoSymlinkComponents(filePath);

  let stats;

  try {
    stats = fs.lstatSync(absolutePath);
  } catch (err) {
    if (err.code === "ENOENT") {
      throw new Error(`${description} not found.`);
    }

    throw err;
  }

  if (!stats.isFile() || stats.isSymbolicLink()) {
    throw new Error(`${description} must be a regular file.`);
  }

  return absolutePath;
}

// ============================================================================
// JSON UTILITIES
// ============================================================================

function readJSON(filePath, description) {
  const absolutePath = assertRegularFile(
    filePath,
    description || path.basename(filePath)
  );

  let content;

  try {
    content = fs.readFileSync(absolutePath, "utf8");
  } catch (err) {
    throw new Error(
      `Unable to read ${path.basename(filePath)}: ${err.message}`
    );
  }

  if (content.charCodeAt(0) === 0xFEFF) {
    throw new Error(
      `${path.basename(filePath)} contains a UTF-8 BOM.`
    );
  }

  if (!content.trim()) {
    throw new Error(
      `${path.basename(filePath)} is empty.`
    );
  }

  try {
    return JSON.parse(content);
  } catch (err) {
    throw new Error(
      `Invalid JSON in ${path.basename(filePath)}: ${err.message}`
    );
  }
}

function isPlainObject(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
}

function sortObject(object) {
  return Object.fromEntries(
    Object.entries(object).sort(([a], [b]) =>
      a.localeCompare(b)
    )
  );
}

function normalizeDependencyMap(value) {
  if (!isPlainObject(value)) {
    return {};
  }

  return sortObject(value);
}

function stableJSON(value) {
  return JSON.stringify(value);
}

// ============================================================================
// PACKAGE VALIDATION
// ============================================================================

function validateDependencyField(pkg, field, errors) {
  const value = pkg[field];

  if (value === undefined) {
    return;
  }

  if (!isPlainObject(value)) {
    errors.push(`${field} must be a JSON object.`);
    return;
  }

  for (const [name, version] of Object.entries(value)) {
    if (!name.trim()) {
      errors.push(`${field} contains an empty package name.`);
    }

    if (
      typeof version !== "string" ||
      !version.trim()
    ) {
      errors.push(
        `${field}.${name} must contain a non-empty version specification.`
      );
    }
  }
}

function validatePackage(pkg) {
  const errors = [];

  if (!isPlainObject(pkg)) {
    throw new Error(
      "package.json must contain a JSON object."
    );
  }

  if (
    typeof pkg.name !== "string" ||
    !pkg.name.trim()
  ) {
    errors.push("Package name is missing or invalid.");
  }

  if (
    typeof pkg.version !== "string" ||
    !pkg.version.trim()
  ) {
    errors.push("Package version is missing or invalid.");
  }

  for (const field of DEPENDENCY_FIELDS) {
    validateDependencyField(pkg, field, errors);
  }

  if (
    pkg.scripts !== undefined &&
    !isPlainObject(pkg.scripts)
  ) {
    errors.push("scripts must be a JSON object.");
  }

  if (
    pkg.engines !== undefined &&
    !isPlainObject(pkg.engines)
  ) {
    errors.push("engines must be a JSON object.");
  }

  const bundled =
    pkg.bundleDependencies !== undefined
      ? pkg.bundleDependencies
      : pkg.bundledDependencies;

  if (
    bundled !== undefined &&
    !Array.isArray(bundled)
  ) {
    errors.push(
      "bundleDependencies or bundledDependencies must be an array."
    );
  }

  if (Array.isArray(bundled)) {
    for (const name of bundled) {
      if (
        typeof name !== "string" ||
        !name.trim()
      ) {
        errors.push(
          "Bundled dependencies must contain non-empty package names."
        );
      }
    }
  }

  if (errors.length > 0) {
    throw new Error(
      `Package validation failed:\n${errors.map(item => `- ${item}`).join("\n")}`
    );
  }

  return true;
}

// ============================================================================
// DEPENDENCY ANALYSIS
// ============================================================================

function analyzeDependencies(pkg) {
  const production = sortObject(pkg.dependencies || {});
  const development = sortObject(pkg.devDependencies || {});
  const optional = sortObject(pkg.optionalDependencies || {});
  const peer = sortObject(pkg.peerDependencies || {});

  const bundledSource =
    pkg.bundleDependencies !== undefined
      ? pkg.bundleDependencies
      : pkg.bundledDependencies || [];

  const bundled = [...new Set(bundledSource)].sort();

  const summary = {
    production: Object.keys(production).length,
    development: Object.keys(development).length,
    optional: Object.keys(optional).length,
    peer: Object.keys(peer).length,
    bundled: bundled.length
  };

  summary.totalDeclared =
    summary.production +
    summary.development +
    summary.optional +
    summary.peer;

  return {
    production,
    development,
    optional,
    peer,
    bundled,
    summary
  };
}

// ============================================================================
// LOCKFILE VALIDATION
// ============================================================================

function validateLockfile(pkg, lock) {
  const warnings = [];

  if (!isPlainObject(lock)) {
    throw new Error(
      "package-lock.json must contain a JSON object."
    );
  }

  if (
    !Number.isInteger(lock.lockfileVersion) ||
    !SUPPORTED_LOCKFILE_VERSIONS.has(lock.lockfileVersion)
  ) {
    throw new Error(
      `Unsupported or invalid lockfileVersion: ${lock.lockfileVersion}`
    );
  }

  if (
    lock.name &&
    pkg.name &&
    lock.name !== pkg.name
  ) {
    throw new Error(
      "package.json and package-lock.json names do not match."
    );
  }

  if (
    lock.version &&
    pkg.version &&
    lock.version !== pkg.version
  ) {
    throw new Error(
      "package.json and package-lock.json versions do not match."
    );
  }

  if (lock.lockfileVersion >= 2) {
    if (!isPlainObject(lock.packages)) {
      warnings.push(
        "Modern lockfile does not contain a valid packages object."
      );
    } else {
      const rootPackage = lock.packages[""];

      if (!isPlainObject(rootPackage)) {
        warnings.push(
          "Modern lockfile is missing its root package entry."
        );
      } else {
        for (const field of DEPENDENCY_FIELDS) {
          const packageDependencies = normalizeDependencyMap(
            pkg[field] || {}
          );

          const lockDependencies = normalizeDependencyMap(
            rootPackage[field] || {}
          );

          if (
            stableJSON(packageDependencies) !==
            stableJSON(lockDependencies)
          ) {
            warnings.push(
              `Root lockfile ${field} differs from package.json.`
            );
          }
        }
      }
    }
  }

  return {
    lockfileVersion: lock.lockfileVersion,
    name: lock.name || null,
    version: lock.version || null,
    warnings
  };
}

// ============================================================================
// REPORT GENERATION
// ============================================================================

function createReport(pkg, dependencies, lockInfo) {
  const report = {
    metadata: {
      project: pkg.name || "MedOrbits",
      version: pkg.version || "Not specified",
      generatedAt: new Date().toISOString(),
      generator: "MedOrbits Dependency Report",
      generatorVersion: VERSION,
      nodeVersion: process.version,
      platform: process.platform
    },

    packageManager: pkg.packageManager || null,

    scripts: sortObject(pkg.scripts || {}),

    engines: pkg.engines || {},

    dependencies,

    lockfile: lockInfo,

    status: lockInfo.warnings.length > 0
      ? "completed_with_warnings"
      : "completed"
  };

  return report;
}

// ============================================================================
// MARKDOWN HELPERS
// ============================================================================

function escapeInlineCode(value) {
  return String(value)
    .replace(/\\/g, "\\\\")
    .replace(/`/g, "\\`")
    .replace(/\r?\n/g, " ");
}

function escapeMarkdown(value) {
  return String(value)
    .replace(/\\/g, "\\\\")
    .replace(/\|/g, "\\|")
    .replace(/\r?\n/g, " ");
}

function appendDependencySection(lines, title, dependencies) {
  lines.push("", `## ${title}`, "");

  const entries = Object.entries(dependencies);

  if (entries.length === 0) {
    lines.push("_No dependencies declared._");
    return;
  }

  for (const [name, version] of entries) {
    lines.push(
      `- \`${escapeInlineCode(name)}\`: \`${escapeInlineCode(version)}\``
    );
  }
}

// ============================================================================
// MARKDOWN REPORT
// ============================================================================

function createMarkdown(report) {
  const summary = report.dependencies.summary;

  const lines = [
    "# MedOrbits Dependency Report",
    "",
    `**Project:** ${escapeMarkdown(report.metadata.project)}`,
    `**Version:** ${escapeMarkdown(report.metadata.version)}`,
    `**Generated:** ${report.metadata.generatedAt}`,
    `**Node.js:** ${report.metadata.nodeVersion}`,
    `**Status:** ${report.status}`,
    "",
    "## Dependency Summary",
    "",
    "| Type | Count |",
    "|---|---:|",
    `| Production | ${summary.production} |`,
    `| Development | ${summary.development} |`,
    `| Optional | ${summary.optional} |`,
    `| Peer | ${summary.peer} |`,
    `| Bundled | ${summary.bundled} |`,
    `| Total declared | ${summary.totalDeclared} |`
  ];

  appendDependencySection(
    lines,
    "Production Dependencies",
    report.dependencies.production
  );

  appendDependencySection(
    lines,
    "Development Dependencies",
    report.dependencies.development
  );

  appendDependencySection(
    lines,
    "Optional Dependencies",
    report.dependencies.optional
  );

  appendDependencySection(
    lines,
    "Peer Dependencies",
    report.dependencies.peer
  );

  lines.push("", "## Bundled Dependencies", "");

  if (report.dependencies.bundled.length === 0) {
    lines.push("_No bundled dependencies declared._");
  } else {
    for (const name of report.dependencies.bundled) {
      lines.push(`- \`${escapeInlineCode(name)}\``);
    }
  }

  lines.push(
    "",
    "## Package Metadata",
    "",
    `**Package manager:** ${escapeMarkdown(report.packageManager || "Not specified")}`,
    "",
    "### Node.js Engine",
    ""
  );

  if (Object.keys(report.engines).length === 0) {
    lines.push("_No engine requirements declared._");
  } else {
    for (const [name, value] of Object.entries(report.engines)) {
      lines.push(`- **${escapeMarkdown(name)}:** ${escapeMarkdown(value)}`);
    }
  }

  lines.push("", "### Package Scripts", "");

  const scripts = Object.entries(report.scripts);

  if (scripts.length === 0) {
    lines.push("_No package scripts declared._");
  } else {
    for (const [name, command] of scripts) {
      lines.push(
        `- \`${escapeInlineCode(name)}\`: \`${escapeInlineCode(command)}\``
      );
    }
  }

  lines.push(
    "",
    "## Lockfile",
    "",
    `**Lockfile version:** ${report.lockfile.lockfileVersion ?? "Not found"}`,
    `**Lockfile name:** ${escapeMarkdown(report.lockfile.name || "Not specified")}`,
    `**Lockfile version metadata:** ${escapeMarkdown(report.lockfile.version || "Not specified")}`,
    "",
    "## Warnings",
    ""
  );

  if (report.lockfile.warnings.length === 0) {
    lines.push("No lockfile consistency warnings.");
  } else {
    for (const warning of report.lockfile.warnings) {
      lines.push(`- ${escapeMarkdown(warning)}`);
    }
  }

  lines.push(
    "",
    "---",
    "",
    "Generated automatically by MedOrbits Dependency Report Generator.",
    ""
  );

  return lines.join("\n");
}

// ============================================================================
// SAFE OUTPUT
// ============================================================================

function writeOutput(outputPath, content) {
  if (
    typeof outputPath !== "string" ||
    !outputPath.trim()
  ) {
    throw new Error("Output path must be a non-empty string.");
  }

  const absolutePath = assertInsideRoot(
    outputPath,
    "Output path"
  );

  assertNoSymlinkComponents(absolutePath);

  const parentDirectory = path.dirname(absolutePath);

  fs.mkdirSync(parentDirectory, {
    recursive: true
  });

  // Re-check after directory creation to reduce symlink traversal risk.
  assertNoSymlinkComponents(absolutePath);

  if (fs.existsSync(absolutePath)) {
    const stats = fs.lstatSync(absolutePath);

    if (
      stats.isSymbolicLink() ||
      !stats.isFile()
    ) {
      throw new Error(
        "Output target must be a regular file, not a symlink or directory."
      );
    }
  }

  const temporaryDirectory = fs.mkdtempSync(
    path.join(parentDirectory, ".dependency-report-")
  );

  const temporaryFile = path.join(
    temporaryDirectory,
    "report.tmp"
  );

  try {
    fs.writeFileSync(temporaryFile, content, {
      encoding: "utf8",
      flag: "wx"
    });

    assertNoSymlinkComponents(absolutePath);

    fs.renameSync(temporaryFile, absolutePath);

    const relativePath = path.relative(ROOT, absolutePath);

    log(`Report saved: ${relativePath}`);
  } finally {
    fs.rmSync(temporaryDirectory, {
      recursive: true,
      force: true
    });
  }
}

// ============================================================================
// CLI ARGUMENTS
// ============================================================================

function parseArguments(argv) {
  const options = {
    format: "summary",
    formatExplicit: false,
    output: null,
    strict: false,
    help: false,
    version: false
  };

  for (let i = 0; i < argv.length; i++) {
    const argument = argv[i];

    switch (argument) {
      case "--json":
        options.format = "json";
        options.formatExplicit = true;
        break;

      case "--markdown":
        options.format = "markdown";
        options.formatExplicit = true;
        break;

      case "--format": {
        const value = argv[++i];

        if (!value || !["summary", "json", "markdown"].includes(value)) {
          throw new Error(
            "--format must be summary, json or markdown."
          );
        }

        options.format = value;
        options.formatExplicit = true;
        break;
      }

      case "--output": {
        const value = argv[++i];

        if (!value || value.startsWith("--")) {
          throw new Error(
            "--output requires a valid file path."
          );
        }

        options.output = value;
        break;
      }

      case "--strict":
        options.strict = true;
        break;

      case "--help":
      case "-h":
        options.help = true;
        break;

      case "--version":
        options.version = true;
        break;

      default:
        throw new Error(`Unknown argument: ${argument}`);
    }
  }

  // When a file output is requested without a format, default to JSON.
  if (options.output && !options.formatExplicit) {
    options.format = "json";
  }

  return options;
}

function printHelp() {
  process.stdout.write(`
MedOrbits Dependency Report Generator v${VERSION}

Usage:
  node .github/scripts/dependency-report.js [options]

Options:
  --json              Generate JSON output
  --markdown          Generate Markdown output
  --format <type>     summary, json or markdown
  --output <path>     Save report inside the repository
  --strict            Treat lockfile warnings as validation failures
  --version           Display version
  --help, -h          Display help

Examples:
  node .github/scripts/dependency-report.js
  node .github/scripts/dependency-report.js --json
  node .github/scripts/dependency-report.js --markdown
  node .github/scripts/dependency-report.js --json --output reports/dependencies.json
  node .github/scripts/dependency-report.js --markdown --output reports/dependencies.md
  node .github/scripts/dependency-report.js --strict

Exit codes:
  0 = Successful report generation
  1 = Validation failure or strict-mode warning
  2 = Execution or configuration error
`);
}

// ============================================================================
// SUMMARY OUTPUT
// ============================================================================

function printSummary(report) {
  const summary = report.dependencies.summary;

  process.stdout.write(
    [
      "MedOrbits Dependency Report",
      "===========================",
      `Project: ${report.metadata.project}`,
      `Version: ${report.metadata.version}`,
      `Generated: ${report.metadata.generatedAt}`,
      `Node.js: ${report.metadata.nodeVersion}`,
      "",
      "Dependency Summary",
      `Production: ${summary.production}`,
      `Development: ${summary.development}`,
      `Optional: ${summary.optional}`,
      `Peer: ${summary.peer}`,
      `Bundled: ${summary.bundled}`,
      `Total declared: ${summary.totalDeclared}`,
      "",
      `Lockfile version: ${report.lockfile.lockfileVersion ?? "Not found"}`,
      `Status: ${report.status}`,
      ""
    ].join("\n")
  );
}

// ============================================================================
// MAIN
// ============================================================================

function main(argv = process.argv.slice(2)) {
  try {
    const options = parseArguments(argv);

    if (options.help) {
      printHelp();
      return 0;
    }

    if (options.version) {
      process.stdout.write(`${VERSION}\n`);
      return 0;
    }

    if (Number(process.versions.node.split(".")[0]) < MIN_NODE_MAJOR) {
      throw new Error(
        `Node.js ${MIN_NODE_MAJOR}+ is required. Current version: ${process.version}`
      );
    }

    log("Starting dependency analysis.");

    const pkg = readJSON(
      PACKAGE_FILE,
      "package.json"
    );

    validatePackage(pkg);

    const dependencies = analyzeDependencies(pkg);

    let lockInfo;

    if (fs.existsSync(LOCK_FILE)) {
      const lock = readJSON(
        LOCK_FILE,
        "package-lock.json"
      );

      lockInfo = validateLockfile(pkg, lock);
    } else {
      lockInfo = {
        lockfileVersion: null,
        name: null,
        version: null,
        warnings: [
          "package-lock.json not found. Lockfile consistency could not be checked."
        ]
      };
    }

    const report = createReport(
      pkg,
      dependencies,
      lockInfo
    );

    for (const warning of lockInfo.warnings) {
      warn(warning);
    }

    if (options.strict && lockInfo.warnings.length > 0) {
      error(
        "Strict mode failed because dependency validation warnings were found."
      );
      return 1;
    }

    let output;

    switch (options.format) {
      case "json":
        output = `${JSON.stringify(report, null, 2)}\n`;
        break;

      case "markdown":
        output = createMarkdown(report);
        break;

      case "summary":
        output = null;
        break;

      default:
        throw new Error(
          `Unsupported report format: ${options.format}`
        );
    }

    if (options.output) {
      writeOutput(options.output, output);
    } else if (output !== null) {
      // Keep stdout clean for JSON and Markdown consumers.
      process.stdout.write(output);
    } else {
      printSummary(report);
    }

    log("Dependency analysis completed.");

    return 0;

  } catch (err) {
    error(err.message);
    return 2;
  }
}

// ============================================================================
// ENTRY POINT
// ============================================================================

if (require.main === module) {
  process.exitCode = main();
}

// ============================================================================
// MODULE EXPORTS
// ============================================================================

module.exports = {
  VERSION,
  analyzeDependencies,
  createMarkdown,
  createReport,
  parseArguments,
  validateLockfile,
  validatePackage,
  writeOutput
};

// ============================================================================
// END OF MEDORBITS DEPENDENCY REPORT GENERATOR
// ============================================================================
