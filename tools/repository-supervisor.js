#!/usr/bin/env node

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * REPOSITORY AUTONOMOUS SUPERVISOR
 * =============================================================================
 *
 * File        : tools/repository-supervisor.js
 * Version     : 1.1.0
 * Runtime     : Node.js >= 22
 * Module      : ES Modules
 *
 * PURPOSE
 * -----------------------------------------------------------------------------
 * 1. Continuously monitor repository files and directories.
 * 2. Detect creation, modification, deletion and renaming.
 * 3. Validate supported source and configuration formats.
 * 4. Apply narrowly scoped automatic repairs.
 * 5. Back up every file before modifying it.
 * 6. Roll back repairs that fail local verification.
 * 7. Maintain an auditable, read-only security exception registry.
 * 8. Execute configured repository validation workflows.
 * 9. Continue monitoring after validation failures.
 * 10. Keep publishing separate from ordinary repository modifications.
 *
 * SECURITY
 * -----------------------------------------------------------------------------
 * - No automatic security-control bypass.
 * - No automatic permission escalation.
 * - No automatic secret modification.
 * - No automatic dependency installation.
 * - No arbitrary shell execution.
 * - No automatic publishing from the local supervisor.
 * - No repair of symbolic links.
 * - No writing outside the repository.
 *
 * AUTOMATIC REPAIRS
 * -----------------------------------------------------------------------------
 * - Valid JSON formatting.
 * - Final newline normalization for supported text files.
 * - Backup before every write.
 * - Local verification after every repair.
 * - Rollback when local verification fails.
 *
 * =============================================================================
 */

import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

/* =============================================================================
   01. APPLICATION IDENTITY
============================================================================= */

const VERSION = "1.1.0";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");

const CONFIG_PATH = path.join(
  ROOT,
  "tools",
  "repository-supervisor.config.json"
);

const STATE_DIR = path.join(
  ROOT,
  ".medorbits-supervisor"
);

const LOG_DIR = path.join(STATE_DIR, "logs");
const BACKUP_DIR = path.join(STATE_DIR, "backups");

const LOG_FILE = path.join(
  LOG_DIR,
  "supervisor.log"
);

const AUDIT_FILE = path.join(
  STATE_DIR,
  "audit.jsonl"
);

/* =============================================================================
   02. DEFAULT CONFIGURATION
============================================================================= */

const DEFAULTS = {
  pollIntervalMs: 3000,
  debounceMs: 1200,

  maxFiles: 100000,
  maxFileBytes: 5 * 1024 * 1024,

  commandTimeoutMs: 180000,
  maxOutputBytes: 1024 * 1024,

  ignoredDirectories: [
    ".git",
    "node_modules",
    ".next",
    ".nuxt",
    ".output",
    "dist",
    "build",
    "coverage",
    ".cache",
    ".turbo",
    ".venv",
    "venv",
    "__pycache__",
    ".medorbits-supervisor"
  ],

  ignoredFiles: [
    ".env",
    ".env.local",
    ".env.production",
    ".env.development",
    "deployment/.env"
  ],

  ignoredExtensions: [
    ".png",
    ".jpg",
    ".jpeg",
    ".gif",
    ".webp",
    ".ico",
    ".pdf",
    ".zip",
    ".gz",
    ".mp4",
    ".mov",
    ".woff",
    ".woff2",
    ".ttf",
    ".otf",
    ".eot",
    ".sqlite",
    ".db"
  ],

  /*
   * Files eligible for deterministic text repairs.
   *
   * Monitoring is broader than this list.
   * A file can be monitored without being automatically rewritten.
   */
  repairExtensions: [
    ".json",
    ".jsonc",
    ".schema",
    ".js",
    ".mjs",
    ".cjs",
    ".jsx",
    ".ts",
    ".tsx",
    ".css",
    ".scss",
    ".sass",
    ".less",
    ".html",
    ".htm",
    ".txt",
    ".md",
    ".mdx",
    ".xml",
    ".svg",
    ".yml",
    ".yaml",
    ".toml",
    ".sql",
    ".sh",
    ".bash",
    ".py",
    ".env.example"
  ],

  /*
   * JSON is parsed and reformatted only when valid.
   * JSONC is monitored but not passed through JSON.parse.
   */
  repairs: {
    enabled: true,
    jsonCanonicalization: true,
    ensureFinalNewline: true,
    maxRepairsPerCycle: 100
  },

  security: {
    exceptionsFile: "tools/security-exceptions.json",
    requireExpiry: true,
    maxExceptionDays: 90
  },

  /*
   * Commands must be explicitly configured.
   * No automatic discovery or execution of arbitrary scripts.
   */
  validationCommands: [
    {
      name: "repository-validation",
      command: "node",
      args: [
        "tools/validate-repository.js",
        "--strict"
      ],
      enabled: true
    },
    {
      name: "lockfile-validation",
      command: "node",
      args: [
        "tools/validate-lockfiles.js",
        "--strict"
      ],
      enabled: true
    }
  ],

  /*
   * Optional validation commands.
   * Add these only when the corresponding tools exist.
   */
  fileValidators: {
    javascriptSyntax: true,
    jsonSyntax: true
  }
};

/* =============================================================================
   03. FILE FORMAT REGISTRY
============================================================================= */

const FORMAT_REGISTRY = {
  json: {
    extensions: [".json"],
    description: "JSON documents and JSON schemas",
    builtInValidation: true,
    automaticFormatting: true
  },

  javascript: {
    extensions: [".js", ".mjs", ".cjs"],
    description: "JavaScript source files",
    builtInValidation: true,
    automaticFormatting: false
  },

  typescript: {
    extensions: [".ts", ".tsx"],
    description: "TypeScript and TSX source files",
    builtInValidation: false,
    automaticFormatting: false
  },

  jsx: {
    extensions: [".jsx"],
    description: "JSX source files",
    builtInValidation: false,
    automaticFormatting: false
  },

  css: {
    extensions: [".css", ".scss", ".sass", ".less"],
    description: "Stylesheets",
    builtInValidation: false,
    automaticFormatting: false
  },

  html: {
    extensions: [".html", ".htm"],
    description: "HTML documents",
    builtInValidation: false,
    automaticFormatting: false
  },

  text: {
    extensions: [".txt", ".md", ".mdx"],
    description: "Text and Markdown documents",
    builtInValidation: true,
    automaticFormatting: true
  },

  yaml: {
    extensions: [".yaml", ".yml"],
    description: "YAML configuration",
    builtInValidation: false,
    automaticFormatting: false
  },

  xml: {
    extensions: [".xml", ".svg"],
    description: "XML and SVG documents",
    builtInValidation: false,
    automaticFormatting: false
  },

  toml: {
    extensions: [".toml"],
    description: "TOML configuration",
    builtInValidation: false,
    automaticFormatting: false
  },

  sql: {
    extensions: [".sql"],
    description: "Database scripts",
    builtInValidation: false,
    automaticFormatting: false
  },

  python: {
    extensions: [".py"],
    description: "Python source files",
    builtInValidation: false,
    automaticFormatting: false
  },

  shell: {
    extensions: [".sh", ".bash"],
    description: "Shell scripts",
    builtInValidation: false,
    automaticFormatting: false
  }
};

/* =============================================================================
   04. TIME AND HASH UTILITIES
============================================================================= */

function timestamp() {
  return new Date().toISOString();
}

function sha256(data) {
  return crypto
    .createHash("sha256")
    .update(data)
    .digest("hex");
}

function randomToken() {
  return crypto.randomBytes(8).toString("hex");
}

/* =============================================================================
   05. DIRECTORY INITIALIZATION
============================================================================= */

function initializeDirectories() {
  for (const directory of [
    STATE_DIR,
    LOG_DIR,
    BACKUP_DIR
  ]) {
    fs.mkdirSync(directory, {
      recursive: true,
      mode: 0o700
    });
  }
}

/* =============================================================================
   06. LOGGING
============================================================================= */

function log(level, message, details = undefined) {
  initializeDirectories();

  const line = [
    timestamp(),
    level.toUpperCase(),
    message,
    details ? JSON.stringify(details) : ""
  ].filter(Boolean).join(" ");

  process.stdout.write(line + "\n");

  try {
    fs.appendFileSync(
      LOG_FILE,
      line + "\n",
      { mode: 0o600 }
    );

    const stat = fs.statSync(LOG_FILE);

    if (stat.size > 5 * 1024 * 1024) {
      const rotated = `${LOG_FILE}.${Date.now()}`;

      fs.renameSync(LOG_FILE, rotated);

      const previous = fs.readdirSync(LOG_DIR)
        .filter(name => name.startsWith("supervisor.log."))
        .sort();

      for (const name of previous.slice(0, -3)) {
        fs.rmSync(
          path.join(LOG_DIR, name),
          { force: true }
        );
      }
    }
  } catch (error) {
    process.stderr.write(
      `[Supervisor logging warning] ${error.message}\n`
    );
  }
}

/* =============================================================================
   07. APPEND-ONLY AUDIT RECORDS
============================================================================= */

function audit(event, data = {}) {
  initializeDirectories();

  const record = {
    timestamp: timestamp(),
    event,
    version: VERSION,
    ...data
  };

  fs.appendFileSync(
    AUDIT_FILE,
    JSON.stringify(record) + "\n",
    { mode: 0o600 }
  );
}

/* =============================================================================
   08. CONFIGURATION MANAGEMENT
============================================================================= */

function deepMerge(base, override) {
  const result = { ...base };

  for (const [key, value] of Object.entries(override || {})) {
    if (
      value &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      base[key] &&
      typeof base[key] === "object" &&
      !Array.isArray(base[key])
    ) {
      result[key] = deepMerge(base[key], value);
    } else {
      result[key] = value;
    }
  }

  return result;
}

function loadConfig() {
  if (!fs.existsSync(CONFIG_PATH)) {
    fs.writeFileSync(
      CONFIG_PATH,
      JSON.stringify(DEFAULTS, null, 2) + "\n",
      {
        flag: "wx",
        mode: 0o600
      }
    );

    log("info", "Created default supervisor configuration");
  }

  const stat = fs.lstatSync(CONFIG_PATH);

  if (!stat.isFile() || stat.isSymbolicLink()) {
    throw new Error("Supervisor configuration must be a regular file");
  }

  const user = JSON.parse(
    fs.readFileSync(CONFIG_PATH, "utf8")
  );

  const config = deepMerge(DEFAULTS, user);

  if (!Array.isArray(config.validationCommands)) {
    throw new Error("validationCommands must be an array");
  }

  if (!Array.isArray(config.repairExtensions)) {
    throw new Error("repairExtensions must be an array");
  }

  return config;
}

/* =============================================================================
   09. PATH SECURITY
============================================================================= */

function isInsideRepository(target) {
  const relative = path.relative(ROOT, target);

  return (
    relative === "" ||
    (
      !relative.startsWith("..") &&
      !path.isAbsolute(relative)
    )
  );
}

function resolveRepositoryPath(relativePath) {
  const target = path.resolve(ROOT, relativePath);

  if (!isInsideRepository(target)) {
    throw new Error(
      `Path outside repository rejected: ${relativePath}`
    );
  }

  return target;
}

function isIgnored(relativePath, config) {
  const normalized = relativePath
    .split(path.sep)
    .join("/");

  if (config.ignoredFiles.includes(normalized)) {
    return true;
  }

  const segments = normalized.split("/");

  if (segments.some(segment =>
    config.ignoredDirectories.includes(segment)
  )) {
    return true;
  }

  const extension = path.extname(normalized).toLowerCase();

  if (config.ignoredExtensions.includes(extension)) {
    return true;
  }

  if (/(^|\/)\.env(\.|$)/i.test(normalized)) {
    return true;
  }

  if (
    /(^|\/)(id_rsa|id_ed25519|.*\.pem|.*\.key)$/i.test(normalized)
  ) {
    return true;
  }

  return false;
}

/* =============================================================================
   10. REPOSITORY SNAPSHOT
============================================================================= */

function createSnapshot(config) {
  const files = new Map();
  let count = 0;

  function walk(directory) {
    let entries;

    try {
      entries = fs.readdirSync(directory, {
        withFileTypes: true
      });
    } catch (error) {
      log("warn", "Directory scan unavailable", {
        directory,
        error: error.message
      });

      return;
    }

    for (const entry of entries) {
      const absolute = path.join(directory, entry.name);
      const relative = path.relative(ROOT, absolute);

      if (!isInsideRepository(absolute)) {
        continue;
      }

      if (isIgnored(relative, config)) {
        continue;
      }

      if (entry.isSymbolicLink()) {
        continue;
      }

      if (entry.isDirectory()) {
        walk(absolute);
        continue;
      }

      if (!entry.isFile()) {
        continue;
      }

      count++;

      if (count > config.maxFiles) {
        throw new Error(
          `Maximum repository file count exceeded: ${config.maxFiles}`
        );
      }

      try {
        const stat = fs.statSync(absolute);

        files.set(
          relative,
          [
            stat.size,
            stat.mtimeMs,
            stat.ino,
            stat.mode
          ].join(":")
        );
      } catch {
        // Files may disappear during atomic editor saves.
      }
    }
  }

  walk(ROOT);

  return files;
}

/* =============================================================================
   11. CHANGE DETECTION
============================================================================= */

function compareSnapshots(previous, current) {
  const changes = [];

  for (const [file, signature] of current.entries()) {
    if (!previous.has(file)) {
      changes.push({
        path: file,
        type: "created"
      });
    } else if (previous.get(file) !== signature) {
      changes.push({
        path: file,
        type: "modified"
      });
    }
  }

  for (const file of previous.keys()) {
    if (!current.has(file)) {
      changes.push({
        path: file,
        type: "deleted"
      });
    }
  }

  return changes;
}

/* =============================================================================
   12. SAFE FILE READING
============================================================================= */

function readRegularFile(relativePath, maxBytes) {
  const target = resolveRepositoryPath(relativePath);

  const stat = fs.lstatSync(target);

  if (!stat.isFile() || stat.isSymbolicLink()) {
    throw new Error("Only regular files can be processed");
  }

  if (stat.size > maxBytes) {
    throw new Error("File exceeds configured processing limit");
  }

  const content = fs.readFileSync(target);

  if (content.length !== stat.size) {
    throw new Error("File changed while being read");
  }

  return {
    target,
    content,
    stat
  };
}

/* =============================================================================
   13. BACKUP MANAGEMENT
============================================================================= */

function createBackup(relativePath, original) {
  initializeDirectories();

  const safeName = relativePath.replace(
    /[^a-zA-Z0-9._-]/g,
    "_"
  );

  const filename = [
    Date.now(),
    randomToken(),
    safeName,
    "bak"
  ].join(".");

  const destination = path.join(
    BACKUP_DIR,
    filename
  );

  fs.writeFileSync(
    destination,
    original,
    {
      flag: "wx",
      mode: 0o600
    }
  );

  audit("backup-created", {
    file: relativePath,
    backup: path.relative(ROOT, destination),
    sha256: sha256(original)
  });

  return destination;
}

/* =============================================================================
   14. ATOMIC FILE WRITING
============================================================================= */

function atomicWrite(relativePath, content, originalStat) {
  const target = resolveRepositoryPath(relativePath);

  const currentStat = fs.lstatSync(target);

  if (
    !currentStat.isFile() ||
    currentStat.isSymbolicLink()
  ) {
    throw new Error("Refusing to replace non-regular file");
  }

  const temporary = path.join(
    path.dirname(target),
    `.${path.basename(target)}.${randomToken()}.tmp`
  );

  try {
    fs.writeFileSync(
      temporary,
      content,
      {
        flag: "wx",
        mode: originalStat.mode & 0o777
      }
    );

    fs.renameSync(temporary, target);
  } catch (error) {
    try {
      fs.rmSync(temporary, { force: true });
    } catch {
      // Preserve original error.
    }

    throw error;
  }
}

/* =============================================================================
   15. LOCAL FILE VALIDATION
============================================================================= */

function validateJsonFile(content) {
  try {
    JSON.parse(content.toString("utf8"));

    return {
      valid: true,
      reason: null
    };
  } catch (error) {
    return {
      valid: false,
      reason: error.message
    };
  }
}

function validateJavaScriptFile(relativePath) {
  const extension = path.extname(relativePath).toLowerCase();

  if (![".js", ".mjs", ".cjs"].includes(extension)) {
    return true;
  }

  return new Promise(resolve => {
    const child = spawn(
      process.execPath,
      ["--check", resolveRepositoryPath(relativePath)],
      {
        cwd: ROOT,
        shell: false,
        windowsHide: true,
        stdio: ["ignore", "ignore", "pipe"]
      }
    );

    let errorOutput = "";

    child.stderr.on("data", chunk => {
      errorOutput += chunk.toString("utf8");
    });

    child.on("error", () => resolve(false));

    child.on("close", code => {
      if (code !== 0) {
        log("warn", "JavaScript syntax validation failed", {
          file: relativePath,
          output: errorOutput.slice(0, 3000)
        });
      }

      resolve(code === 0);
    });
  });
}

/* =============================================================================
   16. FILE FORMAT IDENTIFICATION
============================================================================= */

function identifyFormat(relativePath) {
  const extension = path.extname(relativePath).toLowerCase();

  for (const [name, definition] of Object.entries(FORMAT_REGISTRY)) {
    if (definition.extensions.includes(extension)) {
      return {
        name,
        extension,
        ...definition
      };
    }
  }

  if (relativePath.endsWith(".schema.json")) {
    return {
      name: "json-schema",
      extension: ".json",
      description: "JSON Schema document",
      builtInValidation: true,
      automaticFormatting: true
    };
  }

  return {
    name: "other",
    extension,
    description: "Other repository file",
    builtInValidation: false,
    automaticFormatting: false
  };
}

/* =============================================================================
   17. AUTOMATIC REPAIR ENGINE
============================================================================= */

async function repairFile(relativePath, config) {
  if (!config.repairs.enabled) {
    return {
      repaired: false,
      reason: "repairs-disabled"
    };
  }

  const format = identifyFormat(relativePath);

  if (!config.repairExtensions.includes(format.extension)) {
    return {
      repaired: false,
      reason: "extension-not-allowlisted"
    };
  }

  let file;

  try {
    file = readRegularFile(
      relativePath,
      config.maxFileBytes
    );
  } catch (error) {
    return {
      repaired: false,
      reason: error.message
    };
  }

  const original = file.content;
  const text = original.toString("utf8");

  /*
   * Do not rewrite binary or invalid UTF-8 data.
   */
  if (
    text.includes("\u0000") ||
    text.includes("\uFFFD")
  ) {
    return {
      repaired: false,
      reason: "binary-or-invalid-utf8"
    };
  }

  let next = Buffer.from(original);
  const reasons = [];

  /*
   * JSON and JSON Schema formatting.
   *
   * Invalid JSON is never rewritten.
   * JSONC and other non-JSON formats are not passed to JSON.parse.
   */
  if (
    format.extension === ".json" &&
    config.repairs.jsonCanonicalization
  ) {
    const validation = validateJsonFile(original);

    if (!validation.valid) {
      return {
        repaired: false,
        reason: "invalid-json",
        detail: validation.reason
      };
    }

    const formatted =
      JSON.stringify(JSON.parse(text), null, 2) + "\n";

    if (formatted !== text) {
      next = Buffer.from(formatted);
      reasons.push("json-format-normalization");
    }
  }

  /*
   * Final newline normalization.
   *
   * Does not rewrite empty files.
   * Does not change file contents other than appending LF.
   */
  if (
    config.repairs.ensureFinalNewline &&
    next.length > 0 &&
    next[next.length - 1] !== 0x0a
  ) {
    next = Buffer.concat([
      next,
      Buffer.from("\n")
    ]);

    reasons.push("final-newline");
  }

  if (reasons.length === 0 || next.equals(original)) {
    return {
      repaired: false,
      reason: "no-repair-required"
    };
  }

  let backup;

  try {
    backup = createBackup(relativePath, original);

    atomicWrite(
      relativePath,
      next,
      file.stat
    );

    /*
     * Verify the result locally.
     */
    let valid = true;

    if (format.extension === ".json") {
      valid = validateJsonFile(next).valid;
    }

    if (
      valid &&
      [".js", ".mjs", ".cjs"].includes(format.extension)
    ) {
      valid = await validateJavaScriptFile(relativePath);
    }

    if (!valid) {
      const backupContent = fs.readFileSync(backup);

      const latest = fs.lstatSync(file.target);

      atomicWrite(
        relativePath,
        backupContent,
        latest
      );

      audit("repair-rolled-back", {
        file: relativePath,
        reasons,
        backup: path.relative(ROOT, backup)
      });

      return {
        repaired: false,
        rolledBack: true,
        reason: "post-repair-validation-failed"
      };
    }

    audit("automatic-repair", {
      file: relativePath,
      reasons,
      before: sha256(original),
      after: sha256(next),
      backup: path.relative(ROOT, backup)
    });

    log("info", "Automatic repair completed", {
      file: relativePath,
      reasons
    });

    return {
      repaired: true,
      reasons
    };
  } catch (error) {
    audit("repair-failed", {
      file: relativePath,
      error: error.message,
      backup: backup
        ? path.relative(ROOT, backup)
        : null
    });

    log("error", "Automatic repair failed", {
      file: relativePath,
      error: error.message
    });

    return {
      repaired: false,
      reason: error.message
    };
  }
}

/* =============================================================================
   18. CHANGE PROCESSING
============================================================================= */

async function processChanges(changes, config) {
  let repairs = 0;

  for (const change of changes) {
    const format = identifyFormat(change.path);

    audit("file-change-detected", {
      file: change.path,
      changeType: change.type,
      format: format.name
    });

    if (
      !["created", "modified"].includes(change.type)
    ) {
      continue;
    }

    if (repairs >= config.repairs.maxRepairsPerCycle) {
      log("warn", "Repair cycle limit reached");
      break;
    }

    const result = await repairFile(
      change.path,
      config
    );

    if (result.repaired) {
      repairs++;
    }
  }

  return repairs;
}

/* =============================================================================
   19. READ-ONLY SECURITY EXCEPTION REGISTRY
============================================================================= */

function reviewSecurityExceptions(config) {
  const registry = path.resolve(
    ROOT,
    config.security.exceptionsFile
  );

  if (!isInsideRepository(registry)) {
    throw new Error("Security registry outside repository");
  }

  if (!fs.existsSync(registry)) {
    return [];
  }

  const stat = fs.lstatSync(registry);

  if (!stat.isFile() || stat.isSymbolicLink()) {
    throw new Error(
      "Security exception registry must be a regular file"
    );
  }

  const parsed = JSON.parse(
    fs.readFileSync(registry, "utf8")
  );

  if (!Array.isArray(parsed.exceptions)) {
    throw new Error(
      "Security registry must contain an exceptions array"
    );
  }

  const ids = new Set();
  const current = Date.now();

  for (const item of parsed.exceptions) {
    if (
      !item.id ||
      !item.reason ||
      !item.owner ||
      !item.expiresAt
    ) {
      throw new Error(
        "Exception requires id, reason, owner and expiresAt"
      );
    }

    if (ids.has(item.id)) {
      throw new Error(
        `Duplicate security exception ID: ${item.id}`
      );
    }

    ids.add(item.id);

    const expiry = Date.parse(item.expiresAt);

    if (!Number.isFinite(expiry) || expiry <= current) {
      throw new Error(
        `Expired or invalid security exception: ${item.id}`
      );
    }

    const days = (expiry - current) / 86400000;

    if (
      config.security.requireExpiry &&
      days > config.security.maxExceptionDays
    ) {
      throw new Error(
        `Security exception exceeds maximum lifetime: ${item.id}`
      );
    }

    if (item.readOnly !== true) {
      throw new Error(
        `Exception must be read-only: ${item.id}`
      );
    }

    if (item.bypassSecurity !== false) {
      throw new Error(
        `Security bypass is prohibited: ${item.id}`
      );
    }
  }

  audit("security-exceptions-reviewed", {
    count: parsed.exceptions.length,
    registry: config.security.exceptionsFile
  });

  log("info", "Security exception registry reviewed", {
    count: parsed.exceptions.length,
    securityControlsBypassed: false
  });

  return parsed.exceptions;
}

/* =============================================================================
   20. EXTERNAL VALIDATOR EXECUTION
============================================================================= */

function executeValidator(spec, config) {
  return new Promise(resolve => {
    if (
      !spec ||
      spec.enabled === false ||
      typeof spec.command !== "string" ||
      !Array.isArray(spec.args)
    ) {
      return resolve({
        name: spec?.name || "invalid-validator",
        code: 2,
        output: "Invalid or disabled validator configuration"
      });
    }

    const started = Date.now();

    const child = spawn(
      spec.command,
      spec.args,
      {
        cwd: ROOT,
        shell: false,
        windowsHide: true,

        env: {
          ...process.env,
          CI: "1",
          MEDORBITS_SUPERVISOR: "1"
        },

        stdio: [
          "ignore",
          "pipe",
          "pipe"
        ]
      }
    );

    let output = "";
    let outputBytes = 0;
    let exited = false;

    function collect(chunk) {
      outputBytes += chunk.length;

      if (outputBytes <= config.maxOutputBytes) {
        output += chunk.toString("utf8");
      }
    }

    child.stdout.on("data", collect);
    child.stderr.on("data", collect);

    const timeout = setTimeout(() => {
      if (!exited) {
        child.kill("SIGTERM");

        setTimeout(() => {
          if (!exited) {
            child.kill("SIGKILL");
          }
        }, 3000).unref();
      }
    }, config.commandTimeoutMs);

    child.on("error", error => {
      exited = true;
      clearTimeout(timeout);

      resolve({
        name: spec.name,
        code: 2,
        durationMs: Date.now() - started,
        output: `${output}\n${error.message}`
      });
    });

    child.on("close", code => {
      exited = true;
      clearTimeout(timeout);

      resolve({
        name: spec.name,
        code: code ?? 2,
        durationMs: Date.now() - started,
        output:
          output +
          (
            outputBytes > config.maxOutputBytes
              ? "\n[Output truncated]"
              : ""
          )
      });
    });
  });
}

/* =============================================================================
   21. VALIDATION PIPELINE
============================================================================= */

async function runValidationPipeline(config) {
  log("info", "Validation pipeline started");

  reviewSecurityExceptions(config);

  const results = [];

  for (const spec of config.validationCommands) {
    if (spec.enabled === false) {
      continue;
    }

    if (
      spec.command === "bash" &&
      process.platform === "win32"
    ) {
      results.push({
        name: spec.name,
        code: 2,
        output: "Bash is unavailable on this Windows host"
      });

      continue;
    }

    const result = await executeValidator(
      spec,
      config
    );

    results.push(result);

    log(
      result.code === 0 ? "info" : "error",
      `Validator ${result.name}: ${result.code === 0 ? "PASSED" : "FAILED"}`,
      {
        code: result.code,
        durationMs: result.durationMs
      }
    );

    audit("validator-result", {
      name: result.name,
      code: result.code,
      durationMs: result.durationMs
    });
  }

  const passed = results.every(
    result => result.code === 0
  );

  audit("validation-pipeline-completed", {
    passed,
    results: results.map(result => ({
      name: result.name,
      code: result.code,
      durationMs: result.durationMs
    }))
  });

  log(
    passed ? "info" : "error",
    `Validation pipeline ${passed ? "PASSED" : "FAILED"}`
  );

  return passed;
}

/* =============================================================================
   22. COMMAND-LINE ARGUMENTS
============================================================================= */

function parseArguments(argv) {
  const options = {
    once: false,
    interval: null,
    debounce: null
  };

  for (let index = 0; index < argv.length; index++) {
    const argument = argv[index];

    if (argument === "--once") {
      options.once = true;
    } else if (argument === "--help" || argument === "-h") {
      options.help = true;
    } else if (argument === "--version") {
      options.version = true;
    } else if (argument === "--interval") {
      options.interval = Number(argv[++index]);
    } else if (argument === "--debounce") {
      options.debounce = Number(argv[++index]);
    } else {
      throw new Error(
        `Unknown argument: ${argument}`
      );
    }
  }

  return options;
}

/* =============================================================================
   23. CONFIGURATION VALIDATION
============================================================================= */

function validateConfiguration(config) {
  const integerSettings = [
    "pollIntervalMs",
    "debounceMs",
    "maxFiles",
    "maxFileBytes",
    "commandTimeoutMs",
    "maxOutputBytes"
  ];

  for (const setting of integerSettings) {
    if (
      !Number.isSafeInteger(config[setting]) ||
      config[setting] < 1
    ) {
      throw new Error(
        `Invalid configuration value: ${setting}`
      );
    }
  }

  if (config.pollIntervalMs < 250) {
    throw new Error(
      "pollIntervalMs cannot be below 250ms"
    );
  }

  if (
    !Number.isSafeInteger(config.repairs.maxRepairsPerCycle) ||
    config.repairs.maxRepairsPerCycle < 0
  ) {
    throw new Error(
      "Invalid maxRepairsPerCycle"
    );
  }
}

/* =============================================================================
   24. MAIN SUPERVISOR
============================================================================= */

async function main() {
  const options = parseArguments(
    process.argv.slice(2)
  );

  if (options.help) {
    console.log(`
MedOrbits Repository Supervisor v${VERSION}

Usage:
  node tools/repository-supervisor.js
  node tools/repository-supervisor.js --once
  node tools/repository-supervisor.js --interval 5000
  node tools/repository-supervisor.js --debounce 1500
  node tools/repository-supervisor.js --version
    `);

    return;
  }

  if (options.version) {
    console.log(VERSION);
    return;
  }

  initializeDirectories();

  const config = loadConfig();

  if (options.interval !== null) {
    config.pollIntervalMs = options.interval;
  }

  if (options.debounce !== null) {
    config.debounceMs = options.debounce;
  }

  validateConfiguration(config);

  let currentSnapshot = createSnapshot(config);

  let running = false;
  let pending = false;
  let stopping = false;

  let debounceTimer;
  let pollingTimer;

  /* ---------------------------------------------------------------------------
     SCHEDULE VALIDATION
  --------------------------------------------------------------------------- */

  function scheduleValidation(reason) {
    pending = true;

    clearTimeout(debounceTimer);

    debounceTimer = setTimeout(async () => {
      if (running || stopping) {
        return;
      }

      running = true;
      pending = false;

      try {
        await runValidationPipeline(config);

        currentSnapshot = createSnapshot(config);
      } catch (error) {
        log("error", "Validation cycle encountered an error", {
          error: error.message
        });

        audit("supervisor-validation-error", {
          error: error.message
        });
      } finally {
        running = false;

        if (pending && !stopping) {
          scheduleValidation("queued-change");
        }
      }
    }, config.debounceMs);

    log("info", "Validation scheduled", { reason });
  }

  /* ---------------------------------------------------------------------------
     GRACEFUL SHUTDOWN
  --------------------------------------------------------------------------- */

  function shutdown(signal) {
    if (stopping) {
      return;
    }

    stopping = true;

    clearInterval(pollingTimer);
    clearTimeout(debounceTimer);

    audit("supervisor-stopped", {
      signal
    });

    log("info", "Supervisor stopped", { signal });
  }

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));

  /* ---------------------------------------------------------------------------
     INITIALIZATION
  --------------------------------------------------------------------------- */

  log(
    "info",
    `MedOrbits Repository Supervisor v${VERSION} started`,
    {
      root: ROOT,
      platform: os.platform(),
      mode: options.once ? "once" : "continuous",
      monitoredFormats: Object.keys(FORMAT_REGISTRY)
    }
  );

  audit("supervisor-started", {
    pid: process.pid,
    version: VERSION,
    platform: os.platform()
  });

  /* ---------------------------------------------------------------------------
     SINGLE VALIDATION MODE
  --------------------------------------------------------------------------- */

  if (options.once) {
    await runValidationPipeline(config);
    return;
  }

  scheduleValidation("startup");

  /* ---------------------------------------------------------------------------
     CONTINUOUS REPOSITORY MONITORING
  --------------------------------------------------------------------------- */

  pollingTimer = setInterval(async () => {
    if (stopping) {
      return;
    }

    try {
      const nextSnapshot = createSnapshot(config);

      const changes = compareSnapshots(
        currentSnapshot,
        nextSnapshot
      );

      if (changes.length === 0) {
        return;
      }

      currentSnapshot = nextSnapshot;

      log("info", "Repository changes detected", {
        count: changes.length,
        changes: changes.slice(0, 50)
      });

      audit("repository-changes-detected", {
        count: changes.length,
        changes: changes.slice(0, 100)
      });

      /*
       * Do not overlap repair cycles.
       * If a cycle is active, record the pending validation.
       */
      if (!running) {
        await processChanges(changes, config);

        currentSnapshot = createSnapshot(config);
      }

      scheduleValidation("repository-change");

    } catch (error) {
      log("error", "Repository monitoring error", {
        error: error.message
      });

      audit("repository-monitoring-error", {
        error: error.message
      });
    }
  }, config.pollIntervalMs);
}

/* =============================================================================
   25. APPLICATION ENTRY POINT
============================================================================= */

main().catch(error => {
  console.error(
    `[MedOrbits Supervisor] Fatal error: ${error.message}`
  );

  process.exitCode = 2;
});
