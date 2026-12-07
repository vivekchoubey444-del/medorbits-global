
#!/usr/bin/env node
"use strict";

/**
 * MedOrbits -- Dependency Report Generator
 * File: .github/scripts/dependency-report.cjs
 * Version: 1.0.0
 *
 * Purpose:
 *   Generate a dependency inventory and optional npm audit report.
 *
 * Requirements:
 *   Node.js >= 22
 *   npm >= 10.8
 *
 * Usage:
 *   node .github/scripts/dependency-report.cjs
 *   node .github/scripts/dependency-report.cjs --audit
 *   node .github/scripts/dependency-report.cjs --strict
 *   node .github/scripts/dependency-report.cjs --output reports/dependencies.md
 *
 * Options:
 *   --audit          Run npm audit --json
 *   --strict         Return a failure code when vulnerabilities exist
 *   --output PATH    Write the Markdown report to PATH
 *   --help           Display usage
 *
 * Environment:
 *   GITHUB_STEP_SUMMARY  Optional GitHub Actions summary destination
 */

const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const VERSION = "1.0.0";
const ROOT = process.cwd();

const PACKAGE_FILE = path.join(ROOT, "package.json");

const LOCK_FILES = [
  "package-lock.json",
  "npm-shrinkwrap.json",
];

const args = process.argv.slice(2);

function parseArguments(argv) {
  const options = {
    audit: false,
    strict: false,
    output: null,
    help: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === "--audit") {
      options.audit = true;
    } else if (arg === "--strict") {
      options.strict = true;
    } else if (arg === "--help" || arg === "-h") {
      options.help = true;
    } else if (arg === "--output") {
      const output = argv[index + 1];

      if (!output || output.startsWith("--")) {
        throw new Error("--output requires a file path.");
      }

      options.output = output;
      index += 1;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return options;
}

function printHelp() {
  process.stdout.write(`
MedOrbits Dependency Report v${VERSION}

Usage:
  node .github/scripts/dependency-report.cjs [options]

Options:
  --audit          Run npm audit
  --strict         Fail when vulnerabilities are reported
  --output PATH    Write report to a Markdown file
  --help           Show this help message

Examples:
  node .github/scripts/dependency-report.cjs
  node .github/scripts/dependency-report.cjs --audit
  node .github/scripts/dependency-report.cjs --audit --strict
  node .github/scripts/dependency-report.cjs --output reports/dependencies.md
`);
}

function escapeMarkdown(value) {
  return String(value ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/\|/g, "\\|")
    .replace(/\r?\n/g, " ");
}

function readJsonFile(filePath) {
  if (!fs.existsSync(filePath)) {
    return null;
  }

  const stat = fs.lstatSync(filePath);

  if (!stat.isFile() || stat.isSymbolicLink()) {
    throw new Error(`Expected a regular file: ${filePath}`);
  }

  const maximumSize = 20 * 1024 * 1024;

  if (stat.size > maximumSize) {
    throw new Error(`File exceeds 20 MB limit: ${filePath}`);
  }

  const content = fs.readFileSync(filePath, "utf8");

  if (content.startsWith("\uFEFF")) {
    throw new Error(`UTF-8 BOM is not permitted: ${filePath}`);
  }

  return JSON.parse(content);
}

function findLockFile() {
  for (const name of LOCK_FILES) {
    const filePath = path.join(ROOT, name);

    if (fs.existsSync(filePath)) {
      return {
        name,
        path: filePath,
      };
    }
  }

  return null;
}

function classifyDependencies(packageJson) {
  const groups = {
    dependencies: packageJson.dependencies || {},
    devDependencies: packageJson.devDependencies || {},
    optionalDependencies: packageJson.optionalDependencies || {},
    peerDependencies: packageJson.peerDependencies || {},
  };

  const rows = [];

  for (const [group, dependencies] of Object.entries(groups)) {
    if (
      !dependencies ||
      typeof dependencies !== "object" ||
      Array.isArray(dependencies)
    ) {
      throw new Error(`Invalid ${group} section in package.json.`);
    }

    for (const [name, version] of Object.entries(dependencies)) {
      rows.push({
        name,
        requested: String(version),
        group,
      });
    }
  }

  rows.sort((a, b) => a.name.localeCompare(b.name));

  return rows;
}

function countLockfilePackages(lockfile) {
  if (
    lockfile &&
    lockfile.packages &&
    typeof lockfile.packages === "object"
  ) {
    return Object.keys(lockfile.packages).filter(
      (name) => name !== "",
    ).length;
  }

  if (lockfile && lockfile.dependencies) {
    return Object.keys(lockfile.dependencies).length;
  }

  return 0;
}

function getLockfileMetadata(lockfile) {
  return {
    name: lockfile.name || "Not specified",
    version: lockfile.version || "Not specified",
    lockfileVersion: lockfile.lockfileVersion || "Unknown",
  };
}

function runNpmAudit() {
  const result = spawnSync(
    "npm",
    ["audit", "--json"],
    {
      cwd: ROOT,
      encoding: "utf8",
      timeout: 120000,
      maxBuffer: 10 * 1024 * 1024,
      windowsHide: true,
      shell: false,
    },
  );

  if (result.error) {
    throw new Error(`Could not execute npm audit: ${result.error.message}`);
  }

  let data;

  try {
    data = JSON.parse(result.stdout || "{}");
  } catch {
    throw new Error(
      "npm audit did not return valid JSON. Check npm and registry connectivity.",
    );
  }

  if (result.status !== 0 && !data.metadata) {
    throw new Error(
      result.stderr?.trim() || "npm audit could not complete.",
    );
  }

  const vulnerabilities = data.metadata?.vulnerabilities || {};

  return {
    commandExitCode: result.status,
    vulnerabilities: {
      info: Number(vulnerabilities.info || 0),
      low: Number(vulnerabilities.low || 0),
      moderate: Number(vulnerabilities.moderate || 0),
      high: Number(vulnerabilities.high || 0),
      critical: Number(vulnerabilities.critical || 0),
      total: Number(vulnerabilities.total || 0),
    },
    advisories: Object.entries(data.vulnerabilities || {}).map(
      ([name, item]) => ({
        name,
        severity: item.severity || "unknown",
        direct: Boolean(item.isDirect),
        range: item.range || "Not specified",
        fixAvailable: item.fixAvailable ?? false,
      }),
    ),
  };
}

function buildReport(packageJson, lockInfo, lockfile, dependencies, audit) {
  const now = new Date().toISOString();

  const sections = [
    "# MedOrbits Dependency Report",
    "",
    `Generated: ${now}`,
    "",
    `Report version: ${VERSION}`,
    "",
    "## Project",
    "",
    "| Property | Value |",
    "|---|---|",
    `| Package | ${escapeMarkdown(packageJson.name || "Unnamed")} |`,
    `| Version | ${escapeMarkdown(packageJson.version || "Not specified")} |`,
    `| Private | ${Boolean(packageJson.private)} |`,
    `| Node requirement | ${escapeMarkdown(packageJson.engines?.node || "Not specified")} |`,
    `| npm requirement | ${escapeMarkdown(packageJson.engines?.npm || "Not specified")} |`,
    "",
    "## Dependency Inventory",
    "",
    `Declared dependencies: **${dependencies.length}**`,
    "",
    "| Dependency | Requested version | Type |",
    "|---|---|---|",
  ];

  if (dependencies.length === 0) {
    sections.push("| None | -- | -- |");
  } else {
    for (const dependency of dependencies) {
      sections.push(
        `| ${escapeMarkdown(dependency.name)} | ${escapeMarkdown(dependency.requested)} | ${escapeMarkdown(dependency.group)} |`,
      );
    }
  }

  sections.push(
    "",
    "## Lockfile",
    "",
  );

  if (lockfile && lockInfo) {
    const metadata = getLockfileMetadata(lockfile);

    sections.push(
      `- File: \`${escapeMarkdown(lockInfo.name)}\``,
      `- Package name: ${escapeMarkdown(metadata.name)}`,
      `- Package version: ${escapeMarkdown(metadata.version)}`,
      `- Lockfile format version: ${escapeMarkdown(metadata.lockfileVersion)}`,
      `- Installed package entries: ${countLockfilePackages(lockfile)}`,
    );
  } else {
    sections.push(
      "⚠️ No supported npm lockfile was found.",
      "",
      "A lockfile is recommended for reproducible npm installations.",
    );
  }

  sections.push(
    "",
    "## Security Audit",
    "",
  );

  if (!audit) {
    sections.push(
      "Audit was not requested.",
      "",
      "Run this script with `--audit` to include npm audit results.",
    );
  } else {
    const counts = audit.vulnerabilities;

    sections.push(
      "| Severity | Vulnerabilities |",
      "|---|---:|",
      `| Info | ${counts.info} |`,
      `| Low | ${counts.low} |`,
      `| Moderate | ${counts.moderate} |`,
      `| High | ${counts.high} |`,
      `| Critical | ${counts.critical} |`,
      `| **Total** | **${counts.total}** |`,
      "",
      "### Reported Packages",
      "",
      "| Package | Severity | Direct | Affected range | Fix available |",
      "|---|---|---|---|---|",
    );

    if (audit.advisories.length === 0) {
      sections.push("| None reported | -- | -- | -- | -- |");
    } else {
      for (const item of audit.advisories) {
        sections.push(
          `| ${escapeMarkdown(item.name)} | ${escapeMarkdown(item.severity)} | ${item.direct ? "Yes" : "No"} | ${escapeMarkdown(item.range)} | ${escapeMarkdown(JSON.stringify(item.fixAvailable))} |`,
        );
      }
    }
  }

  sections.push(
    "",
    "## Limitations",
    "",
    "- This report inventories declared dependencies; it does not prove that all runtime dependencies are secure.",
    "- Requested version ranges are not the same as installed versions.",
    "- npm audit results depend on the configured npm registry and advisory database.",
    "- No dependency installation, update, or automatic remediation is performed.",
    "",
    "---",
    "",
    `Generated by MedOrbits Dependency Report v${VERSION}.`,
    "",
  );

  return sections.join("\n");
}

function writeOutput(report, outputPath) {
  const resolved = path.resolve(ROOT, outputPath);
  const relative = path.relative(ROOT, resolved);

  if (
    relative === ".." ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative)
  ) {
    throw new Error("Output path must remain inside the repository.");
  }

  const parent = path.dirname(resolved);

  fs.mkdirSync(parent, {
    recursive: true,
  });

  if (fs.existsSync(resolved)) {
    const stat = fs.lstatSync(resolved);

    if (stat.isSymbolicLink() || !stat.isFile()) {
      throw new Error("Output destination must be a regular file.");
    }
  }

  fs.writeFileSync(resolved, report, {
    encoding: "utf8",
    mode: 0o600,
  });

  process.stdout.write(`Report written to ${relative}\n`);
}

function main() {
  let options;

  try {
    options = parseArguments(args);
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 2;
    return;
  }

  if (options.help) {
    printHelp();
    return;
  }

  try {
    const packageJson = readJsonFile(PACKAGE_FILE);

    if (!packageJson || typeof packageJson !== "object") {
      throw new Error("Root package.json was not found or is invalid.");
    }

    const lockInfo = findLockFile();
    const lockfile = lockInfo ? readJsonFile(lockInfo.path) : null;

    const dependencies = classifyDependencies(packageJson);
    const audit = options.audit ? runNpmAudit() : null;

    const report = buildReport(
      packageJson,
      lockInfo,
      lockfile,
      dependencies,
      audit,
    );

    if (options.output) {
      writeOutput(report, options.output);
    }

    const summaryPath = process.env.GITHUB_STEP_SUMMARY;

    if (summaryPath) {
      fs.appendFileSync(summaryPath, report, {
        encoding: "utf8",
        flag: "a",
        mode: 0o600,
      });
    } else if (!options.output) {
      process.stdout.write(report);
    }

    if (
      options.strict &&
      audit &&
      audit.vulnerabilities.total > 0
    ) {
      process.stderr.write(
        "Strict mode failed: npm audit reported vulnerabilities.\n",
      );
      process.exitCode = 1;
    }
  } catch (error) {
    process.stderr.write(
      `Dependency report failed: ${error.message}\n`,
    );
    process.exitCode = 1;
  }
}

main();
