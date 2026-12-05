
#!/usr/bin/env node

/**
 * =============================================================================
 * MEDORBITS -- ENVIRONMENT CONFIGURATION AUDIT
 *
 * File: tools/enviroment-audit.js
 * Version: 2.0.0
 * Runtime: Node.js >=22
 * Module: ES Module (compatible with package.json "type": "module")
 *
 * PURPOSE
 *   - Discover statically referenced environment variables.
 *   - Compare source references with .env.example.
 *   - Compare source references with config/env.schema.js.
 *   - Identify unused template entries and undocumented references.
 *   - Detect suspicious template placeholders.
 *   - Identify potentially sensitive environment variable names.
 *   - Produce a machine-readable or human-readable audit report.
 *
 * SECURITY
 *   - Read-only.
 *   - Does not load .env or production environment files.
 *   - Does not print environment values.
 *   - Does not import or execute repository modules.
 *   - Does not connect to databases or external services.
 *   - Rejects symbolic links during file scanning.
 *   - Uses bounded reads and configurable scan limits.
 *
 * LIMITATIONS
 *   Static analysis is heuristic, not a JavaScript/TypeScript parser.
 *   Comments, unreachable code, aliases, and dynamic access can produce
 *   false positives or false negatives.
 * =============================================================================
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// -----------------------------------------------------------------------------
// Runtime and defaults
// -----------------------------------------------------------------------------

const SCRIPT_FILE = fileURLToPath(import.meta.url);
const TOOL_DIR = path.dirname(SCRIPT_FILE);
const DEFAULT_ROOT = path.resolve(TOOL_DIR, "..");

const VERSION = "2.0.0";

const DEFAULT_MAX_FILES = 20000;
const DEFAULT_MAX_FILE_BYTES = 2 * 1024 * 1024;
const DEFAULT_MAX_TEMPLATE_BYTES = 1024 * 1024;

const SOURCE_EXTENSIONS = new Set([
  ".js",
  ".mjs",
  ".cjs",
  ".ts",
  ".mts",
  ".cts",
  ".jsx",
  ".tsx",
]);

const EXCLUDED_DIRECTORIES = new Set([
  ".git",
  ".hg",
  ".svn",
  "node_modules",
  "coverage",
  ".nyc_output",
  ".next",
  "dist",
  "build",
  "out",
  ".turbo",
  ".cache",
  ".venv",
  "venv",
  "__pycache__",
  ".pytest_cache",
  ".mypy_cache",
  ".ruff_cache",
]);

const ENV_NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

const SECRET_NAME_PATTERN =
  /(?:SECRET|PASSWORD|PASSWD|TOKEN|API_KEY|PRIVATE_KEY|CREDENTIAL|WEBHOOK_SECRET|DATABASE_URL|REDIS_URL)/i;

const SUSPICIOUS_PLACEHOLDER_PATTERN =
  /^(?:REPLACE_WITH_|CHANGE_ME|CHANGEME|YOUR[_-]|<[^>]+>|\$\{[^}]+\}|TODO$|FIXME$)/i;

const textDecoder = new TextDecoder("utf-8", { fatal: true });

// -----------------------------------------------------------------------------
// Logging
// -----------------------------------------------------------------------------

function log(message) {
  console.log(`[MedOrbits Env Audit] ${message}`);
}

function warn(message) {
  console.warn(`[MedOrbits Env Audit] WARNING: ${message}`);
}

function fail(message) {
  console.error(`[MedOrbits Env Audit] ERROR: ${message}`);
}

// -----------------------------------------------------------------------------
// Path safety
// -----------------------------------------------------------------------------

function isWithinRoot(root, candidate) {
  const relative = path.relative(root, candidate);

  return (
    relative === "" ||
    (!relative.startsWith(`..${path.sep}`) &&
      relative !== ".." &&
      !path.isAbsolute(relative))
  );
}

function assertSafeRoot(inputPath) {
  const absolute = path.resolve(inputPath);

  let stat;

  try {
    stat = fs.lstatSync(absolute);
  } catch {
    throw new Error("Repository root does not exist or cannot be inspected.");
  }

  if (stat.isSymbolicLink()) {
    throw new Error("Symbolic-link repository roots are not permitted.");
  }

  if (!stat.isDirectory()) {
    throw new Error("Repository root must be a directory.");
  }

  const canonical = fs.realpathSync.native(absolute);

  if (!fs.statSync(canonical).isDirectory()) {
    throw new Error("Resolved repository root is not a directory.");
  }

  return canonical;
}

/**
 * Read a regular file without following a final-component symbolic link.
 * The read is bounded even if the file changes after the initial stat.
 */
function readRegularFile(filePath, maxBytes) {
  let descriptor;

  try {
    const flags =
      fs.constants.O_RDONLY |
      (fs.constants.O_NOFOLLOW || 0);

    descriptor = fs.openSync(filePath, flags);

    const stat = fs.fstatSync(descriptor);

    if (!stat.isFile()) {
      throw new Error("Not a regular file.");
    }

    if (stat.size > maxBytes) {
      throw new Error("File exceeds the configured size limit.");
    }

    const chunks = [];
    let total = 0;
    const buffer = Buffer.allocUnsafe(64 * 1024);

    while (true) {
      const bytesRead = fs.readSync(
        descriptor,
        buffer,
        0,
        buffer.length,
        null,
      );

      if (bytesRead === 0) {
        break;
      }

      total += bytesRead;

      if (total > maxBytes) {
        throw new Error("File exceeded the size limit while being read.");
      }

      chunks.push(Buffer.from(buffer.subarray(0, bytesRead)));
    }

    const content = Buffer.concat(chunks);

    return textDecoder.decode(content);
  } catch (error) {
    if (error instanceof Error) {
      throw error;
    }

    throw new Error("File could not be read safely.");
  } finally {
    if (descriptor !== undefined) {
      try {
        fs.closeSync(descriptor);
      } catch {
        // Do not conceal the original read error.
      }
    }
  }
}

/**
 * Resolve a repository-relative file and reject symbolic links in every
 * existing path component.
 */
function safeRepositoryFile(rootDir, relativePath) {
  const candidate = path.resolve(rootDir, relativePath);

  if (!isWithinRoot(rootDir, candidate)) {
    throw new Error("Requested file is outside the repository root.");
  }

  const relative = path.relative(rootDir, candidate);
  const components = relative.split(path.sep).filter(Boolean);

  let current = rootDir;

  for (const component of components) {
    current = path.join(current, component);

    let stat;

    try {
      stat = fs.lstatSync(current);
    } catch (error) {
      if (error && error.code === "ENOENT") {
        return null;
      }

      throw new Error("Path component could not be inspected.");
    }

    if (stat.isSymbolicLink()) {
      throw new Error("Symbolic links are not permitted in audit paths.");
    }
  }

  return candidate;
}

// -----------------------------------------------------------------------------
// Source discovery
// -----------------------------------------------------------------------------

function isExcludedDirectory(name) {
  return EXCLUDED_DIRECTORIES.has(name);
}

function discoverSourceFiles(rootDir, maxFiles) {
  const files = [];
  const skippedFiles = [];
  const issues = [];
  const stack = [rootDir];

  let truncated = false;

  while (stack.length > 0) {
    const currentDir = stack.pop();

    let entries;

    try {
      entries = fs.readdirSync(currentDir, {
        withFileTypes: true,
      });
    } catch {
      issues.push({
        path: path.relative(rootDir, currentDir) || ".",
        reason: "Directory could not be read.",
      });
      continue;
    }

    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);
      const relativePath = path.relative(rootDir, fullPath);

      if (!isWithinRoot(rootDir, fullPath)) {
        issues.push({
          path: relativePath,
          reason: "Path escaped repository root.",
        });
        continue;
      }

      if (entry.isSymbolicLink()) {
        continue;
      }

      if (entry.isDirectory()) {
        if (isExcludedDirectory(entry.name)) {
          continue;
        }

        stack.push(fullPath);
        continue;
      }

      if (!entry.isFile()) {
        continue;
      }

      if (!SOURCE_EXTENSIONS.has(path.extname(entry.name))) {
        continue;
      }

      if (files.length >= maxFiles) {
        truncated = true;
        break;
      }

      files.push(fullPath);
    }

    if (truncated) {
      break;
    }
  }

  files.sort();

  if (truncated) {
    issues.push({
      path: ".",
      reason: `Source scan reached the maximum of ${maxFiles} files. Results may be incomplete.`,
    });
  }

  return {
    files,
    skippedFiles,
    issues,
    truncated,
  };
}

// -----------------------------------------------------------------------------
// Environment reference detection
// -----------------------------------------------------------------------------

/**
 * Recognizes common static access patterns:
 *
 *   process.env.PORT
 *   process.env["PORT"]
 *   process.env['PORT']
 *   import.meta.env.VITE_API_URL
 *   import.meta.env["VITE_API_URL"]
 *
 * Also recognizes common destructuring:
 *
 *   const { PORT } = process.env;
 *   const { PORT: SERVER_PORT } = process.env;
 *   const { PORT = "3000" } = process.env;
 *   const { PORT: SERVER_PORT = "3000" } = process.env;
 *
 * This is heuristic scanning, not a full parser.
 */
function findEnvironmentReferences(source) {
  const names = new Set();

  const directPatterns = [
    /\bprocess\s*\.\s*env\s*\.\s*([A-Za-z_][A-Za-z0-9_]*)/g,

    /\bprocess\s*\.\s*env\s*\[\s*["']([A-Za-z_][A-Za-z0-9_]*)["']\s*\]/g,

    /\bimport\s*\.\s*meta\s*\.\s*env\s*\.\s*([A-Za-z_][A-Za-z0-9_]*)/g,

    /\bimport\s*\.\s*meta\s*\.\s*env\s*\[\s*["']([A-Za-z_][A-Za-z0-9_]*)["']\s*\]/g,
  ];

  for (const pattern of directPatterns) {
    for (const match of source.matchAll(pattern)) {
      names.add(match[1]);
    }
  }

  const destructuringPatterns = [
    /\b(?:const|let|var)\s*\{([^{}]+)\}\s*=\s*process\s*\.\s*env\b/g,

    /\b(?:const|let|var)\s*\{([^{}]+)\}\s*=\s*import\s*\.\s*meta\s*\.\s*env\b/g,
  ];

  for (const pattern of destructuringPatterns) {
    for (const match of source.matchAll(pattern)) {
      for (const member of match[1].split(",")) {
        const candidate = member.trim().match(
          /^([A-Za-z_][A-Za-z0-9_]*)(?:\s*:\s*[A-Za-z_$][A-Za-z0-9_$]*)?(?:\s*=.*)?$/,
        );

        if (candidate) {
          names.add(candidate[1]);
        }
      }
    }
  }

  return names;
}

// -----------------------------------------------------------------------------
// Source scan
// -----------------------------------------------------------------------------

function scanSource(rootDir, options = {}) {
  const maxFiles = options.maxFiles ?? DEFAULT_MAX_FILES;
  const maxFileBytes = options.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES;

  const discovery = discoverSourceFiles(rootDir, maxFiles);
  const usage = new Map();
  const skippedFiles = [...discovery.skippedFiles];
  const issues = [...discovery.issues];

  let scannedFiles = 0;

  for (const fullPath of discovery.files) {
    const relativePath = path.relative(rootDir, fullPath);

    let source;

    try {
      source = readRegularFile(fullPath, maxFileBytes);
    } catch (error) {
      skippedFiles.push(relativePath);

      issues.push({
        path: relativePath,
        reason: error.message || "Source file could not be read.",
      });

      continue;
    }

    scannedFiles += 1;

    for (const name of findEnvironmentReferences(source)) {
      if (!usage.has(name)) {
        usage.set(name, new Set());
      }

      usage.get(name).add(relativePath);
    }
  }

  return {
    scannedFiles,
    discoveredFiles: discovery.files.length,
    usage,
    skippedFiles: skippedFiles.sort(),
    issues,
    truncated: discovery.truncated,
  };
}

// -----------------------------------------------------------------------------
// Environment template inventory
// -----------------------------------------------------------------------------

function readEnvironmentTemplate(rootDir, maxBytes = DEFAULT_MAX_TEMPLATE_BYTES) {
  const templatePath = safeRepositoryFile(rootDir, ".env.example");

  if (!templatePath) {
    return {
      found: false,
      readable: false,
      names: new Set(),
      suspiciousPlaceholders: [],
      invalidLines: [],
      note: ".env.example was not found.",
    };
  }

  const source = readRegularFile(templatePath, maxBytes);
  const names = new Set();
  const suspiciousPlaceholders = [];
  const invalidLines = [];

  const lines = source.replace(/^\uFEFF/, "").split(/\r?\n/);

  for (const [index, rawLine] of lines.entries()) {
    const line = rawLine.trim();

    if (!line || line.startsWith("#")) {
      continue;
    }

    const normalized = line.startsWith("export ")
      ? line.slice("export ".length).trim()
      : line;

    const equalsIndex = normalized.indexOf("=");

    if (equalsIndex <= 0) {
      invalidLines.push(index + 1);
      continue;
    }

    const name = normalized.slice(0, equalsIndex).trim();

    if (!ENV_NAME_PATTERN.test(name)) {
      invalidLines.push(index + 1);
      continue;
    }

    names.add(name);

    // Inspect the value only in memory. Never return or print it.
    let value = normalized.slice(equalsIndex + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (value && SUSPICIOUS_PLACEHOLDER_PATTERN.test(value)) {
      suspiciousPlaceholders.push({
        name,
        line: index + 1,
      });
    }
  }

  return {
    found: true,
    readable: true,
    names,
    suspiciousPlaceholders,
    invalidLines,
    note: "Template variable names inventoried; values were not retained.",
  };
}

// -----------------------------------------------------------------------------
// Environment schema inventory
// -----------------------------------------------------------------------------

function readSchemaNames(rootDir, maxBytes = DEFAULT_MAX_TEMPLATE_BYTES) {
  const relativePath = path.join("config", "env.schema.js");
  const schemaPath = safeRepositoryFile(rootDir, relativePath);

  if (!schemaPath) {
    return {
      found: false,
      readable: false,
      names: new Set(),
      note: "config/env.schema.js was not found.",
    };
  }

  let source;

  try {
    source = readRegularFile(schemaPath, maxBytes);
  } catch (error) {
    return {
      found: true,
      readable: false,
      names: new Set(),
      note: error.message || "Schema file could not be read.",
    };
  }

  const names = new Set();

  // Conventional schema entries:
  //
  // PORT: Object.freeze({
  // DATABASE_URL: {
  // "REDIS_URL": {
  //
  // The module is never imported or executed.

  const patterns = [
    /^\s{0,12}([A-Za-z_][A-Za-z0-9_]*)\s*:\s*(?:Object\.freeze\s*\(|\{)/gm,

    /^\s{0,12}["']([A-Za-z_][A-Za-z0-9_]*)["']\s*:\s*(?:Object\.freeze\s*\(|\{)/gm,
  ];

  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) {
      names.add(match[1]);
    }
  }

  return {
    found: true,
    readable: true,
    names,
    note:
      "Schema inventory is heuristic. It does not establish validation coverage or execute schema code.",
  };
}

// -----------------------------------------------------------------------------
// Classification
// -----------------------------------------------------------------------------

function sorted(set) {
  return [...set].sort((a, b) => a.localeCompare(b));
}

function difference(left, right) {
  return new Set([...left].filter((item) => !right.has(item)));
}

function classifyVariables(source, template, schema) {
  const sourceNames = new Set(source.usage.keys());

  return {
    sourceReferenced: sorted(sourceNames),

    sourceMissingFromTemplate:
      template.found && template.readable
        ? sorted(difference(sourceNames, template.names))
        : [],

    templateNotFoundInSource:
      template.found && template.readable
        ? sorted(difference(template.names, sourceNames))
        : [],

    sourceMissingFromSchema:
      schema.found && schema.readable
        ? sorted(difference(sourceNames, schema.names))
        : [],

    schemaNotFoundInSource:
      schema.found && schema.readable
        ? sorted(difference(schema.names, sourceNames))
        : [],

    sourceLocations: Object.fromEntries(
      [...source.usage.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([name, locations]) => [
          name,
          sorted(locations),
        ]),
    ),
  };
}

// -----------------------------------------------------------------------------
// Report generation
// -----------------------------------------------------------------------------

function buildReport(rootDir, options = {}) {
  const source = scanSource(rootDir, options);

  const template = readEnvironmentTemplate(
    rootDir,
    options.maxFileBytes ?? DEFAULT_MAX_TEMPLATE_BYTES,
  );

  const schema = readSchemaNames(
    rootDir,
    options.maxFileBytes ?? DEFAULT_MAX_TEMPLATE_BYTES,
  );

  const classifications = classifyVariables(
    source,
    template,
    schema,
  );

  const referencedSecretNames =
    classifications.sourceReferenced.filter((name) =>
      SECRET_NAME_PATTERN.test(name),
    );

  const incomplete =
    source.issues.length > 0 ||
    source.skippedFiles.length > 0 ||
    source.truncated ||
    !template.readable && template.found ||
    !schema.readable && schema.found;

  return {
    tool: "MedOrbits Environment Configuration Audit",
    version: VERSION,
    root: rootDir,
    mode: "read-only",

    limits: {
      maxSourceFiles: options.maxFiles ?? DEFAULT_MAX_FILES,
      maxFileBytes: options.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES,
    },

    scannedSourceFiles: source.scannedFiles,
    discoveredSourceFiles: source.discoveredFiles,

    skippedSourceFiles: source.skippedFiles,
    scanIssues: source.issues,

    scanTruncated: source.truncated,
    incomplete,

    templateFound: template.found,
    templateReadable: template.readable,
    templateNote: template.note,

    schemaFound: schema.found,
    schemaReadable: schema.readable,
    schemaNote: schema.note,

    classifications,

    referencedSecretNames,

    suspiciousTemplatePlaceholders:
      template.suspiciousPlaceholders,

    invalidTemplateLineNumbers:
      template.invalidLines,

    summary: {
      sourceVariableCount:
        classifications.sourceReferenced.length,

      sourceMissingFromTemplate:
        classifications.sourceMissingFromTemplate.length,

      templateNotFoundInSource:
        classifications.templateNotFoundInSource.length,

      sourceMissingFromSchema:
        classifications.sourceMissingFromSchema.length,

      schemaNotFoundInSource:
        classifications.schemaNotFoundInSource.length,

      suspiciousTemplatePlaceholders:
        template.suspiciousPlaceholders.length,

      invalidTemplateLines:
        template.invalidLines.length,

      skippedSourceFiles:
        source.skippedFiles.length,

      scanIssues:
        source.issues.length,
    },

    limitations: [
      "Static scanning may miss dynamic environment-variable access.",
      "A source reference does not prove a feature is operational.",
      "Comments and unreachable code can create false positives.",
      "Destructuring detection supports common simple patterns only.",
      "Schema inventory is not proof that an entry has been verified.",
      "The auditor does not inspect live process environment values.",
      "The auditor does not read .env or production environment files.",
      "Secret-name matches are indicators for review, not proof of exposure.",
      "A truncated or partially unreadable scan cannot establish completeness.",
    ],
  };
}

// -----------------------------------------------------------------------------
// Human-readable report
// -----------------------------------------------------------------------------

function printSection(title, entries) {
  console.log(`\n${title}`);

  if (!entries.length) {
    console.log("  None detected.");
    return;
  }

  for (const entry of entries) {
    console.log(`  - ${entry}`);
  }
}

function printReport(report) {
  console.log("");
  console.log("============================================================");
  console.log(report.tool);
  console.log("============================================================");

  console.log(`Version: ${report.version}`);
  console.log(`Root: ${report.root}`);
  console.log(`Mode: ${report.mode}`);
  console.log(`Source files discovered: ${report.discoveredSourceFiles}`);
  console.log(`Source files scanned: ${report.scannedSourceFiles}`);
  console.log(`Scan complete: ${!report.incomplete}`);
  console.log(`Template found: ${report.templateFound}`);
  console.log(`Template readable: ${report.templateReadable}`);
  console.log(`Schema found: ${report.schemaFound}`);
  console.log(`Schema readable: ${report.schemaReadable}`);

  console.log("\nSummary:");

  for (const [name, value] of Object.entries(report.summary)) {
    console.log(`  ${name}: ${value}`);
  }

  const categories = report.classifications;

  printSection(
    "Environment variables referenced in source",
    categories.sourceReferenced,
  );

  printSection(
    "Source references missing from .env.example",
    categories.sourceMissingFromTemplate,
  );

  printSection(
    "Template variables not found in source",
    categories.templateNotFoundInSource,
  );

  printSection(
    "Source references missing from schema inventory",
    categories.sourceMissingFromSchema,
  );

  printSection(
    "Schema entries not found in source",
    categories.schemaNotFoundInSource,
  );

  printSection(
    "Potential secret-related variable names (review required)",
    report.referencedSecretNames,
  );

  console.log("\nPotential unresolved template placeholders:");

  if (!report.suspiciousTemplatePlaceholders.length) {
    console.log("  None detected.");
  } else {
    for (const item of report.suspiciousTemplatePlaceholders) {
      console.log(`  - ${item.name} (line ${item.line})`);
    }
  }

  console.log("\nInvalid template line numbers:");

  if (!report.invalidTemplateLineNumbers.length) {
    console.log("  None detected.");
  } else {
    for (const line of report.invalidTemplateLineNumbers) {
      console.log(`  - Line ${line}`);
    }
  }

  console.log("\nSkipped source files:");

  if (!report.skippedSourceFiles.length) {
    console.log("  None.");
  } else {
    for (const file of report.skippedSourceFiles) {
      console.log(`  - ${file}`);
    }
  }

  console.log("\nScan issues:");

  if (!report.scanIssues.length) {
    console.log("  None.");
  } else {
    for (const issue of report.scanIssues) {
      console.log(`  - ${issue.path}: ${issue.reason}`);
    }
  }

  console.log("\nLimitations:");

  for (const limitation of report.limitations) {
    console.log(`  - ${limitation}`);
  }

  console.log("\nNo environment values or secret values were printed.");
  console.log("============================================================\n");
}

// -----------------------------------------------------------------------------
// CLI
// -----------------------------------------------------------------------------

function parsePositiveInteger(value, optionName) {
  if (!/^[1-9][0-9]*$/.test(value)) {
    throw new Error(`${optionName} must be a positive integer.`);
  }

  const parsed = Number(value);

  if (!Number.isSafeInteger(parsed)) {
    throw new Error(`${optionName} exceeds the safe integer range.`);
  }

  return parsed;
}

function parseArgs(args) {
  const options = {
    rootDir: DEFAULT_ROOT,
    strict: false,
    json: false,
    help: false,
    maxFiles: DEFAULT_MAX_FILES,
    maxFileBytes: DEFAULT_MAX_FILE_BYTES,
  };

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];

    if (argument === "--root") {
      const next = args[index + 1];

      if (!next || next.startsWith("--")) {
        throw new Error("--root requires a directory path.");
      }

      options.rootDir = path.resolve(next);
      index += 1;
      continue;
    }

    if (argument === "--max-files") {
      const next = args[index + 1];

      if (!next) {
        throw new Error("--max-files requires a value.");
      }

      options.maxFiles = parsePositiveInteger(next, "--max-files");
      index += 1;
      continue;
    }

    if (argument === "--max-file-bytes") {
      const next = args[index + 1];

      if (!next) {
        throw new Error("--max-file-bytes requires a value.");
      }

      options.maxFileBytes = parsePositiveInteger(
        next,
        "--max-file-bytes",
      );

      index += 1;
      continue;
    }

    if (argument === "--strict") {
      options.strict = true;
      continue;
    }

    if (argument === "--json") {
      options.json = true;
      continue;
    }

    if (argument === "--help" || argument === "-h") {
      options.help = true;
      continue;
    }

    if (argument === "--version") {
      options.version = true;
      continue;
    }

    throw new Error(`Unknown argument: ${argument}`);
  }

  return options;
}

function printHelp() {
  console.log(`
MedOrbits Environment Configuration Audit v${VERSION}

Usage:
  node tools/enviroment-audit.js [options]

Options:
  --root <directory>       Repository root to inspect.
  --strict                 Exit nonzero for discrepancies or incomplete scans.
  --json                   Print machine-readable JSON.
  --max-files <number>     Maximum source files (default: ${DEFAULT_MAX_FILES}).
  --max-file-bytes <bytes> Maximum size per file (default: ${DEFAULT_MAX_FILE_BYTES}).
  --version                Display version.
  --help, -h               Display help.

Examples:
  node tools/enviroment-audit.js

  node tools/enviroment-audit.js --strict

  node tools/enviroment-audit.js --json

  node tools/enviroment-audit.js --max-files 5000

  node tools/enviroment-audit.js --max-file-bytes 1048576

  node tools/enviroment-audit.js --root . --strict --json

Safety:
  - Read-only.
  - Does not load .env or production environment files.
  - Does not print environment values.
  - Does not import or execute application code.
  - Does not install dependencies or access external services.

Exit codes:
  0  Audit completed without strict-mode discrepancies.
  1  Strict-mode discrepancies detected.
  2  Invalid arguments or audit execution failure.
`);
}

// -----------------------------------------------------------------------------
// Strict-mode evaluation
// -----------------------------------------------------------------------------

function hasStrictDiscrepancies(report) {
  const categories = report.classifications;

  return (
    !report.templateFound ||
    !report.templateReadable ||
    !report.schemaFound ||
    !report.schemaReadable ||
    categories.sourceMissingFromTemplate.length > 0 ||
    categories.sourceMissingFromSchema.length > 0 ||
    report.suspiciousTemplatePlaceholders.length > 0 ||
    report.invalidTemplateLineNumbers.length > 0 ||
    report.skippedSourceFiles.length > 0 ||
    report.scanIssues.length > 0 ||
    report.incomplete
  );
}

// -----------------------------------------------------------------------------
// Main
// -----------------------------------------------------------------------------

function run() {
  let options;

  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    fail(error.message);
    process.exitCode = 2;
    return;
  }

  if (options.help) {
    printHelp();
    return;
  }

  if (options.version) {
    console.log(`${path.basename(SCRIPT_FILE)} ${VERSION}`);
    return;
  }

  let rootDir;

  try {
    rootDir = assertSafeRoot(options.rootDir);
  } catch (error) {
    fail(error.message);
    process.exitCode = 2;
    return;
  }

  try {
    const report = buildReport(rootDir, options);

    if (options.json) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      printReport(report);
    }

    if (options.strict) {
      if (hasStrictDiscrepancies(report)) {
        fail("Strict audit found discrepancies or incomplete scan results.");
        process.exitCode = 1;
      } else {
        log("Strict audit completed without detected discrepancies.");
      }

      return;
    }

    if (report.incomplete) {
      warn("Audit was incomplete. Review skipped files and scan issues.");
      process.exitCode = 2;
      return;
    }

    log("Audit completed. Review findings before changing configuration.");
  } catch (error) {
    fail(error.message || "Unexpected audit failure.");
    process.exitCode = 2;
  }
}

// -----------------------------------------------------------------------------
// Public API
// -----------------------------------------------------------------------------

export {
  findEnvironmentReferences,
  discoverSourceFiles,
  scanSource,
  readEnvironmentTemplate,
  readSchemaNames,
  classifyVariables,
  buildReport,
  assertSafeRoot,
};

// Execute only when invoked directly.
const invokedPath = process.argv[1]
  ? path.resolve(process.argv[1])
  : null;

if (
  invokedPath &&
  pathToFileURL(invokedPath).href === import.meta.url
) {
  run();
}
