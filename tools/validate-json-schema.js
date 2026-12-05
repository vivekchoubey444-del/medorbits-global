
#!/usr/bin/env node

/**
 * MedOrbits JSON and JSON Schema Validator
 * File: tools/validate-json-schema.js
 * Version: 3.0.0
 *
 * Requirements:
 *   Node.js >= 22
 *
 * Optional development dependencies:
 *   npm install --save-dev ajv
 *
 * Optional Draft 04 support:
 *   npm install --save-dev ajv-draft-04
 *
 * Usage:
 *   node tools/validate-json-schema.js
 *   node tools/validate-json-schema.js data
 *   node tools/validate-json-schema.js data/schemas
 *   node tools/validate-json-schema.js data/schemas/college.schema.json
 *   node tools/validate-json-schema.js --strict
 *   node tools/validate-json-schema.js --max-files 5000
 *
 * Exit codes:
 *   0 = All applicable checks passed
 *   1 = Validation errors found
 *   2 = Execution error or incomplete validation
 *
 * Safety:
 *   - Read-only.
 *   - Does not install dependencies.
 *   - Does not execute application code.
 *   - Does not fetch remote schema references.
 *   - Rejects paths outside the repository.
 *   - Rejects symbolic links.
 *   - Detects duplicate JSON object keys.
 *   - Limits file size and scan count.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TextDecoder } from "node:util";

// -----------------------------------------------------------------------------
// CONFIGURATION
// -----------------------------------------------------------------------------

const VERSION = "3.0.0";

const SCRIPT_FILE = fileURLToPath(import.meta.url);
const SCRIPT_DIR = path.dirname(SCRIPT_FILE);
const ROOT = fs.realpathSync(path.resolve(SCRIPT_DIR, ".."));

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const DEFAULT_MAX_FILES = 20000;

const EXCLUDED_DIRS = new Set([
  ".git",
  ".hg",
  ".svn",
  "node_modules",
  ".venv",
  "venv",
  "__pycache__",
  "vendor",
  "dist",
  "build",
  "coverage",
  ".next",
  ".nuxt",
  ".output",
  ".pytest_cache",
  ".mypy_cache",
  ".ruff_cache",
  ".turbo",
  ".cache",
  "repository-reports"
]);

const UTF8_DECODER = new TextDecoder("utf-8", {
  fatal: true
});

const counters = {
  discovered: 0,
  checked: 0,
  passed: 0,
  failed: 0,
  skipped: 0,
  syntaxPassed: 0,
  schemaPassed: 0,
  duplicateKeys: 0
};

const failures = [];
const warnings = [];

let strictMode = false;

// -----------------------------------------------------------------------------
// CLI
// -----------------------------------------------------------------------------

function printHelp() {
  console.log(`
MedOrbits JSON and JSON Schema Validator v${VERSION}

Usage:
  node tools/validate-json-schema.js [options] [paths...]

Examples:
  node tools/validate-json-schema.js
  node tools/validate-json-schema.js data
  node tools/validate-json-schema.js data/schemas
  node tools/validate-json-schema.js data/schemas/college.schema.json
  node tools/validate-json-schema.js --strict
  node tools/validate-json-schema.js --max-files 5000

Options:
  --help, -h          Show this help.
  --version           Show version.
  --strict            Treat skipped schema checks as validation failures.
  --max-files N       Maximum number of JSON files to inspect.
  --                   End option parsing.

Schema filename patterns:
  *.schema.json
  *.schema-*.json

Supported schema drafts:
  Draft 04       Requires ajv-draft-04
  Draft 06       Ajv
  Draft 07       Ajv
  Draft 2019-09  Ajv 2019 module
  Draft 2020-12  Ajv 2020 module

Validation:
  Every discovered JSON file receives syntax validation.
  Duplicate JSON object keys are rejected.
  Schema-named files receive JSON Schema validation when
  the matching Ajv implementation is installed.

Safety:
  Read-only. No dependency installation, network fetching,
  application-code execution, or source modification.
`);
}

function parseArguments(argv) {
  const options = {
    targets: [],
    maxFiles: DEFAULT_MAX_FILES,
    strict: false
  };

  let parseOptions = true;

  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];

    if (parseOptions && arg === "--") {
      parseOptions = false;
      continue;
    }

    if (parseOptions && (arg === "--help" || arg === "-h")) {
      printHelp();
      process.exit(0);
    }

    if (parseOptions && arg === "--version") {
      console.log(`MedOrbits JSON and JSON Schema Validator v${VERSION}`);
      process.exit(0);
    }

    if (parseOptions && arg === "--strict") {
      options.strict = true;
      continue;
    }

    if (parseOptions && arg === "--max-files") {
      const value = argv[++index];

      if (!value || !/^[1-9]\d*$/.test(value)) {
        throw new Error("--max-files requires a positive integer.");
      }

      options.maxFiles = Number(value);

      if (!Number.isSafeInteger(options.maxFiles)) {
        throw new Error("--max-files is outside the supported range.");
      }

      continue;
    }

    if (parseOptions && arg.startsWith("--max-files=")) {
      const value = arg.slice("--max-files=".length);

      if (!/^[1-9]\d*$/.test(value)) {
        throw new Error("--max-files requires a positive integer.");
      }

      options.maxFiles = Number(value);

      if (!Number.isSafeInteger(options.maxFiles)) {
        throw new Error("--max-files is outside the supported range.");
      }

      continue;
    }

    if (parseOptions && arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}`);
    }

    options.targets.push(arg);
  }

  return options;
}

// -----------------------------------------------------------------------------
// PATH SECURITY
// -----------------------------------------------------------------------------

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

function assertSafePath(target) {
  const absolute = path.resolve(ROOT, target);

  if (!isInsideRoot(absolute)) {
    throw new Error(`Path outside repository rejected: ${target}`);
  }

  const rootStat = fs.lstatSync(ROOT);

  if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) {
    throw new Error("Repository root must be a real directory.");
  }

  const relative = path.relative(ROOT, absolute);
  let current = ROOT;

  for (const part of relative.split(path.sep).filter(Boolean)) {
    current = path.join(current, part);

    let currentStat;

    try {
      currentStat = fs.lstatSync(current);
    } catch (error) {
      if (error.code === "ENOENT") {
        throw new Error(`Path does not exist: ${target}`);
      }

      throw error;
    }

    if (currentStat.isSymbolicLink()) {
      throw new Error(`Symbolic-link path rejected: ${target}`);
    }
  }

  return absolute;
}

function relativePath(file) {
  return path.relative(ROOT, file).split(path.sep).join("/") || ".";
}

function isSchemaFile(file) {
  const filename = path.basename(file).toLowerCase();

  return (
    filename.endsWith(".schema.json") ||
    /\.schema-[^/]+\.json$/i.test(filename)
  );
}

// -----------------------------------------------------------------------------
// SAFE FILE READING
// -----------------------------------------------------------------------------

function readRegularFile(file) {
  const safeFile = assertSafePath(file);

  const noFollow = fs.constants.O_NOFOLLOW || 0;

  const descriptor = fs.openSync(
    safeFile,
    fs.constants.O_RDONLY | noFollow
  );

  try {
    const fileStat = fs.fstatSync(descriptor);

    if (!fileStat.isFile()) {
      throw new Error("Expected a regular file.");
    }

    if (fileStat.size > MAX_FILE_SIZE) {
      throw new Error(
        `File exceeds the ${MAX_FILE_SIZE / 1024 / 1024} MB size limit.`
      );
    }

    const chunks = [];
    const buffer = Buffer.alloc(64 * 1024);
    let total = 0;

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

    return Buffer.concat(chunks);
  } finally {
    fs.closeSync(descriptor);
  }
}

// -----------------------------------------------------------------------------
// DUPLICATE JSON KEY DETECTION
// -----------------------------------------------------------------------------

/**
 * JSON.parse does not report duplicate object keys.
 *
 * This scanner runs after JSON.parse has confirmed valid JSON.
 * It walks the valid JSON text and checks each object independently.
 * It does not evaluate or execute JSON content.
 */

function detectDuplicateKeys(source) {
  let position = 0;
  const duplicates = [];

  function skipWhitespace() {
    while (
      position < source.length &&
      /\s/.test(source[position])
    ) {
      position++;
    }
  }

  function parseStringToken() {
    const start = position;

    if (source[position] !== '"') {
      throw new Error("Internal JSON scanner error: expected string.");
    }

    position++;

    while (position < source.length) {
      const character = source[position];

      if (character === "\\") {
        position += 2;
        continue;
      }

      if (character === '"') {
        position++;

        return JSON.parse(
          source.slice(start, position)
        );
      }

      position++;
    }

    throw new Error("Internal JSON scanner error: unterminated string.");
  }

  function parseObject() {
    position++;

    skipWhitespace();

    const keys = new Set();

    if (source[position] === "}") {
      position++;
      return;
    }

    while (position < source.length) {
      skipWhitespace();

      const key = parseStringToken();

      if (keys.has(key)) {
        duplicates.push(key);
      }

      keys.add(key);

      skipWhitespace();

      position++; // Colon

      skipWhitespace();

      parseValue();

      skipWhitespace();

      if (source[position] === "}") {
        position++;
        return;
      }

      position++; // Comma
    }

    throw new Error("Internal JSON scanner error in object.");
  }

  function parseArray() {
    position++;

    skipWhitespace();

    if (source[position] === "]") {
      position++;
      return;
    }

    while (position < source.length) {
      skipWhitespace();

      parseValue();

      skipWhitespace();

      if (source[position] === "]") {
        position++;
        return;
      }

      position++; // Comma
    }

    throw new Error("Internal JSON scanner error in array.");
  }

  function parseValue() {
    skipWhitespace();

    const character = source[position];

    if (character === "{") {
      parseObject();
      return;
    }

    if (character === "[") {
      parseArray();
      return;
    }

    if (character === '"') {
      parseStringToken();
      return;
    }

    // JSON.parse already validated the document.
    // Primitive values contain no nested objects.
    while (
      position < source.length &&
      !/[\s,\]}]/.test(source[position])
    ) {
      position++;
    }
  }

  parseValue();

  return [...new Set(duplicates)];
}

// -----------------------------------------------------------------------------
// JSON PARSING
// -----------------------------------------------------------------------------

function parseJson(file) {
  const raw = readRegularFile(file);

  if (
    raw.length >= 3 &&
    raw[0] === 0xef &&
    raw[1] === 0xbb &&
    raw[2] === 0xbf
  ) {
    throw new Error(
      "UTF-8 BOM detected. Save JSON without a BOM."
    );
  }

  let source;

  try {
    source = UTF8_DECODER.decode(raw);
  } catch {
    throw new Error("File is not valid UTF-8.");
  }

  if (!source.trim()) {
    throw new Error("JSON file is empty.");
  }

  let data;

  try {
    data = JSON.parse(source);
  } catch (error) {
    throw new Error(`JSON syntax: ${error.message}`);
  }

  const duplicates = detectDuplicateKeys(source);

  if (duplicates.length > 0) {
    counters.duplicateKeys += duplicates.length;

    throw new Error(
      `Duplicate JSON object key(s): ${duplicates
        .map(key => JSON.stringify(key))
        .join(", ")}`
    );
  }

  return {
    data,
    source
  };
}

// -----------------------------------------------------------------------------
// FILE DISCOVERY
// -----------------------------------------------------------------------------

function collectFiles(directory, maxFiles, results = []) {
  const safeDirectory = assertSafePath(directory);
  const directoryStat = fs.lstatSync(safeDirectory);

  if (!directoryStat.isDirectory()) {
    throw new Error(
      `Expected a directory: ${relativePath(directory)}`
    );
  }

  const entries = fs.readdirSync(safeDirectory, {
    withFileTypes: true
  });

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
      if (EXCLUDED_DIRS.has(entry.name)) {
        continue;
      }

      if (
        collectFiles(fullPath, maxFiles, results)
      ) {
        return true;
      }

      continue;
    }

    if (
      entry.isFile() &&
      path.extname(entry.name).toLowerCase() === ".json"
    ) {
      if (results.length >= maxFiles) {
        return true;
      }

      results.push(fullPath);
    }
  }

  return false;
}

function resolveTargets(targets, maxFiles) {
  const files = new Set();
  let truncated = false;

  if (targets.length === 0) {
    truncated = collectFiles(ROOT, maxFiles, [...files]);
    const collected = [];
    collectFiles(ROOT, maxFiles, collected);

    return {
      files: collected,
      truncated
    };
  }

  for (const target of targets) {
    const absolute = assertSafePath(target);
    const fileStat = fs.lstatSync(absolute);

    if (fileStat.isSymbolicLink()) {
      throw new Error(`Symbolic links are not permitted: ${target}`);
    }

    if (fileStat.isFile()) {
      if (path.extname(absolute).toLowerCase() !== ".json") {
        throw new Error(`Not a JSON file: ${target}`);
      }

      files.add(absolute);
      continue;
    }

    if (fileStat.isDirectory()) {
      const collected = [];
      const wasTruncated = collectFiles(
        absolute,
        maxFiles - files.size,
        collected
      );

      for (const file of collected) {
        files.add(file);
      }

      if (wasTruncated || files.size >= maxFiles) {
        truncated = true;
        break;
      }

      continue;
    }

    throw new Error(`Unsupported path type: ${target}`);
  }

  return {
    files: [...files].sort(),
    truncated
  };
}

// -----------------------------------------------------------------------------
// AJV LOADING
// -----------------------------------------------------------------------------

async function importOptionalConstructor(modulePath, exportNames = []) {
  try {
    const imported = await import(modulePath);

    for (const name of exportNames) {
      if (typeof imported[name] === "function") {
        return imported[name];
      }
    }

    if (typeof imported.default === "function") {
      return imported.default;
    }

    throw new Error(
      `No supported constructor exported by ${modulePath}.`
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
  const [
    standard,
    draft2019,
    draft2020,
    draft04
  ] = await Promise.all([
    importOptionalConstructor("ajv", ["Ajv"]),
    importOptionalConstructor("ajv/dist/2019.js", ["Ajv2019"]),
    importOptionalConstructor("ajv/dist/2020.js", ["Ajv2020"]),
    importOptionalConstructor("ajv-draft-04", ["Ajv"])
  ]);

  return {
    standard,
    draft2019,
    draft2020,
    draft04
  };
}

// -----------------------------------------------------------------------------
// SCHEMA DRAFT DETECTION
// -----------------------------------------------------------------------------

function getSchemaDraft(schema) {
  if (typeof schema === "boolean") {
    return "default";
  }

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

  if (declared.includes("draft-04")) {
    return "04";
  }

  if (declared.includes("draft-06")) {
    return "default";
  }

  if (declared.includes("draft-07")) {
    return "default";
  }

  return "unsupported";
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

// -----------------------------------------------------------------------------
// JSON SCHEMA VALIDATION
// -----------------------------------------------------------------------------

function validateSchema(schema, ajvModules) {
  if (
    schema !== true &&
    schema !== false &&
    (
      schema === null ||
      typeof schema !== "object" ||
      Array.isArray(schema)
    )
  ) {
    return {
      status: "FAIL",
      message: [
        "A JSON Schema document must be an object or boolean."
      ]
    };
  }

  const draft = getSchemaDraft(schema);

  if (draft === "unsupported") {
    return {
      status: "FAIL",
      message: [
        `Unsupported or unrecognized $schema URI: ${schema.$schema}`
      ]
    };
  }

  let Constructor;

  switch (draft) {
    case "04":
      Constructor = ajvModules.draft04;
      break;

    case "2019":
      Constructor = ajvModules.draft2019;
      break;

    case "2020":
      Constructor = ajvModules.draft2020;
      break;

    default:
      Constructor = ajvModules.standard;
  }

  if (!Constructor) {
    return {
      status: "SKIP",
      message: `Required Ajv implementation for Draft ${draft} is unavailable.`
    };
  }

  try {
    const validator = createValidator(Constructor);

    const validMetaSchema = validator.validateSchema(schema);

    if (!validMetaSchema) {
      return {
        status: "FAIL",
        message: formatAjvErrors(validator.errors)
      };
    }

    // Compile locally. No loadSchema function is supplied.
    // Remote references are never fetched by this validator.
    validator.compile(schema);

    const draftLabel = {
      "04": "Draft 04",
      "2019": "Draft 2019-09",
      "2020": "Draft 2020-12",
      default: "Draft 06/07 or default"
    }[draft];

    return {
      status: "PASS",
      message: `Valid JSON Schema (${draftLabel}).`
    };
  } catch (error) {
    return {
      status: "FAIL",
      message: [
        error.message || "Unknown JSON Schema compilation error."
      ]
    };
  }
}

// -----------------------------------------------------------------------------
// RESULT RECORDING
// -----------------------------------------------------------------------------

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

  console.log(
    `[PASS] ${relativePath(file)} -- ${message}`
  );
}

function recordSkip(file, message) {
  counters.checked++;
  counters.skipped++;

  const description = `${relativePath(file)}: ${message}`;

  warnings.push(description);
  console.warn(`[SKIP] ${description}`);
}

// -----------------------------------------------------------------------------
// VALIDATION ENGINE
// -----------------------------------------------------------------------------

async function validateFiles(files, ajvModules) {
  const schemaFiles = files.filter(isSchemaFile);

  console.log("============================================================");
  console.log("MedOrbits JSON and JSON Schema Validation");
  console.log("============================================================");
  console.log(`Repository: ${ROOT}`);
  console.log(`Version:    ${VERSION}`);
  console.log(`Files:      ${files.length}`);
  console.log(`Schemas:    ${schemaFiles.length}`);
  console.log(`Ajv:        ${ajvModules.standard ? "available" : "not installed"}`);
  console.log("============================================================");

  if (schemaFiles.length > 0 && !ajvModules.standard) {
    console.warn(
      "[WARNING] Ajv is not installed. Schema semantic validation is unavailable."
    );
  }

  for (const file of files) {
    let parsed;

    try {
      parsed = parseJson(file);
      counters.syntaxPassed++;
    } catch (error) {
      recordFailure(file, error.message);
      continue;
    }

    if (!isSchemaFile(file)) {
      recordPass(
        file,
        "Valid JSON syntax and no duplicate object keys."
      );
      continue;
    }

    const result = validateSchema(
      parsed.data,
      ajvModules
    );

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
}

// -----------------------------------------------------------------------------
// FINAL REPORT
// -----------------------------------------------------------------------------

function printSummary(truncated) {
  console.log("\n============================================================");
  console.log("MedOrbits JSON Validation Summary");
  console.log("============================================================");

  console.log(`Files discovered:     ${counters.discovered}`);
  console.log(`Files checked:        ${counters.checked}`);
  console.log(`Passed:               ${counters.passed}`);
  console.log(`Failed:               ${counters.failed}`);
  console.log(`Skipped:              ${counters.skipped}`);
  console.log(`JSON syntax passed:   ${counters.syntaxPassed}`);
  console.log(`Schema checks passed: ${counters.schemaPassed}`);
  console.log(`Duplicate keys:       ${counters.duplicateKeys}`);
  console.log(`Scan truncated:       ${truncated ? "YES" : "NO"}`);
  console.log(`Strict mode:          ${strictMode ? "ON" : "OFF"}`);

  console.log("============================================================");

  if (warnings.length > 0) {
    console.log("\nWarnings:");

    for (const warning of warnings) {
      console.log(`[WARNING] ${warning}`);
    }
  }

  if (failures.length > 0) {
    console.log("\nFailures:");

    for (const failure of failures) {
      console.log(`[ERROR] ${failure}`);
    }
  }

  console.log("============================================================");
}

// -----------------------------------------------------------------------------
// MAIN
// -----------------------------------------------------------------------------

async function main() {
  let options;

  try {
    options = parseArguments(process.argv.slice(2));
    strictMode = options.strict;
  } catch (error) {
    console.error(`[ERROR] ${error.message}`);
    printHelp();
    process.exitCode = 2;
    return;
  }

  let discovery;

  try {
    discovery = resolveTargets(
      options.targets,
      options.maxFiles
    );
  } catch (error) {
    console.error(`[ERROR] ${error.message}`);
    process.exitCode = 2;
    return;
  }

  const files = discovery.files;
  counters.discovered = files.length;

  if (files.length === 0) {
    console.log("[INFO] No JSON files found.");
    return;
  }

  let ajvModules;

  try {
    ajvModules = await loadAjvModules();
  } catch (error) {
    console.error(
      `[ERROR] Cannot initialize Ajv modules: ${error.message}`
    );
    process.exitCode = 2;
    return;
  }

  await validateFiles(files, ajvModules);

  if (discovery.truncated) {
    warnings.push(
      `Maximum file limit reached (${options.maxFiles}). The scan is incomplete.`
    );
  }

  printSummary(discovery.truncated);

  if (counters.failed > 0) {
    console.error("\n[RESULT] VALIDATION FAILED");
    process.exitCode = 1;
    return;
  }

  if (
    discovery.truncated ||
    counters.skipped > 0 ||
    (strictMode && warnings.length > 0)
  ) {
    console.warn(
      "\n[RESULT] PARTIAL VALIDATION. Review skipped checks and warnings."
    );
    process.exitCode = 2;
    return;
  }

  console.log(
    "\n[RESULT] All applicable JSON and JSON Schema checks passed."
  );

  console.log(
    "[INFO] This tool checks JSON syntax and schema definitions. It does not validate application data against every schema."
  );
}

main().catch(error => {
  console.error(`[FATAL] ${error.stack || error.message}`);
  process.exitCode = 2;
});
