
#!/usr/bin/env node

/**
 * MedOrbits -- Dependency Report Generator
 * File: .github/scripts/dependency-report.js
 * Version: 1.0.0
 *
 * Runtime:
 *   Node.js >= 22
 *   npm >= 10.8
 *
 * Usage:
 *   node .github/scripts/dependency-report.js
 *   node .github/scripts/dependency-report.js --audit
 *   node .github/scripts/dependency-report.js --audit --strict
 *   node .github/scripts/dependency-report.js --output reports/dependencies.md
 *
 * Features:
 *   - Root package.json inventory
 *   - npm lockfile metadata
 *   - Optional npm audit integration
 *   - Markdown report generation
 *   - GitHub Actions job summary support
 *   - Repository-contained output paths
 *   - No automatic dependency changes
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { spawnSync } from "node:child_process";

const VERSION = "1.0.0";
const ROOT = process.cwd();
const PACKAGE_FILE = path.join(ROOT, "package.json");
const MAX_JSON_SIZE = 20 * 1024 * 1024;

const LOCK_FILES = [
  "package-lock.json",
  "npm-shrinkwrap.json",
];

function parseArguments(argv) {
  const options = {
    audit: false,
    strict: false,
    output: null,
    help: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    switch (arg) {
      case "--audit":
        options.audit = true;
        break;

      case "--strict":
        options.strict = true;
        break;

      case "--help":
      case "-h":
        options.help = true;
        break;

      case "--output": {
        const value = argv[index + 1];

        if (!value || value.startsWith("--")) {
          throw new Error("--output requires a file path.");
        }

        options.output = value;
        index += 1;
        break;
      }

      default:
        throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return options;
}

function printHelp() {
  process.stdout.write(`
MedOrbits Dependency Report v${VERSION}

Usage:
  node .github/scripts/dependency-report.js [options]

Options:
  --audit          Run npm audit --json
  --strict         Fail when audit vulnerabilities are found
  --output PATH    Write Markdown report inside the repository
  --help           Display this help

Examples:
  node .github/scripts/dependency-report.js
  node .github/scripts/dependency-report.js --audit
  node .github/scripts/dependency-report.js --audit --strict
  node .github/scripts/dependency-report.js --output reports/dependencies.md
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

  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw new Error(`Expected a regular file: ${filePath}`);
  }

  if (stat.size > MAX_JSON_SIZE) {
    throw new Error(`JSON file exceeds 20 MB: ${filePath}`);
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
      return { name, path: filePath };
    }
  }

  return null;
}

function classifyDependencies(packageJson) {
  const groups = {
    dependencies: packageJson.dependencies ?? {},
    devDependencies: packageJson.devDependencies ?? {},
    optionalDependencies: packageJson.optionalDependencies ?? {},
    peerDependencies: packageJson.peerDependencies ?? {},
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

    for (const [name, requested] of Object.entries(dependencies)) {
      rows.push({
        name,
        requested: String(requested),
        group,
      });
    }
  }

  return rows.sort((a, b) => a.name.localeCompare(b.name));
}

function countLockfilePackages(lockfile) {
  if (
    lockfile?.packages &&
    typeof lockfile.packages === "object"
  ) {
    return Object.keys(lockfile.packages).filter(
      (name) => name !== "",
    ).length;
  }

  if (
    lockfile?.dependencies &&
    typeof lockfile.dependencies === "object"
  ) {
    return Object.keys(lockfile.dependencies).length;
  }

  return 0;
}

function runNpmAudit() {
  const result = spawnSync(
    "npm",
    ["audit", "--json"],
    {
      cwd: ROOT,
      encoding: "utf8",
      timeout: 120_000,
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
      result.stderr?.trim() ||
      "npm audit did not return valid JSON.",
    );
  }

  if (result.status !== 0 && !data.metadata) {
    throw new Error(
      result.stderr?.trim() || "npm audit could not complete.",
    );
  }

  const raw = data.metadata?.vulnerabilities ?? {};

  const vulnerabilities = {
    info: Number(raw.info ?? 0),
    low: Number(raw.low ?? 0),
    moderate: Number(raw.moderate ?? 0),
    high: Number(raw.high ?? 0),
    critical: Number(raw.critical ?? 0),
    total: Number(raw.total ?? 0),
  };

  const advisories = Object.entries(data.vulnerabilities ?? {}).map(
    ([name, item]) => ({
      name,
      severity: item.severity ?? "unknown",
      direct: Boolean(item.isDirect),
      range: item.range ?? "Not specified",
      fixAvailable: item.fixAvailable ?? false,
    }),
  );

  return { vulnerabilities, advisories };
}

function buildReport(packageJson, lockInfo, lockfile, dependencies, audit) {
  const metadata = {
    generated: new Date().toISOString(),
    name: packageJson.name ?? "Unnamed",
    version: packageJson.version ?? "Not specified",
    private: Boolean(packageJson.private),
    node: packageJson.engines?.node ?? "Not specified",
    npm: packageJson.engines?.npm ?? "Not specified",
  };

  const lines = [
    "# MedOrbits Dependency Report",
    "",
    `Generated: ${metadata.generated}`,
    "",
    `Report version: ${VERSION}`,
    "",
    "## Project",
    "",
    "| Property | Value |",
    "|---|---|",
    `| Package | ${escapeMarkdown(metadata.name)} |`,
    `| Version | ${escapeMarkdown(metadata.version)} |`,
    `| Private | ${metadata.private} |`,
    `| Node.js requirement | ${escapeMarkdown(metadata.node)} |`,
    `| npm requirement | ${escapeMarkdown(metadata.npm)} |`,
    "",
    "## Dependency Inventory",
    "",
    `Declared dependencies: **${dependencies.length}**`,
    "",
    "| Dependency | Requested version | Type |",
    "|---|---|---|",
  ];

  if (dependencies.length === 0) {
    lines.push("| None | -- | -- |");
  } else {
    for (const dependency of dependencies) {
      lines.push(
        `| ${escapeMarkdown(dependency.name)} | ${escapeMarkdown(dependency.requested)} | ${escapeMarkdown(dependency.group)} |`,
      );
    }
  }

  lines.push("", "## Lockfile", "");

  if (lockfile && lockInfo) {
    lines.push(
      `- File: \`${escapeMarkdown(lockInfo.name)}\``,
      `- Package name: ${escapeMarkdown(lockfile.name ?? "Not specified")}`,
      `- Package version: ${escapeMarkdown(lockfile.version ?? "Not specified")}`,
      `- Lockfile format: ${escapeMarkdown(lockfile.lockfileVersion ?? "Unknown")}`,
      `- Package entries: ${countLockfilePackages(lockfile)}`,
    );
  } else {
    lines.push(
      "⚠️ No supported npm lockfile was found.",
      "",
      "A committed lockfile is recommended for reproducible installations.",
    );
  }

  lines.push("", "## Security Audit", "");

  if (!audit) {
    lines.push(
      "Audit was not requested.",
      "",
      "Run with `--audit` to include npm audit results.",
    );
  } else {
    const counts = audit.vulnerabilities;

    lines.push(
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
      lines.push("| None reported | -- | -- | -- | -- |");
    } else {
      for (const item of audit.advisories) {
        lines.push(
          `| ${escapeMarkdown(item.name)} | ${escapeMarkdown(item.severity)} | ${item.direct ? "Yes" : "No"} | ${escapeMarkdown(item.range)} | ${escapeMarkdown(JSON.stringify(item.fixAvailable))} |`,
        );
      }
    }
  }

  lines.push(
    "",
    "## Limitations",
    "",
    "- This report inventories the root npm project only.",
    "- Requested version ranges do not necessarily represent installed versions.",
    "- npm audit depends on registry connectivity and available advisory data.",
    "- No dependency installation, update, or automatic remediation is performed.",
    "",
    "---",
    "",
    `Generated by MedOrbits Dependency Report v${VERSION}.`,
    "",
  );

  return lines.join("\n");
}

function resolveRepositoryOutput(outputPath) {
  const resolved = path.resolve(ROOT, outputPath);
  const relative = path.relative(ROOT, resolved);

  if (
    relative === "" ||
    relative === ".." ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative)
  ) {
    throw new Error("Output path must be a file inside the repository.");
  }

  return resolved;
}

function writeReport(outputPath, report) {
  const resolved = resolveRepositoryOutput(outputPath);
  const parent = path.dirname(resolved);

  fs.mkdirSync(parent, { recursive: true });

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

  process.stdout.write(
    `Report written to ${path.relative(ROOT, resolved)}\n`,
  );
}

function appendGitHubSummary(report) {
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;

  if (!summaryPath) {
    return false;
  }

  const stat = fs.lstatSync(summaryPath);

  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw new Error("GITHUB_STEP_SUMMARY must be a regular file.");
  }

  fs.appendFileSync(summaryPath, report, {
    encoding: "utf8",
    flag: "a",
  });

  return true;
}

function main() {
  let options;

  try {
    options = parseArguments(process.argv.slice(2));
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

    if (
      !packageJson ||
      typeof packageJson !== "object" ||
      Array.isArray(packageJson)
    ) {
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
      writeReport(options.output, report);
    }

    const writtenToSummary = appendGitHubSummary(report);

    if (!options.output && !writtenToSummary) {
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
