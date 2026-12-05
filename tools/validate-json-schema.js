
#!/usr/bin/env node

/**
 * MedOrbits JSON Schema Validator
 * File: tools/validate-json-schema.js
 * Version: 2.1.0
 *
 * Requirements:
 *   Node.js >= 20
 *   Ajv >= 8 (recommended)
 *
 * Install:
 *   npm install --save-dev ajv
 *
 * Usage:
 *   node tools/validate-json-schema.js
 *   node tools/validate-json-schema.js api/schemas
 *   node tools/validate-json-schema.js api/schemas/career.schema.json
 *
 * Options:
 *   --help
 *   --version
 *
 * Safety:
 *   - Read-only.
 *   - Does not install dependencies.
 *   - Does not execute application code.
 *   - Rejects symlinked paths.
 *   - Rejects paths outside the repository.
 *   - Does not fetch remote JSON Schema references.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_FILE = fileURLToPath(import.meta.url);
const SCRIPT_DIR = path.dirname(SCRIPT_FILE);
const ROOT = path.resolve(SCRIPT_DIR, "..");

const VERSION = "2.1.0";
const MAX_FILE_SIZE = 10 * 1024 * 1024;

const EXCLUDED_DIRS = new Set([
  ".git",
  "node_modules",
  ".venv",
  "venv",
  "vendor",
  "__pycache__",
  "dist",
  "build",
  "coverage",
  ".next",
  ".nuxt",
  ".pytest_cache",
  ".mypy_cache",
  ".ruff_cache",
  ".turbo",
  ".cache"
]);

const counters = {
  checked: 0,
  passed: 0,
  failed: 0,
  skipped: 0,
  syntaxPassed: 0,
  schemaPassed: 0
};

const failures = [];
const warnings = [];

function printHelp() {
  console.log(`
MedOrbits JSON Schema Validator v${VERSION}

Usage:
  node tools/validate-json-schema.js [options] [paths...]

Examples:
  node tools/validate-json-schema.js
  node tools/validate-json-schema.js api/schemas
  node tools/validate-json-schema.js api/schemas/career.schema.json

Options:
  --help       Show this help.
  --version    Show version.

Validation:
  JSON syntax is always checked.
  JSON Schema semantic validation requires Ajv.
  Schema files are recognized by:
    *.schema.json
    *.schema-*.json

Safety:
  Read-only. No dependency installation, network fetching,
  or source modification.
`);
}

function relativePath(file) {
  return path.relative(ROOT, file).split(path.sep).join("/") || ".";
}

function isInsideRoot(target) {
  const relative = path.relative(ROOT, target);

  return (
    relative === "" ||
    (
      relative !== ".." &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative)
    )
  );
}

function isSchemaFile(file) {
  const filename = path.basename(file).toLowerCase();

  return (
    filename.endsWith(".schema.json") ||
    /\.schema-[^/]+\.json$/i.test(filename)
  );
}

function recordFailure(file, message) {
  counters.checked++;
  counters.failed++;

  const description = `${relativePath(file)}: ${message}`;
  failures.push(description);

  console.error(`[FAIL] ${description}`);
}

function recordPass(file, message) {
  counters.checked++;
  counters.passed++;

  console.log(`[PASS] ${relativePath(file)} -- ${message}`);
}

function recordSkip(file, message) {
  counters.checked++;
  counters.skipped++;

  const description = `${relativePath(file)}: ${message}`;
  warnings.push(description);

  console.warn(`[SKIP] ${description}`);
}

/**
 * Reject symbolic links in every path component below ROOT.
 * This is a defensive check, not a complete defense against
 * hostile concurrent filesystem changes.
 */
function assertSafePath(target) {
  const absolute = path.resolve(ROOT, target);

  if (!isInsideRoot(absolute)) {
    throw new Error(`Path outside repository rejected: ${target}`);
  }

  const relative = path.relative(ROOT, absolute);
  let current = ROOT;

  const rootStat = fs.lstatSync(ROOT);

  if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) {
    throw new Error("Repository root must be a real directory.");
  }

  for (const part of relative.split(path.sep).filter(Boolean)) {
    current = path.join(current, part);

    let stat;

    try {
      stat = fs.lstatSync(current);
    } catch (error) {
      if (error.code === "ENOENT") {
        throw new Error(`Path does not exist: ${target}`);
      }

      throw error;
    }

    if (stat.isSymbolicLink()) {
      throw new Error(`Symbolic-link path rejected: ${target}`);
    }
  }

  return absolute;
}

function readRegularFile(file) {
  const safeFile = assertSafePath(file);

  const noFollow = fs.constants.O_NOFOLLOW || 0;
  const descriptor = fs.openSync(
    safeFile,
    fs.constants.O_RDONLY | noFollow
  );

  try {
    const stat = fs.fstatSync(descriptor);

    if (!stat.isFile()) {
      throw new Error("Expected a regular file.");
    }

    if (stat.size > MAX_FILE_SIZE) {
      throw new Error(
        `File exceeds the ${MAX_FILE_SIZE / 1024 / 1024} MB size limit.`
      );
    }

    const chunks = [];
    let total = 0;
    const buffer = Buffer.alloc(64 * 1024);

    while (true) {
      const bytesRead = fs.readSync(
        descriptor,
        buffer,
        0,
        buffer.length,
        null
      );

      if (bytesRead === 0) {
        break;
      }

      total += bytesRead;

      if (total > MAX_FILE_SIZE) {
        throw new Error(
          `File exceeds the ${MAX_FILE_SIZE / 1024 / 1024} MB size limit.`
        );
      }

      chunks.push(Buffer.from(buffer.subarray(0, bytesRead)));
    }

    return Buffer.concat(chunks).toString("utf8");
  } finally {
    fs.closeSync(descriptor);
  }
}

function getErrorLocation(error, source) {
  const message = String(error.message || error);

  const positionMatch = message.match(/position\s+(\d+)/i);

  if (positionMatch) {
    const position = Math.max(
      0,
      Math.min(Number(positionMatch[1]), source.length)
    );

    const before = source.slice(0, position);
    const lines = before.split("\n");

    return {
      line: lines.length,
      column: lines[lines.length - 1].length + 1
    };
  }

  const lineColumnMatch = message.match(
    /line\s+(\d+)\s+column\s+(\d+)/i
  );

  if (lineColumnMatch) {
    return {
      line: Number(lineColumnMatch[1]),
      column: Number(lineColumnMatch[2])
    };
  }

  return null;
}

function parseJson(file) {
  const source = readRegularFile(file);

  if (source.charCodeAt(0) === 0xFEFF) {
    throw new Error(
      "UTF-8 BOM detected. Save the JSON file without a BOM."
    );
  }

  if (!source.trim()) {
    throw new Error("JSON file is empty.");
  }

  let data;

  try {
    data = JSON.parse(source);
  } catch (error) {
    const location = getErrorLocation(error, source);

    if (location) {
      throw new Error(
        `${error.message} (line ${location.line}, column ${location.column})`
      );
    }

    throw error;
  }

  return data;
}

function collectFiles(directory, results = []) {
  const safeDirectory = assertSafePath(directory);

  const stat = fs.statSync(safeDirectory);

  if (!stat.isDirectory()) {
    throw new Error(`Expected a directory: ${relativePath(directory)}`);
  }

  let entries;

  try {
    entries = fs.readdirSync(safeDirectory, {
      withFileTypes: true
    });
  } catch (error) {
    throw new Error(
      `Cannot read directory ${relativePath(directory)}: ${error.message}`
    );
  }

  entries.sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    const fullPath = path.join(safeDirectory, entry.name);

    if (entry.isSymbolicLink()) {
      warnings.push(
        `${relativePath(fullPath)}: symbolic link skipped`
      );
      continue;
    }

    if (entry.isDirectory()) {
      if (!EXCLUDED_DIRS.has(entry.name)) {
        collectFiles(fullPath, results);
      }

      continue;
    }

    if (
      entry.isFile() &&
      path.extname(entry.name).toLowerCase() === ".json"
    ) {
      results.push(fullPath);
    }
  }

  return results;
}

function resolveTargets(targets) {
  const files = [];

  for (const target of targets) {
    const absolute = assertSafePath(target);
    const stat = fs.lstatSync(absolute);

    if (stat.isSymbolicLink()) {
      throw new Error(`Symbolic links are not permitted: ${target}`);
    }

    if (stat.isFile()) {
      if (path.extname(absolute).toLowerCase() !== ".json") {
        throw new Error(`Not a JSON file: ${target}`);
      }

      files.push(absolute);
      continue;
    }

    if (stat.isDirectory()) {
      files.push(...collectFiles(absolute));
      continue;
    }

    throw new Error(`Unsupported path type: ${target}`);
  }

  return [...new Set(files)].sort();
}

async function importAjvConstructor(modulePath, exportNames) {
  try {
    const module = await import(modulePath);

    for (const name of exportNames) {
      if (typeof module[name] === "function") {
        return module[name];
      }
    }

    if (typeof module.default === "function") {
      return module.default;
    }

    throw new Error(
      `No supported constructor exported by ${modulePath}`
    );
  } catch (error) {
    if (
      error.code === "ERR_MODULE_NOT_FOUND" ||
      error.code === "MODULE_NOT_FOUND"
    ) {
      return null;
    }

    throw error;
  }
}

async function loadAjvModules() {
  const standard = await importAjvConstructor(
    "ajv",
    ["Ajv"]
  );

  if (!standard) {
    return {
      available: false,
      reason: "Ajv is not installed."
    };
  }

  const draft2019 = await importAjvConstructor(
    "ajv/dist/2019.js",
    ["Ajv2019"]
  );

  const draft2020 = await importAjvConstructor(
    "ajv/dist/2020.js",
    ["Ajv2020"]
  );

  return {
    available: true,
    standard,
    draft2019,
    draft2020
  };
}

function getSchemaDraft(schema) {
  const declared = schema?.$schema;

  if (typeof declared !== "string") {
    return "default";
  }

  if (declared.includes("2020-12")) {
    return "2020";
  }

  if (declared.includes("2019-09")) {
    return "2019";
  }

  if (
    declared.includes("draft-04") ||
    declared.includes("draft-06") ||
    declared.includes("draft-07")
  ) {
    return "default";
  }

  return "default";
}

function createValidator(Constructor) {
  return new Constructor({
    allErrors: true,
    strict: false,
    validateSchema: true
  });
}

function formatAjvErrors(errors = []) {
  return errors.map(error => {
    const location = error.instancePath || "/";
    const keyword = error.keyword || "schema";
    const message = error.message || "Validation error";

    return `${location}: ${message} [${keyword}]`;
  });
}

function validateSchema(data, ajvModules) {
  if (
    data === null ||
    typeof data !== "object" ||
    Array.isArray(data)
  ) {
    return {
      status: "FAIL",
      message: ["A JSON Schema document must be an object or boolean."]
    };
  }

  if (typeof data.$schema === "string") {
    const supportedMetaSchema =
      data.$schema.includes("2020-12") ||
      data.$schema.includes("2019-09") ||
      data.$schema.includes("draft-07") ||
      data.$schema.includes("draft-06") ||
      data.$schema.includes("draft-04");

    if (!supportedMetaSchema) {
      return {
        status: "FAIL",
        message: [
          `Unsupported or unrecognized $schema URI: ${data.$schema}`
        ]
      };
    }
  }

  const draft = getSchemaDraft(data);

  let Constructor;

  if (draft === "2020") {
    Constructor = ajvModules.draft2020;
  } else if (draft === "2019") {
    Constructor = ajvModules.draft2019;
  } else {
    Constructor = ajvModules.standard;
  }

  if (!Constructor) {
    return {
      status: "SKIP",
      message: `Ajv support for Draft ${draft} is unavailable.`
    };
  }

  try {
    const validator = createValidator(Constructor);

    const validMetaSchema = validator.validateSchema(data);

    if (!validMetaSchema) {
      return {
        status: "FAIL",
        message: formatAjvErrors(validator.errors)
      };
    }

    // Compile locally. No loadSchema callback is provided, so Ajv
    // cannot fetch remote references over the network.
    validator.compile(data);

    return {
      status: "PASS",
      message: `Valid JSON Schema (${draft === "default" ? "default supported draft" : `Draft ${draft}`}).`
    };
  } catch (error) {
    return {
      status: "FAIL",
      message: [error.message]
    };
  }
}

async function main() {
  const args = process.argv.slice(2);

  if (args.includes("--help") || args.includes("-h")) {
    printHelp();
    return;
  }

  if (args.includes("--version")) {
    console.log(`MedOrbits JSON Schema Validator v${VERSION}`);
    return;
  }

  if (args.some(arg => arg.startsWith("-"))) {
    console.error("[ERROR] Unknown option.");
    printHelp();
    process.exitCode = 2;
    return;
  }

  let files;

  try {
    files = args.length > 0
      ? resolveTargets(args)
      : collectFiles(ROOT);
  } catch (error) {
    console.error(`[ERROR] ${error.message}`);
    process.exitCode = 2;
    return;
  }

  if (files.length === 0) {
    console.log("[SKIP] No JSON files found.");
    return;
  }

  const schemaFiles = files.filter(isSchemaFile);

  let ajvModules;

  try {
    ajvModules = await loadAjvModules();
  } catch (error) {
    console.error(`[ERROR] Cannot initialize Ajv: ${error.message}`);
    process.exitCode = 2;
    return;
  }

  console.log("============================================================");
  console.log("MedOrbits JSON Schema Validation");
  console.log("============================================================");
  console.log(`Repository: ${ROOT}`);
  console.log(`Version:    ${VERSION}`);
  console.log(`Files:      ${files.length}`);
  console.log(`Schemas:    ${schemaFiles.length}`);
  console.log(`Ajv:        ${ajvModules.available ? "available" : "not installed"}`);
  console.log("============================================================");

  if (schemaFiles.length > 0 && !ajvModules.available) {
    console.warn(
      "[WARNING] Ajv is unavailable. Schema semantic checks cannot run."
    );
  }

  for (const file of files) {
    let data;

    try {
      data = parseJson(file);
      counters.syntaxPassed++;
    } catch (error) {
      recordFailure(file, `JSON syntax: ${error.message}`);
      continue;
    }

    if (!isSchemaFile(file)) {
      recordPass(file, "Valid JSON syntax; not a schema-named file.");
      continue;
    }

    if (!ajvModules.available) {
      recordSkip(file, "JSON syntax valid; Ajv schema validation unavailable.");
      continue;
    }

    const result = validateSchema(data, ajvModules);

    if (result.status === "FAIL") {
      recordFailure(
        file,
        `JSON Schema validation:\n${result.message.join("\n")}`
      );
      continue;
    }

    if (result.status === "SKIP") {
      recordSkip(file, result.message);
      continue;
    }

    counters.schemaPassed++;
    recordPass(file, result.message);
  }

  console.log("\n============================================================");
  console.log("MedOrbits JSON Schema Summary");
  console.log("============================================================");
  console.log(`Files checked:        ${counters.checked}`);
  console.log(`Passed:               ${counters.passed}`);
  console.log(`Failed:               ${counters.failed}`);
  console.log(`JSON syntax passed:   ${counters.syntaxPassed}`);
  console.log(`Schema checks passed: ${counters.schemaPassed}`);
  console.log(`Skipped:              ${counters.skipped}`);
  console.log("============================================================");

  for (const warning of warnings) {
    console.warn(`[WARNING] ${warning}`);
  }

  if (counters.failed > 0) {
    console.error("\n[RESULT] VALIDATION FAILED");
    process.exitCode = 1;
    return;
  }

  if (counters.skipped > 0) {
    console.warn(
      "\n[RESULT] PARTIAL VALIDATION. Some schema checks were skipped."
    );

    // Do not let CI report full success when schema validation
    // was requested but could not be performed.
    process.exitCode = 2;
    return;
  }

  console.log(
    "\n[RESULT] All enabled JSON and JSON Schema checks passed."
  );

  console.log(
    "NOTE: This validator does not detect duplicate JSON object keys."
  );
}

main().catch(error => {
  console.error(`[FATAL] ${error.message}`);
  process.exitCode = 2;
});
