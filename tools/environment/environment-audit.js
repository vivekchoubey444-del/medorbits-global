
#!/usr/bin/env node

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * ENVIRONMENT CONFIGURATION AUDIT & MANAGEMENT ENGINE
 *
 * File: /tools/environment/environment-audit.js
 * Version: 3.0.0
 * Runtime: Node.js >=22
 * Module: ES Module
 *
 * PURPOSE
 *   1. Discover environment-variable references.
 *   2. Audit .env.example and environment schemas.
 *   3. Detect missing, unused and suspicious variables.
 *   4. Read and write supported configuration files.
 *   5. Automatically repair environment templates.
 *   6. Generate JSON and human-readable reports.
 *   7. Generate configuration inventories.
 *   8. Maintain backups before modifying existing files.
 *   9. Support local development and CI/CD automation.
 *
 * SECURITY
 *   - Never prints actual environment values.
 *   - Excludes real .env files from source scanning.
 *   - Excludes private keys and certificate files.
 *   - Does not execute repository modules.
 *   - Does not import environment configurations.
 *   - Rejects symbolic links in managed paths.
 *   - Uses bounded file reads.
 *   - Uses atomic writes where supported.
 *   - Preserves existing configuration entries.
 *
 * MODIFICATION POLICY
 *   - Audit operations are read-only.
 *   - --apply enables template repairs.
 *   - --write-report explicitly writes reports.
 *   - --write-inventory explicitly writes inventories.
 *   - Existing files are backed up before replacement.
 *
 * LIMITATIONS
 *   Static analysis is heuristic and does not replace
 *   a full JavaScript/TypeScript parser.
 * =============================================================================
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";

// =============================================================================
// 01. CONSTANTS
// =============================================================================

const VERSION = "3.0.0";

const SCRIPT_FILE = fileURLToPath(import.meta.url);
const SCRIPT_DIR = path.dirname(SCRIPT_FILE);
const DEFAULT_ROOT = path.resolve(SCRIPT_DIR, "../..");

const DEFAULT_MAX_FILES = 20000;
const DEFAULT_MAX_FILE_BYTES = 2 * 1024 * 1024;
const DEFAULT_MAX_TOTAL_BYTES = 256 * 1024 * 1024;

const ENV_NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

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
  ".nuxt",
  ".output",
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
  "vendor",
  "tmp",
  "temp",
  ".environment-backups",
]);

// Actual environment files are excluded.
// .env.example remains available for auditing and repair.

const EXCLUDED_FILE_NAMES = new Set([
  ".env",
  ".env.local",
  ".env.development",
  ".env.production",
  ".env.test",
  ".npmrc",
  ".pypirc",
  "id_rsa",
  "id_ed25519",
]);

const EXCLUDED_EXTENSIONS = new Set([
  ".pem",
  ".key",
  ".p12",
  ".pfx",
  ".crt",
  ".cer",
  ".der",
  ".keystore",
  ".jks",
]);

const SECRET_NAME_PATTERN =
  /(?:SECRET|PASSWORD|PASSWD|TOKEN|API_KEY|PRIVATE_KEY|CREDENTIAL|DATABASE_URL|REDIS_URL|ACCESS_KEY|AUTH_KEY)/i;

const PLACEHOLDER_PATTERN =
  /^(?:REPLACE_WITH_|CHANGE_ME|CHANGEME|YOUR[_-]|<[^>]+>|\$\{[^}]+\}|TODO$|FIXME$)/i;

const textDecoder = new TextDecoder("utf-8", {
  fatal: true,
});

// =============================================================================
// 02. LOGGING
// =============================================================================

const logger = {
  info(message) {
    console.log(`[ENV-AUDIT] ${message}`);
  },

  success(message) {
    console.log(`[ENV-AUDIT] SUCCESS: ${message}`);
  },

  warning(message) {
    console.warn(`[ENV-AUDIT] WARNING: ${message}`);
  },

  error(message) {
    console.error(`[ENV-AUDIT] ERROR: ${message}`);
  },
};

// =============================================================================
// 03. PATH SECURITY
// =============================================================================

function isWithinRoot(root, candidate) {
  const relative = path.relative(root, candidate);

  return (
    relative === "" ||
    (
      relative !== ".." &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative)
    )
  );
}

function assertSafeRoot(input) {
  const absolute = path.resolve(input);

  const stat = fs.lstatSync(absolute);

  if (stat.isSymbolicLink() || !stat.isDirectory()) {
    throw new Error("Repository root must be a real directory.");
  }

  return fs.realpathSync.native(absolute);
}

function resolveSafePath(root, relativePath) {
  const absolute = path.resolve(root, relativePath);

  if (!isWithinRoot(root, absolute)) {
    throw new Error("Path traversal outside repository is prohibited.");
  }

  const relative = path.relative(root, absolute);

  let current = root;

  for (const component of relative.split(path.sep).filter(Boolean)) {
    current = path.join(current, component);

    try {
      const stat = fs.lstatSync(current);

      if (stat.isSymbolicLink()) {
        throw new Error("Symbolic links are not permitted.");
      }
    } catch (error) {
      if (error.code === "ENOENT") {
        break;
      }

      throw error;
    }
  }

  return absolute;
}

function readFileSafe(filePath, maxBytes) {
  let descriptor;

  try {
    descriptor = fs.openSync(
      filePath,
      fs.constants.O_RDONLY |
        (fs.constants.O_NOFOLLOW || 0),
    );

    const stat = fs.fstatSync(descriptor);

    if (!stat.isFile()) {
      throw new Error("Target is not a regular file.");
    }

    if (stat.size > maxBytes) {
      throw new Error("File exceeds configured size limit.");
    }

    const chunks = [];
    const buffer = Buffer.allocUnsafe(64 * 1024);

    let total = 0;

    while (true) {
      const count = fs.readSync(
        descriptor,
        buffer,
        0,
        buffer.length,
        null,
      );

      if (count === 0) break;

      total += count;

      if (total > maxBytes) {
        throw new Error("File exceeded its read limit.");
      }

      chunks.push(Buffer.from(buffer.subarray(0, count)));
    }

    return textDecoder.decode(Buffer.concat(chunks));
  } finally {
    if (descriptor !== undefined) {
      fs.closeSync(descriptor);
    }
  }
}

// =============================================================================
// 04. SAFE FILE WRITING
// =============================================================================

function ensureSafeDirectory(root, directory) {
  if (!isWithinRoot(root, directory)) {
    throw new Error("Directory is outside repository root.");
  }

  const relative = path.relative(root, directory);

  let current = root;

  for (const component of relative.split(path.sep).filter(Boolean)) {
    current = path.join(current, component);

    if (!fs.existsSync(current)) {
      fs.mkdirSync(current);
    }

    const stat = fs.lstatSync(current);

    if (stat.isSymbolicLink() || !stat.isDirectory()) {
      throw new Error("Unsafe directory encountered.");
    }
  }
}

function createBackup(root, filePath) {
  if (!fs.existsSync(filePath)) return null;

  const relative = path.relative(root, filePath);

  const backupDirectory = path.join(
    root,
    ".environment-backups",
  );

  ensureSafeDirectory(root, backupDirectory);

  const timestamp = new Date()
    .toISOString()
    .replace(/[:.]/g, "-");

  const hash = crypto
    .createHash("sha256")
    .update(relative)
    .digest("hex")
    .slice(0, 10);

  const backupName =
    `${path.basename(filePath)}.${timestamp}.${hash}.bak`;

  const backupPath = path.join(backupDirectory, backupName);

  const content = readFileSafe(
    filePath,
    DEFAULT_MAX_FILE_BYTES,
  );

  writeAtomic(root, backupPath, content, {
    createBackup: false,
  });

  return path.relative(root, backupPath);
}

function writeAtomic(root, filePath, content, options = {}) {
  if (!isWithinRoot(root, filePath)) {
    throw new Error("Write target is outside repository root.");
  }

  const directory = path.dirname(filePath);

  ensureSafeDirectory(root, directory);

  if (fs.existsSync(filePath)) {
    const stat = fs.lstatSync(filePath);

    if (stat.isSymbolicLink() || !stat.isFile()) {
      throw new Error("Unsafe write target.");
    }

    if (options.createBackup !== false) {
      createBackup(root, filePath);
    }
  }

  const temporaryPath = path.join(
    directory,
    `.${path.basename(filePath)}.${crypto.randomUUID()}.tmp`,
  );

  let descriptor;

  try {
    descriptor = fs.openSync(
      temporaryPath,
      fs.constants.O_WRONLY |
        fs.constants.O_CREAT |
        fs.constants.O_EXCL |
        (fs.constants.O_NOFOLLOW || 0),
      0o600,
    );

    fs.writeFileSync(descriptor, content, {
      encoding: "utf8",
    });

    fs.fsyncSync(descriptor);
    fs.closeSync(descriptor);
    descriptor = undefined;

    fs.renameSync(temporaryPath, filePath);
  } catch (error) {
    if (descriptor !== undefined) {
      fs.closeSync(descriptor);
    }

    try {
      fs.unlinkSync(temporaryPath);
    } catch {
      // Preserve original failure.
    }

    throw error;
  }
}

// =============================================================================
// 05. SOURCE DISCOVERY
// =============================================================================

function shouldExcludeFile(fileName) {
  if (EXCLUDED_FILE_NAMES.has(fileName)) {
    return true;
  }

  if (fileName.startsWith(".env.") && fileName !== ".env.example") {
    return true;
  }

  if (EXCLUDED_EXTENSIONS.has(path.extname(fileName).toLowerCase())) {
    return true;
  }

  return false;
}

function discoverSourceFiles(root, options = {}) {
  const maxFiles = options.maxFiles ?? DEFAULT_MAX_FILES;

  const files = [];
  const skippedFiles = [];
  const issues = [];

  const stack = [root];

  let truncated = false;

  while (stack.length) {
    const directory = stack.pop();

    let entries;

    try {
      entries = fs.readdirSync(directory, {
        withFileTypes: true,
      });
    } catch {
      issues.push({
        path: path.relative(root, directory),
        reason: "Directory could not be read.",
      });

      continue;
    }

    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      const fullPath = path.join(directory, entry.name);

      if (entry.isSymbolicLink()) {
        continue;
      }

      if (entry.isDirectory()) {
        if (!EXCLUDED_DIRECTORIES.has(entry.name)) {
          stack.push(fullPath);
        }

        continue;
      }

      if (!entry.isFile()) continue;

      if (shouldExcludeFile(entry.name)) {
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

    if (truncated) break;
  }

  files.sort();

  if (truncated) {
    issues.push({
      path: ".",
      reason: `Maximum source file limit reached: ${maxFiles}.`,
    });
  }

  return {
    files,
    skippedFiles,
    issues,
    truncated,
  };
}

// =============================================================================
// 06. ENVIRONMENT REFERENCE DETECTION
// =============================================================================

function findEnvironmentReferences(source) {
  const names = new Set();

  const patterns = [
    /\bprocess\s*\.\s*env\s*\.\s*([A-Za-z_][A-Za-z0-9_]*)/g,

    /\bprocess\s*\.\s*env\s*\[\s*["']([A-Za-z_][A-Za-z0-9_]*)["']\s*\]/g,

    /\bimport\s*\.\s*meta\s*\.\s*env\s*\.\s*([A-Za-z_][A-Za-z0-9_]*)/g,

    /\bimport\s*\.\s*meta\s*\.\s*env\s*\[\s*["']([A-Za-z_][A-Za-z0-9_]*)["']\s*\]/g,
  ];

  for (const pattern of patterns) {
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

// =============================================================================
// 07. SOURCE SCANNING
// =============================================================================

function scanSource(root, options = {}) {
  const discovery = discoverSourceFiles(root, options);

  const usage = new Map();

  const skippedFiles = [...discovery.skippedFiles];
  const issues = [...discovery.issues];

  let scannedFiles = 0;
  let totalBytes = 0;

  const maxFileBytes =
    options.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES;

  const maxTotalBytes =
    options.maxTotalBytes ?? DEFAULT_MAX_TOTAL_BYTES;

  for (const file of discovery.files) {
    const relative = path.relative(root, file);

    try {
      const stat = fs.lstatSync(file);

      if (stat.isSymbolicLink() || !stat.isFile()) {
        throw new Error("Unsafe source file.");
      }

      if (stat.size > maxFileBytes) {
        throw new Error("File exceeds individual size limit.");
      }

      if (totalBytes + stat.size > maxTotalBytes) {
        issues.push({
          path: relative,
          reason: "Total source scanning limit reached.",
        });

        break;
      }

      const source = readFileSafe(file, maxFileBytes);

      totalBytes += Buffer.byteLength(source, "utf8");
      scannedFiles += 1;

      for (const name of findEnvironmentReferences(source)) {
        if (!usage.has(name)) {
          usage.set(name, new Set());
        }

        usage.get(name).add(relative);
      }
    } catch (error) {
      skippedFiles.push(relative);

      issues.push({
        path: relative,
        reason: error.message,
      });
    }
  }

  return {
    usage,
    scannedFiles,
    discoveredFiles: discovery.files.length,
    totalBytes,
    skippedFiles: skippedFiles.sort(),
    issues,
    truncated: discovery.truncated,
  };
}

// =============================================================================
// 08. ENVIRONMENT TEMPLATE READER
// =============================================================================

function readEnvironmentTemplate(root) {
  const file = resolveSafePath(root, ".env.example");

  if (!fs.existsSync(file)) {
    return {
      found: false,
      readable: false,
      names: new Set(),
      placeholders: [],
      invalidLines: [],
      content: "",
    };
  }

  const content = readFileSafe(
    file,
    DEFAULT_MAX_TEMPLATE_BYTES,
  );

  const names = new Set();
  const placeholders = [];
  const invalidLines = [];

  for (const [index, rawLine] of content.split(/\r?\n/).entries()) {
    const line = rawLine.trim();

    if (!line || line.startsWith("#")) continue;

    const normalized = line.startsWith("export ")
      ? line.slice(7).trim()
      : line;

    const match = normalized.match(
      /^([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$/,
    );

    if (!match) {
      invalidLines.push(index + 1);
      continue;
    }

    const name = match[1];
    names.add(name);

    let value = match[2].trim();

    if (
      value.length >= 2 &&
      (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      )
    ) {
      value = value.slice(1, -1);
    }

    if (value && PLACEHOLDER_PATTERN.test(value)) {
      placeholders.push({
        name,
        line: index + 1,
      });
    }
  }

  return {
    found: true,
    readable: true,
    names,
    placeholders,
    invalidLines,
    content,
  };
}

// =============================================================================
// 09. ENVIRONMENT SCHEMA READER
// =============================================================================

function readSchemaNames(root) {
  const file = resolveSafePath(
    root,
    "config/env.schema.js",
  );

  if (!fs.existsSync(file)) {
    return {
      found: false,
      readable: false,
      names: new Set(),
      note: "Schema file not found.",
    };
  }

  const source = readFileSafe(
    file,
    DEFAULT_MAX_TEMPLATE_BYTES,
  );

  const names = new Set();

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
    note: "Static schema inventory; schema code was not executed.",
  };
}

// =============================================================================
// 10. CLASSIFICATION
// =============================================================================

function sorted(set) {
  return [...set].sort((a, b) => a.localeCompare(b));
}

function difference(left, right) {
  return new Set(
    [...left].filter((item) => !right.has(item)),
  );
}

function classifyVariables(source, template, schema) {
  const sourceNames = new Set(source.usage.keys());

  const templateNames = template.names;
  const schemaNames = schema.names;

  return {
    sourceReferenced: sorted(sourceNames),

    sourceMissingFromTemplate:
      template.readable
        ? sorted(difference(sourceNames, templateNames))
        : [],

    templateNotFoundInSource:
      template.readable
        ? sorted(difference(templateNames, sourceNames))
        : [],

    sourceMissingFromSchema:
      schema.readable
        ? sorted(difference(sourceNames, schemaNames))
        : [],

    schemaNotFoundInSource:
      schema.readable
        ? sorted(difference(schemaNames, sourceNames))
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

// =============================================================================
// 11. AUTOMATIC TEMPLATE REPAIR
// =============================================================================

function repairEnvironmentTemplate(root, report, options = {}) {
  if (!options.apply) {
    return {
      applied: false,
      changes: [],
      message: "Use --apply to enable template repairs.",
    };
  }

  const file = resolveSafePath(root, ".env.example");

  const template = readEnvironmentTemplate(root);

  if (!template.readable) {
    if (template.found) {
      throw new Error("Existing environment template is unreadable.");
    }
  }

  const existingContent = template.content || "";

  const existingNames = new Set(template.names);

  const missing = report.classifications.sourceMissingFromTemplate;

  const additions = missing.filter(
    (name) => !existingNames.has(name),
  );

  if (!additions.length) {
    return {
      applied: false,
      changes: [],
      message: "No missing template variables were detected.",
    };
  }

  const header = [
    "",
    "# ============================================================",
    "# Automatically generated missing environment declarations",
    `# Generated: ${new Date().toISOString()}`,
    "# Values intentionally left blank.",
    "# ============================================================",
    "",
  ];

  const additionLines = additions.map(
    (name) => `${name}=`,
  );

  const updatedContent = [
    existingContent.replace(/\s*$/, ""),
    ...header,
    ...additionLines,
    "",
  ].join("\n");

  writeAtomic(root, file, updatedContent);

  return {
    applied: true,
    changes: additions,
    message: "Environment template updated successfully.",
  };
}

// =============================================================================
// 12. CONFIGURATION INVENTORY GENERATOR
// =============================================================================

function buildInventory(report) {
  const variables = report.classifications.sourceReferenced;

  return {
    generatedBy: "MedOrbits Environment Audit",
    version: VERSION,
    generatedAt: new Date().toISOString(),

    description:
      "Environment variable inventory. No environment values are included.",

    variables: variables.map((name) => ({
      name,
      potentiallySensitive: SECRET_NAME_PATTERN.test(name),
      sourceFiles:
        report.classifications.sourceLocations[name] || [],
    })),

    counts: {
      total: variables.length,

      potentiallySensitive: variables.filter(
        (name) => SECRET_NAME_PATTERN.test(name),
      ).length,
    },
  };
}

// =============================================================================
// 13. AUDIT REPORT
// =============================================================================

function buildReport(root, options = {}) {
  const source = scanSource(root, options);

  const template = readEnvironmentTemplate(root);
  const schema = readSchemaNames(root);

  const classifications = classifyVariables(
    source,
    template,
    schema,
  );

  const referencedSecretNames =
    classifications.sourceReferenced.filter(
      (name) => SECRET_NAME_PATTERN.test(name),
    );

  const incomplete =
    source.issues.length > 0 ||
    source.skippedFiles.length > 0 ||
    source.truncated ||
    !template.readable ||
    !schema.readable;

  return {
    tool: "MedOrbits Environment Configuration Audit",
    version: VERSION,

    generatedAt: new Date().toISOString(),

    root,
    mode: "read-and-write",

    security: {
      actualEnvironmentValuesCollected: false,
      actualEnvironmentValuesPrinted: false,
      productionEnvironmentFilesScanned: false,
      privateKeyFilesScanned: false,
      repositoryModulesExecuted: false,
      automaticTemplateRepairAvailable: true,
      backupBeforeModification: true,
    },

    limits: {
      maxFiles: options.maxFiles ?? DEFAULT_MAX_FILES,
      maxFileBytes:
        options.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES,
      maxTotalBytes:
        options.maxTotalBytes ?? DEFAULT_MAX_TOTAL_BYTES,
    },

    scannedSourceFiles: source.scannedFiles,
    discoveredSourceFiles: source.discoveredFiles,
    scannedBytes: source.totalBytes,

    skippedSourceFiles: source.skippedFiles,
    scanIssues: source.issues,
    scanTruncated: source.truncated,
    incomplete,

    template: {
      found: template.found,
      readable: template.readable,
      placeholders: template.placeholders,
      invalidLines: template.invalidLines,
    },

    schema: {
      found: schema.found,
      readable: schema.readable,
      note: schema.note,
    },

    classifications,

    referencedSecretNames,

    summary: {
      sourceVariables: classifications.sourceReferenced.length,

      missingFromTemplate:
        classifications.sourceMissingFromTemplate.length,

      unusedTemplateVariables:
        classifications.templateNotFoundInSource.length,

      missingFromSchema:
        classifications.sourceMissingFromSchema.length,

      unusedSchemaVariables:
        classifications.schemaNotFoundInSource.length,

      suspiciousPlaceholders:
        template.placeholders.length,

      invalidTemplateLines:
        template.invalidLines.length,

      potentiallySensitiveNames:
        referencedSecretNames.length,

      skippedFiles:
        source.skippedFiles.length,

      scanIssues:
        source.issues.length,
    },

    limitations: [
      "Static analysis is heuristic, not a full language parser.",
      "Dynamic environment-variable access may be missed.",
      "Comments and unreachable code may create false positives.",
      "Schema inventory does not prove validation correctness.",
      "Secret-name detection identifies names, not actual secret exposure.",
      "Excluded files are not inspected for content.",
      "An incomplete scan cannot establish repository-wide completeness.",
    ],
  };
}

// =============================================================================
// 14. HUMAN-READABLE REPORT
// =============================================================================

function printSection(title, entries) {
  console.log(`\n${title}`);
  console.log("-".repeat(65));

  if (!entries.length) {
    console.log("None detected.");
    return;
  }

  for (const entry of entries) {
    console.log(`  - ${entry}`);
  }
}

function printReport(report) {
  console.log("\n");
  console.log("============================================================");
  console.log(" MEDORBITS ENVIRONMENT CONFIGURATION AUDIT");
  console.log("============================================================");

  console.log(`Version: ${report.version}`);
  console.log(`Root: ${report.root}`);
  console.log(`Generated: ${report.generatedAt}`);

  console.log("\nSCAN STATUS");
  console.log(`Discovered: ${report.discoveredSourceFiles}`);
  console.log(`Scanned: ${report.scannedSourceFiles}`);
  console.log(`Skipped: ${report.skippedSourceFiles.length}`);
  console.log(`Incomplete: ${report.incomplete}`);

  console.log("\nSUMMARY");

  for (const [key, value] of Object.entries(report.summary)) {
    console.log(`  ${key}: ${value}`);
  }

  const categories = report.classifications;

  printSection(
    "Source environment variables",
    categories.sourceReferenced,
  );

  printSection(
    "Missing from .env.example",
    categories.sourceMissingFromTemplate,
  );

  printSection(
    "Unused template variables",
    categories.templateNotFoundInSource,
  );

  printSection(
    "Missing from config/env.schema.js inventory",
    categories.sourceMissingFromSchema,
  );

  printSection(
    "Unused schema entries",
    categories.schemaNotFoundInSource,
  );

  printSection(
    "Potentially sensitive variable names",
    report.referencedSecretNames,
  );

  printSection(
    "Skipped source files",
    report.skippedSourceFiles,
  );

  printSection(
    "Scan issues",
    report.scanIssues.map(
      (item) => `${item.path}: ${item.reason}`,
    ),
  );

  console.log("\nSECURITY");
  console.log("  Actual environment values: Never printed.");
  console.log("  Production environment files: Excluded.");
  console.log("  Private keys and certificates: Excluded.");
  console.log("  Repository modules: Never executed.");
  console.log("  Configuration repairs: Explicit opt-in.");

  console.log("\n============================================================");
}

// =============================================================================
// 15. REPORT WRITER
// =============================================================================

function writeJsonReport(root, report, relativePath) {
  const target = resolveSafePath(root, relativePath);

  writeAtomic(
    root,
    target,
    `${JSON.stringify(report, null, 2)}\n`,
  );

  return path.relative(root, target);
}

function writeInventory(root, report, relativePath) {
  const inventory = buildInventory(report);

  const target = resolveSafePath(root, relativePath);

  writeAtomic(
    root,
    target,
    `${JSON.stringify(inventory, null, 2)}\n`,
  );

  return {
    path: path.relative(root, target),
    count: inventory.counts.total,
  };
}

// =============================================================================
// 16. STRICT MODE
// =============================================================================

function hasStrictDiscrepancies(report) {
  const categories = report.classifications;

  return (
    !report.template.found ||
    !report.template.readable ||
    !report.schema.found ||
    !report.schema.readable ||
    categories.sourceMissingFromTemplate.length > 0 ||
    categories.sourceMissingFromSchema.length > 0 ||
    report.template.placeholders.length > 0 ||
    report.template.invalidLines.length > 0 ||
    report.skippedSourceFiles.length > 0 ||
    report.scanIssues.length > 0 ||
    report.incomplete
  );
}

// =============================================================================
// 17. CLI ARGUMENTS
// =============================================================================

function parsePositiveInteger(value, option) {
  if (!/^[1-9][0-9]*$/.test(value)) {
    throw new Error(`${option} requires a positive integer.`);
  }

  const number = Number(value);

  if (!Number.isSafeInteger(number)) {
    throw new Error(`${option} exceeds safe integer limits.`);
  }

  return number;
}

function parseArgs(args) {
  const options = {
    root: DEFAULT_ROOT,

    strict: false,
    json: false,
    help: false,
    version: false,

    apply: false,

    writeReport: null,
    writeInventory: null,

    maxFiles: DEFAULT_MAX_FILES,
    maxFileBytes: DEFAULT_MAX_FILE_BYTES,
    maxTotalBytes: DEFAULT_MAX_TOTAL_BYTES,
  };

  const valueOptions = new Map([
    ["--root", "root"],
    ["--max-files", "maxFiles"],
    ["--max-file-bytes", "maxFileBytes"],
    ["--max-total-bytes", "maxTotalBytes"],
    ["--write-report", "writeReport"],
    ["--write-inventory", "writeInventory"],
  ]);

  for (let i = 0; i < args.length; i += 1) {
    const argument = args[i];

    if (valueOptions.has(argument)) {
      const key = valueOptions.get(argument);
      const value = args[++i];

      if (!value || value.startsWith("--")) {
        throw new Error(`${argument} requires a value.`);
      }

      if (key.startsWith("max")) {
        options[key] = parsePositiveInteger(value, argument);
      } else if (key === "root") {
        options.root = path.resolve(value);
      } else {
        options[key] = value;
      }

      continue;
    }

    switch (argument) {
      case "--strict":
        options.strict = true;
        break;

      case "--json":
        options.json = true;
        break;

      case "--apply":
        options.apply = true;
        break;

      case "--help":
      case "-h":
        options.help = true;
        break;

      case "--version":
        options.version = true;
        break;

      default:
        throw new Error(`Unknown option: ${argument}`);
    }
  }

  return options;
}

// =============================================================================
// 18. HELP
// =============================================================================

function printHelp() {
  console.log(`
MEDORBITS ENVIRONMENT CONFIGURATION AUDIT
Version ${VERSION}

USAGE

  node tools/environment/environment-audit.js [options]

AUDIT OPTIONS

  --root <directory>
      Repository root.

  --strict
      Return a failure code when discrepancies exist.

  --json
      Print machine-readable JSON.

  --max-files <number>
      Maximum source files.

  --max-file-bytes <bytes>
      Maximum individual file size.

  --max-total-bytes <bytes>
      Maximum total source scanning size.

WRITE OPTIONS

  --apply
      Repair .env.example by adding missing declarations.
      Existing entries are preserved.

  --write-report <path>
      Write the complete JSON audit report.

  --write-inventory <path>
      Generate a JSON environment-variable inventory.

GENERAL OPTIONS

  --version
      Display tool version.

  --help
      Display this help.

EXAMPLES

  # Standard audit
  node tools/environment/environment-audit.js

  # Strict audit
  node tools/environment/environment-audit.js --strict

  # JSON report
  node tools/environment/environment-audit.js --json

  # Repair missing template entries
  node tools/environment/environment-audit.js --apply

  # Repair and generate report
  node tools/environment/environment-audit.js \\
    --apply --write-report reports/environment-audit.json

  # Generate configuration inventory
  node tools/environment/environment-audit.js \\
    --write-inventory reports/environment-inventory.json

  # Full CI audit
  node tools/environment/environment-audit.js \\
    --strict --json

EXIT CODES

  0  Successful audit.
  1  Strict-mode discrepancies.
  2  Invalid arguments or incomplete audit.
  3  Configuration repair or report-writing failure.

SECURITY

  Actual .env values are never printed.
  Production environment files are excluded.
  Private keys and certificates are excluded.
  All write operations are explicitly requested.
  Existing files are backed up before modification.
`);
}

// =============================================================================
// 19. MAIN EXECUTION
// =============================================================================

function run() {
  let options;

  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    logger.error(error.message);
    process.exitCode = 2;
    return;
  }

  if (options.help) {
    printHelp();
    return;
  }

  if (options.version) {
    console.log(`${VERSION}`);
    return;
  }

  let root;

  try {
    root = assertSafeRoot(options.root);
  } catch (error) {
    logger.error(error.message);
    process.exitCode = 2;
    return;
  }

  try {
    logger.info("Starting environment configuration audit.");

    const report = buildReport(root, options);

    let repair = null;
    let reportPath = null;
    let inventoryResult = null;

    // Repair is explicitly enabled by --apply.

    if (options.apply) {
      repair = repairEnvironmentTemplate(
        root,
        report,
        { apply: true },
      );

      if (repair.applied) {
        logger.success(repair.message);

        // Rebuild the report after modifications.
        const updatedReport = buildReport(root, options);

        Object.assign(report, updatedReport);
      } else {
        logger.info(repair.message);
      }
    }

    if (options.writeReport) {
      reportPath = writeJsonReport(
        root,
        report,
        options.writeReport,
      );
    }

    if (options.writeInventory) {
      inventoryResult = writeInventory(
        root,
        report,
        options.writeInventory,
      );
    }

    if (options.json) {
      console.log(JSON.stringify({
        ...report,
        repair,
        reportWritten: reportPath,
        inventoryWritten: inventoryResult,
      }, null, 2));
    } else {
      printReport(report);

      if (repair) {
        console.log("\nREPAIR");
        console.log(`Applied: ${repair.applied}`);
        console.log(`Changes: ${repair.changes.length}`);

        for (const name of repair.changes) {
          console.log(`  + ${name}`);
        }
      }

      if (reportPath) {
        logger.success(`Report written: ${reportPath}`);
      }

      if (inventoryResult) {
        logger.success(
          `Inventory written: ${inventoryResult.path}`,
        );
      }
    }

    if (options.strict && hasStrictDiscrepancies(report)) {
      logger.error("Strict audit detected discrepancies.");
      process.exitCode = 1;
      return;
    }

    if (report.incomplete) {
      logger.warning("Audit incomplete. Inspect scan issues.");
      process.exitCode = 2;
      return;
    }

    logger.success("Environment configuration audit completed.");
  } catch (error) {
    logger.error(error.message || "Unexpected audit failure.");
    process.exitCode = 3;
  }
}

// =============================================================================
// 20. PUBLIC API
// =============================================================================

export {
  VERSION,
  assertSafeRoot,
  resolveSafePath,
  readFileSafe,
  writeAtomic,
  createBackup,
  discoverSourceFiles,
  findEnvironmentReferences,
  scanSource,
  readEnvironmentTemplate,
  readSchemaNames,
  classifyVariables,
  repairEnvironmentTemplate,
  buildInventory,
  buildReport,
  writeJsonReport,
  writeInventory,
  hasStrictDiscrepancies,
  parseArgs,
};

// =============================================================================
// 21. DIRECT EXECUTION
// =============================================================================

const invokedPath = process.argv[1]
  ? path.resolve(process.argv[1])
  : null;

if (
  invokedPath &&
  pathToFileURL(invokedPath).href === import.meta.url
) {
  run();
}
