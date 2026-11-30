
/**
 * =============================================================================
 * MedOrbits -- Environment Configuration Schema and Audit
 * File: config/env.schema.js
 * Release: 1.1.0
 * Runtime: Node.js >=20, ES Modules
 *
 * PURPOSE
 *   1. Maintain a centralized environment-variable schema.
 *   2. Audit static environment-variable references in application source.
 *   3. Classify variables as verified, unverified, planned, or unused.
 *   4. Validate explicitly verified environment-variable rules.
 *   5. Support production-specific validation requirements.
 *   6. Provide safe audit reporting without exposing environment values.
 *
 * SECURITY
 *   - Never prints environment-variable values.
 *   - Does not load .env files.
 *   - Does not modify process.env.
 *   - Does not connect to databases or external services.
 *   - Does not generate secrets or perform migrations.
 *   - Does not treat variable presence as proof of security implementation.
 *
 * LIMITATIONS
 *   - Source discovery uses static regular expressions, not an AST parser.
 *   - Comments and string literals may produce false-positive references.
 *   - Dynamic property access cannot always be detected.
 *   - A reference does not prove that a feature is implemented.
 * =============================================================================
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = path.resolve(MODULE_DIR, "..");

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
]);

const MAX_SOURCE_FILE_BYTES = 2 * 1024 * 1024;
const MAX_SOURCE_FILES = 20_000;

const CLASSIFICATIONS = new Set([
  "verified",
  "unverified",
  "planned",
]);

const SCHEMA_TYPES = new Set([
  "string",
  "secret",
  "boolean",
  "integer",
  "enum",
  "url",
  "path",
  "origin-list",
]);

const BOOLEAN_VALUES = new Set(["true", "false"]);

/**
 * Environment variable registry.
 *
 * IMPORTANT:
 * No entry is verified by default.
 *
 * A variable must be reviewed against actual application source
 * before changing its classification to "verified".
 */
export const ENV_SCHEMA = Object.freeze({
  NODE_ENV: Object.freeze({
    classification: "unverified",
    type: "enum",
    allowed: ["development", "test", "production"],
    required: false,
    description: "Node.js runtime environment.",
  }),

  PORT: Object.freeze({
    classification: "unverified",
    type: "integer",
    min: 1,
    max: 65535,
    required: false,
    description: "Application listening port.",
  }),

  HOST: Object.freeze({
    classification: "unverified",
    type: "string",
    required: false,
    description: "Application bind address.",
  }),

  APP_URL: Object.freeze({
    classification: "unverified",
    type: "url",
    protocols: ["http:", "https:"],
    required: false,
    description: "Canonical application URL.",
  }),

  API_PREFIX: Object.freeze({
    classification: "unverified",
    type: "path",
    required: false,
    description: "Application API route prefix.",
  }),

  ALLOWED_ORIGINS: Object.freeze({
    classification: "unverified",
    type: "origin-list",
    required: false,
    description: "Potential CORS origin allowlist.",
  }),

  DATABASE_URL: Object.freeze({
    classification: "unverified",
    type: "url",
    protocols: [
      "mysql:",
      "mysql2:",
      "postgres:",
      "postgresql:",
    ],
    required: false,
    secret: true,
    description: "Potential database connection URL.",
  }),

  DB_CLIENT: Object.freeze({
    classification: "unverified",
    type: "enum",
    allowed: [
      "mysql",
      "mysql2",
      "postgres",
      "postgresql",
    ],
    required: false,
    description: "Potential database adapter selector.",
  }),

  DB_HOST: Object.freeze({
    classification: "unverified",
    type: "string",
    required: false,
    description: "Potential database hostname.",
  }),

  DB_PORT: Object.freeze({
    classification: "unverified",
    type: "integer",
    min: 1,
    max: 65535,
    required: false,
    description: "Potential database port.",
  }),

  DB_NAME: Object.freeze({
    classification: "unverified",
    type: "string",
    required: false,
    description: "Potential database name.",
  }),

  DB_USER: Object.freeze({
    classification: "unverified",
    type: "string",
    required: false,
    description: "Potential database username.",
  }),

  DB_PASSWORD: Object.freeze({
    classification: "unverified",
    type: "secret",
    required: false,
    secret: true,
    description: "Potential database password.",
  }),

  SESSION_SECRET: Object.freeze({
    classification: "unverified",
    type: "secret",
    minLength: 32,
    required: false,
    secret: true,
    description: "Potential session-signing secret.",
  }),

  JWT_SECRET: Object.freeze({
    classification: "unverified",
    type: "secret",
    minLength: 32,
    required: false,
    secret: true,
    description: "Potential JWT signing secret.",
  }),

  JWT_REFRESH_SECRET: Object.freeze({
    classification: "unverified",
    type: "secret",
    minLength: 32,
    required: false,
    secret: true,
    description: "Potential refresh-token signing secret.",
  }),

  COOKIE_SECURE: Object.freeze({
    classification: "unverified",
    type: "boolean",
    required: false,
    description: "Potential secure-cookie setting.",
  }),

  TRUST_PROXY_HOPS: Object.freeze({
    classification: "unverified",
    type: "integer",
    min: 0,
    max: 32,
    required: false,
    description: "Potential Express proxy-trust setting.",
  }),

  LOG_LEVEL: Object.freeze({
    classification: "unverified",
    type: "enum",
    allowed: [
      "fatal",
      "error",
      "warn",
      "info",
      "debug",
      "trace",
      "silent",
    ],
    required: false,
    description: "Potential application logging level.",
  }),

  AI_API_KEY: Object.freeze({
    classification: "planned",
    type: "secret",
    required: false,
    secret: true,
    description: "Potential AI provider credential.",
  }),

  SMTP_PASSWORD: Object.freeze({
    classification: "planned",
    type: "secret",
    required: false,
    secret: true,
    description: "Potential SMTP credential.",
  }),

  PAYMENT_SECRET_KEY: Object.freeze({
    classification: "planned",
    type: "secret",
    required: false,
    secret: true,
    description: "Potential payment provider credential.",
  }),

  PAYMENT_WEBHOOK_SECRET: Object.freeze({
    classification: "planned",
    type: "secret",
    required: false,
    secret: true,
    description: "Potential payment webhook signing secret.",
  }),
});

/**
 * Escape a string for use in a regular expression.
 */
function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Validate the repository root.
 */
function resolveRoot(rootDir) {
  const resolved = path.resolve(rootDir);

  let stat;

  try {
    stat = fs.statSync(resolved);
  } catch {
    throw new TypeError(
      "rootDir must identify an existing directory.",
    );
  }

  if (!stat.isDirectory()) {
    throw new TypeError(
      "rootDir must identify an existing directory.",
    );
  }

  return resolved;
}

/**
 * Check whether a directory is excluded.
 */
function isExcludedDirectory(relativePath) {
  return relativePath
    .split(path.sep)
    .some((segment) => EXCLUDED_DIRECTORIES.has(segment));
}

/**
 * Discover application source files.
 *
 * - Hidden files are ignored.
 * - Symlinks are not followed.
 * - Generated directories are excluded.
 * - File count is bounded.
 */
function discoverSourceFiles(rootDir) {
  const files = [];
  const stack = [rootDir];

  while (stack.length > 0) {
    const currentDir = stack.pop();

    let entries;

    try {
      entries = fs.readdirSync(currentDir, {
        withFileTypes: true,
      });
    } catch {
      continue;
    }

    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);
      const relativePath = path.relative(rootDir, fullPath);

      if (entry.isSymbolicLink()) {
        continue;
      }

      if (entry.isDirectory()) {
        if (
          entry.name.startsWith(".") ||
          isExcludedDirectory(relativePath)
        ) {
          continue;
        }

        stack.push(fullPath);
        continue;
      }

      if (!entry.isFile()) {
        continue;
      }

      if (entry.name.startsWith(".")) {
        continue;
      }

      if (!SOURCE_EXTENSIONS.has(path.extname(entry.name))) {
        continue;
      }

      files.push(fullPath);

      if (files.length > MAX_SOURCE_FILES) {
        throw new Error(
          `Source audit exceeded the limit of ${MAX_SOURCE_FILES} files.`,
        );
      }
    }
  }

  return files.sort();
}

/**
 * Extract static references to process.env and import.meta.env.
 *
 * Recognizes:
 *   process.env.PORT
 *   process.env["PORT"]
 *   process.env['PORT']
 *   import.meta.env.VITE_API_URL
 *   import.meta.env["VITE_API_URL"]
 *
 * Also recognizes basic object destructuring:
 *   const { PORT } = process.env;
 *   const { PORT: APP_PORT } = process.env;
 *
 * Dynamic access remains outside the scope of regex scanning.
 */
function findEnvironmentReferences(source) {
  const references = new Set();

  const directPatterns = [
    /\bprocess\s*\.\s*env\s*\.\s*([A-Za-z_][A-Za-z0-9_]*)/g,

    /\bprocess\s*\.\s*env\s*\[\s*["']([A-Za-z_][A-Za-z0-9_]*)["']\s*\]/g,

    /\bimport\s*\.\s*meta\s*\.\s*env\s*\.\s*([A-Za-z_][A-Za-z0-9_]*)/g,

    /\bimport\s*\.\s*meta\s*\.\s*env\s*\[\s*["']([A-Za-z_][A-Za-z0-9_]*)["']\s*\]/g,
  ];

  for (const pattern of directPatterns) {
    for (const match of source.matchAll(pattern)) {
      references.add(match[1]);
    }
  }

  const destructuringPatterns = [
    /\b(?:const|let|var)\s*\{([^}]+)\}\s*=\s*process\s*\.\s*env\b/g,

    /\b(?:const|let|var)\s*\{([^}]+)\}\s*=\s*import\s*\.\s*meta\s*\.\s*env\b/g,
  ];

  for (const pattern of destructuringPatterns) {
    for (const match of source.matchAll(pattern)) {
      const members = match[1].split(",");

      for (const member of members) {
        const normalized = member.trim();

        const keyMatch = normalized.match(
          /^([A-Za-z_][A-Za-z0-9_]*)(?:\s*:\s*[A-Za-z_$][A-Za-z0-9_$]*)?(?:\s*=.*)?$/,
        );

        if (keyMatch) {
          references.add(keyMatch[1]);
        }
      }
    }
  }

  return references;
}

/**
 * Audit source references.
 *
 * Does not read .env files.
 * Does not read process.env.
 * Does not print environment values.
 */
export function auditEnvironmentUsage(options = {}) {
  const rootDir = resolveRoot(
    options.rootDir ?? DEFAULT_ROOT,
  );

  const sourceFiles = discoverSourceFiles(rootDir);

  const usage = new Map();
  const unreadableFiles = [];
  const oversizedFiles = [];

  for (const fullPath of sourceFiles) {
    let stat;

    try {
      stat = fs.statSync(fullPath);
    } catch {
      unreadableFiles.push(
        path.relative(rootDir, fullPath),
      );
      continue;
    }

    if (stat.size > MAX_SOURCE_FILE_BYTES) {
      oversizedFiles.push(
        path.relative(rootDir, fullPath),
      );
      continue;
    }

    let source;

    try {
      source = fs.readFileSync(fullPath, "utf8");
    } catch {
      unreadableFiles.push(
        path.relative(rootDir, fullPath),
      );
      continue;
    }

    const relativePath = path.relative(
      rootDir,
      fullPath,
    );

    const variables = findEnvironmentReferences(source);

    for (const variable of variables) {
      if (!usage.has(variable)) {
        usage.set(variable, []);
      }

      usage.get(variable).push(relativePath);
    }
  }

  const sourceReferenced = [...usage.keys()].sort();

  const schemaKeys = Object.keys(ENV_SCHEMA);

  const schemaReferenced = schemaKeys
    .filter((key) => usage.has(key))
    .sort();

  const schemaUnreferenced = schemaKeys
    .filter((key) => !usage.has(key))
    .sort();

  const sourceUndocumented = sourceReferenced
    .filter((key) => !Object.hasOwn(ENV_SCHEMA, key))
    .sort();

  const schemaStatus = Object.fromEntries(
    schemaKeys.map((key) => {
      const rule = ENV_SCHEMA[key];

      return [
        key,
        {
          classification: rule.classification,
          auditStatus: usage.has(key)
            ? "referenced-unverified"
            : "not-found-in-static-scan",
          sourceFiles: usage.get(key) ?? [],
        },
      ];
    }),
  );

  const incomplete =
    unreadableFiles.length > 0 ||
    oversizedFiles.length > 0;

  return {
    rootDir,
    scannedSourceFiles: sourceFiles.length,
    referencedVariableCount: sourceReferenced.length,

    complete: !incomplete,

    sourceReferenced,
    sourceUndocumented,
    schemaReferenced,
    schemaUnreferenced,
    schemaStatus,

    usageByVariable: Object.fromEntries(
      [...usage.entries()].map(([key, value]) => [
        key,
        [...value].sort(),
      ]),
    ),

    unreadableFiles,
    oversizedFiles,

    limitations: [
      "A static reference does not prove that a variable is required or correctly implemented.",
      "Dynamic property access may not be discovered.",
      "Comments and unreachable code can produce false-positive references.",
      "Aliases, wrappers, and external packages may require manual inspection.",
      "This audit does not read .env files or report variable values.",
      "Schema entries remain unverified until manually reviewed.",
    ],
  };
}

/**
 * Validate the structure of a schema before using it.
 *
 * Invalid custom schemas are rejected instead of silently ignored.
 */
export function validateSchemaDefinition(schema = ENV_SCHEMA) {
  const errors = [];

  if (
    schema === null ||
    typeof schema !== "object" ||
    Array.isArray(schema)
  ) {
    return {
      valid: false,
      errors: ["Schema must be a plain object."],
    };
  }

  for (const [name, rule] of Object.entries(schema)) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) {
      errors.push(`${name}: invalid environment variable name.`);
      continue;
    }

    if (
      rule === null ||
      typeof rule !== "object" ||
      Array.isArray(rule)
    ) {
      errors.push(`${name}: rule must be an object.`);
      continue;
    }

    if (!CLASSIFICATIONS.has(rule.classification)) {
      errors.push(`${name}: invalid classification.`);
    }

    if (!SCHEMA_TYPES.has(rule.type)) {
      errors.push(`${name}: unsupported schema type.`);
    }

    if (
      rule.required !== undefined &&
      typeof rule.required !== "boolean"
    ) {
      errors.push(`${name}: required must be a boolean.`);
    }

    if (
      rule.productionRequired !== undefined &&
      typeof rule.productionRequired !== "boolean"
    ) {
      errors.push(
        `${name}: productionRequired must be a boolean.`,
      );
    }

    if (
      rule.productionRequired === true &&
      rule.classification !== "verified"
    ) {
      errors.push(
        `${name}: productionRequired requires verified classification.`,
      );
    }

    if (
      rule.type === "enum" &&
      (
        !Array.isArray(rule.allowed) ||
        rule.allowed.length === 0 ||
        rule.allowed.some(
          (value) => typeof value !== "string",
        )
      )
    ) {
      errors.push(
        `${name}: enum requires a non-empty string allowed array.`,
      );
    }

    if (
      rule.protocols !== undefined &&
      (
        !Array.isArray(rule.protocols) ||
        rule.protocols.some(
          (protocol) => typeof protocol !== "string",
        )
      )
    ) {
      errors.push(`${name}: protocols must be a string array.`);
    }

    for (const property of ["min", "max", "minLength"]) {
      if (
        rule[property] !== undefined &&
        (
          !Number.isSafeInteger(rule[property]) ||
          rule[property] < 0
        )
      ) {
        errors.push(
          `${name}: ${property} must be a non-negative safe integer.`,
        );
      }
    }

    if (
      rule.min !== undefined &&
      rule.max !== undefined &&
      rule.min > rule.max
    ) {
      errors.push(`${name}: min cannot exceed max.`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Validate an origin without accepting paths, credentials,
 * query strings, fragments, or non-HTTP protocols.
 */
function validateOrigin(value) {
  let parsed;

  try {
    parsed = new URL(value);
  } catch {
    return false;
  }

  if (!["http:", "https:"].includes(parsed.protocol)) {
    return false;
  }

  if (
    parsed.username ||
    parsed.password ||
    parsed.pathname !== "/" ||
    parsed.search ||
    parsed.hash
  ) {
    return false;
  }

  // URL serialization normalizes host casing and default ports.
  // Reject values that are not already canonical origins.
  return value === parsed.origin;
}

/**
 * Validate one environment-variable value.
 *
 * Values are never included in returned error messages.
 */
function validateValue(name, value, rule) {
  if (
    value === undefined ||
    value === null ||
    (
      typeof value === "string" &&
      value.trim() === ""
    )
  ) {
    if (rule.required) {
      return `${name} is required.`;
    }

    return null;
  }

  if (typeof value !== "string") {
    return `${name} must be provided as a string.`;
  }

  if (rule.type === "string") {
    if (
      rule.minLength !== undefined &&
      value.length < rule.minLength
    ) {
      return `${name} must contain at least ${rule.minLength} characters.`;
    }

    return null;
  }

  if (rule.type === "secret") {
    if (value.length < (rule.minLength ?? 1)) {
      return `${name} does not meet the configured minimum length.`;
    }

    if (/^REPLACE_WITH_/i.test(value)) {
      return `${name} contains an unresolved placeholder.`;
    }

    return null;
  }

  if (rule.type === "boolean") {
    return BOOLEAN_VALUES.has(value.toLowerCase())
      ? null
      : `${name} must be "true" or "false".`;
  }

  if (rule.type === "integer") {
    if (!/^-?\d+$/.test(value)) {
      return `${name} must be an integer.`;
    }

    const number = Number(value);

    if (!Number.isSafeInteger(number)) {
      return `${name} must be a safe integer.`;
    }

    if (
      rule.min !== undefined &&
      number < rule.min
    ) {
      return `${name} must be at least ${rule.min}.`;
    }

    if (
      rule.max !== undefined &&
      number > rule.max
    ) {
      return `${name} must be no greater than ${rule.max}.`;
    }

    return null;
  }

  if (rule.type === "enum") {
    return rule.allowed.includes(value)
      ? null
      : `${name} must be one of: ${rule.allowed.join(", ")}.`;
  }

  if (rule.type === "url") {
    let parsed;

    try {
      parsed = new URL(value);
    } catch {
      return `${name} must be a valid URL.`;
    }

    if (
      rule.protocols &&
      !rule.protocols.includes(parsed.protocol)
    ) {
      return `${name} uses an unsupported URL protocol.`;
    }

    if (parsed.username || parsed.password) {
      return `${name} must not embed credentials in its URL.`;
    }

    return null;
  }

  if (rule.type === "path") {
    if (
      !value.startsWith("/") ||
      value.startsWith("//")
    ) {
      return `${name} must begin with exactly one slash.`;
    }

    if (
      value.includes("?") ||
      value.includes("#") ||
      value.includes("\\") ||
      value.split("/").some(
        (segment) => segment === "." || segment === "..",
      )
    ) {
      return `${name} must be a normalized absolute URL path without traversal, query strings, or fragments.`;
    }

    return null;
  }

  if (rule.type === "origin-list") {
    const origins = value.split(",").map(
      (origin) => origin.trim(),
    );

    if (origins.some((origin) => origin.length === 0)) {
      return `${name} contains an empty origin entry.`;
    }

    if (new Set(origins).size !== origins.length) {
      return `${name} contains duplicate origins.`;
    }

    for (const origin of origins) {
      if (!validateOrigin(origin)) {
        return `${name} contains an invalid or non-canonical origin.`;
      }
    }

    return null;
  }

  return `No validator is implemented for ${name}'s schema type.`;
}

/**
 * Validate environment variables.
 *
 * Only verified entries are enforced.
 *
 * Production requirements are checked through the same validation
 * function, avoiding duplicate validation paths.
 *
 * @param {object} options
 * @param {object} [options.env=process.env]
 * @param {object} [options.schema=ENV_SCHEMA]
 * @param {boolean} [options.production]
 * @param {boolean} [options.strict=false]
 */
export function validateEnvironment(options = {}) {
  const env = options.env ?? process.env;
  const schema = options.schema ?? ENV_SCHEMA;

  if (
    env === null ||
    typeof env !== "object" ||
    Array.isArray(env)
  ) {
    throw new TypeError(
      "env must be an environment object.",
    );
  }

  const schemaValidation = validateSchemaDefinition(schema);

  if (!schemaValidation.valid) {
    throw new TypeError(
      `Invalid environment schema: ${schemaValidation.errors.join(" ")}`,
    );
  }

  const production =
    options.production ??
    env.NODE_ENV === "production";

  const strict = options.strict === true;

  const errors = [];
  const checked = [];
  const skipped = [];

  for (const [name, rule] of Object.entries(schema)) {
    if (rule.classification !== "verified") {
      skipped.push(name);
      continue;
    }

    checked.push(name);

    const effectiveRule = {
      ...rule,
      required:
        rule.required === true ||
        (production && rule.productionRequired === true),
    };

    const errorMessage = validateValue(
      name,
      env[name],
      effectiveRule,
    );

    if (errorMessage) {
      errors.push(errorMessage);
    }
  }

  if (strict && skipped.length > 0) {
    // Strict mode does not promote unverified rules.
    // It reports that validation coverage is incomplete.
    errors.push(
      `Strict mode: ${skipped.length} schema entries are not verified.`,
    );
  }

  return {
    valid: errors.length === 0,
    production,
    strict,
    errors,
    checked,
    skipped,
  };
}

/**
 * Format a safe audit report.
 *
 * Environment values are never included.
 */
export function formatEnvironmentAudit(audit) {
  const lines = [
    "MedOrbits Environment Audit",
    "===========================",
    `Source files scanned: ${audit.scannedSourceFiles}`,
    `Distinct source references: ${audit.referencedVariableCount}`,
    `Schema variables referenced: ${audit.schemaReferenced.length}`,
    `Schema variables not found: ${audit.schemaUnreferenced.length}`,
    `Undocumented source variables: ${audit.sourceUndocumented.length}`,
    `Audit complete: ${audit.complete ? "YES" : "NO"}`,
    "",
    "Referenced schema variables:",
  ];

  for (const name of audit.schemaReferenced) {
    const classification =
      audit.schemaStatus[name].classification.toUpperCase();

    lines.push(`  [${classification}] ${name}`);
  }

  lines.push(
    "",
    "Schema variables not found in static source scan:",
  );

  for (const name of audit.schemaUnreferenced) {
    const classification =
      audit.schemaStatus[name].classification.toUpperCase();

    lines.push(`  [${classification}] ${name}`);
  }

  lines.push(
    "",
    "Source references missing from schema:",
  );

  for (const name of audit.sourceUndocumented) {
    lines.push(`  [UNDOCUMENTED] ${name}`);
  }

  if (audit.unreadableFiles.length > 0) {
    lines.push(
      "",
      `Unreadable files: ${audit.unreadableFiles.length}`,
    );
  }

  if (audit.oversizedFiles.length > 0) {
    lines.push(
      `Files skipped due to size: ${audit.oversizedFiles.length}`,
    );
  }

  lines.push(
    "",
    "Important:",
    "- Static references do not prove implementation.",
    "- Source scanning may produce false positives.",
    "- Review source before promoting entries to verified.",
    "- Environment values are never displayed.",
  );

  return lines.join("\n");
}

/**
 * CLI execution.
 *
 * Usage:
 *
 *   node config/env.schema.js
 *   node config/env.schema.js /path/to/repository
 *   node config/env.schema.js --strict
 *   node config/env.schema.js /path/to/repository --strict
 *
 * Exit codes:
 *   0 = audit completed without strict-mode violations
 *   1 = audit failed or strict-mode violations found
 *   2 = audit incomplete
 */
const isDirectExecution =
  process.argv[1] &&
  path.resolve(process.argv[1]) ===
    fileURLToPath(import.meta.url);

if (isDirectExecution) {
  try {
    const args = process.argv.slice(2);

    const strict = args.includes("--strict");

    const positionalArgs = args.filter(
      (argument) => argument !== "--strict",
    );

    if (positionalArgs.length > 1) {
      throw new Error(
        "Usage: node config/env.schema.js [repository-root] [--strict]",
      );
    }

    const rootDir = positionalArgs[0]
      ? path.resolve(positionalArgs[0])
      : DEFAULT_ROOT;

    const audit = auditEnvironmentUsage({ rootDir });

    process.stdout.write(
      `${formatEnvironmentAudit(audit)}\n`,
    );

    let failed = false;

    if (audit.sourceUndocumented.length > 0 && strict) {
      process.stderr.write(
        "[MedOrbits] Strict audit found undocumented environment variables.\n",
      );

      failed = true;
    }

    if (!audit.complete) {
      process.stderr.write(
        "[MedOrbits] WARNING: Some source files could not be fully audited.\n",
      );

      process.exitCode = 2;
    } else if (failed) {
      process.exitCode = 1;
    }
  } catch (error) {
    process.stderr.write(
      `[MedOrbits] Environment audit failed: ${error.message}\n`,
    );

    process.exitCode = 1;
  }
}
