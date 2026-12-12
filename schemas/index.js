import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";

// ============================================================
// MedOrbits
// File: /schemas/index.js
// Purpose: Central JSON Schema Registry
// Standard: JSON Schema Draft 2020-12
// ============================================================

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SCHEMA_DIRECTORY = __dirname;

const DRAFT_2020_12 =
  "https://json-schema.org/draft/2020-12/schema";

// ------------------------------------------------------------
// Registry configuration
// ------------------------------------------------------------

const CONFIG = Object.freeze({
  strict: true,
  allErrors: true,
  validateFormats: true,
  verbose: true,
  allowUnionTypes: false
});

// ------------------------------------------------------------
// Schema registry state
// ------------------------------------------------------------

const schemasById = new Map();
const schemasByFile = new Map();

let initialized = false;

// ------------------------------------------------------------
// Ajv instance
// ------------------------------------------------------------

const ajv = new Ajv2020(CONFIG);

addFormats(ajv);

// ------------------------------------------------------------
// Utility functions
// ------------------------------------------------------------

function isObject(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
}

function readJson(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Schema file not found: ${filePath}`);
  }

  if (!fs.statSync(filePath).isFile()) {
    throw new Error(`Not a regular file: ${filePath}`);
  }

  const content = fs.readFileSync(filePath, "utf8");

  if (!content.trim()) {
    throw new Error(`Schema file is empty: ${filePath}`);
  }

  try {
    return JSON.parse(content);
  } catch (error) {
    throw new Error(
      `Invalid JSON in ${path.basename(filePath)}: ${error.message}`
    );
  }
}

function getSchemaFiles(directory) {
  if (!fs.existsSync(directory)) {
    throw new Error(
      `Schema directory not found: ${directory}`
    );
  }

  const entries = fs.readdirSync(directory, {
    withFileTypes: true
  });

  const files = [];

  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      if (
        entry.name === "node_modules" ||
        entry.name === ".git"
      ) {
        continue;
      }

      files.push(...getSchemaFiles(fullPath));
      continue;
    }

    if (
      entry.isFile() &&
      entry.name.endsWith(".schema.json")
    ) {
      files.push(fullPath);
    }
  }

  return files.sort();
}

// ------------------------------------------------------------
// Schema metadata validation
// ------------------------------------------------------------

function validateSchemaMetadata(schema, filePath) {
  const fileName = path.relative(
    SCHEMA_DIRECTORY,
    filePath
  );

  if (!isObject(schema)) {
    throw new Error(
      `${fileName}: Schema root must be an object.`
    );
  }

  if (schema.$schema !== DRAFT_2020_12) {
    throw new Error(
      `${fileName}: Expected JSON Schema Draft 2020-12.`
    );
  }

  if (
    typeof schema.$id !== "string" ||
    schema.$id.trim() === ""
  ) {
    throw new Error(
      `${fileName}: Schema must declare a non-empty $id.`
    );
  }

  try {
    const parsedId = new URL(schema.$id);

    if (!["http:", "https:"].includes(parsedId.protocol)) {
      throw new Error("Unsupported schema ID protocol.");
    }
  } catch {
    throw new Error(
      `${fileName}: Schema $id must be a valid absolute HTTP(S) URI.`
    );
  }

  if (
    typeof schema.title !== "string" ||
    schema.title.trim() === ""
  ) {
    throw new Error(
      `${fileName}: Schema must declare a non-empty title.`
    );
  }
}

// ------------------------------------------------------------
// Duplicate identifier validation
// ------------------------------------------------------------

function validateUniqueSchemaIds(schemaFiles) {
  const identifiers = new Map();

  for (const filePath of schemaFiles) {
    const schema = readJson(filePath);

    validateSchemaMetadata(schema, filePath);

    const existing = identifiers.get(schema.$id);

    if (existing) {
      throw new Error(
        [
          "Duplicate schema $id detected:",
          schema.$id,
          `First file: ${existing}`,
          `Second file: ${filePath}`
        ].join("\n")
      );
    }

    identifiers.set(schema.$id, filePath);
  }

  return identifiers;
}

// ------------------------------------------------------------
// Schema registration
// ------------------------------------------------------------

function registerSchema(schema, filePath) {
  const relativePath = path.relative(
    SCHEMA_DIRECTORY,
    filePath
  );

  if (schemasById.has(schema.$id)) {
    throw new Error(
      `Schema already registered: ${schema.$id}`
    );
  }

  ajv.addSchema(schema, schema.$id);

  schemasById.set(schema.$id, schema);
  schemasByFile.set(relativePath, schema.$id);

  return schema.$id;
}

// ------------------------------------------------------------
// Registry initialization
// ------------------------------------------------------------

export function initializeSchemas(options = {}) {
  const force = options.force === true;

  if (initialized && !force) {
    return getRegistryStats();
  }

  if (force) {
    ajv.removeSchema();
    schemasById.clear();
    schemasByFile.clear();
    initialized = false;
  }

  const schemaFiles = getSchemaFiles(SCHEMA_DIRECTORY);

  if (schemaFiles.length === 0) {
    throw new Error(
      "No .schema.json files found in the schema directory."
    );
  }

  validateUniqueSchemaIds(schemaFiles);

  const failures = [];

  for (const filePath of schemaFiles) {
    try {
      const schema = readJson(filePath);

      registerSchema(schema, filePath);
    } catch (error) {
      failures.push({
        file: path.relative(SCHEMA_DIRECTORY, filePath),
        message: error.message
      });
    }
  }

  if (failures.length > 0) {
    ajv.removeSchema();
    schemasById.clear();
    schemasByFile.clear();

    throw new Error(
      [
        "Schema registry initialization failed:",
        ...failures.map(
          (failure) =>
            `- ${failure.file}: ${failure.message}`
        )
      ].join("\n")
    );
  }

  initialized = true;

  return getRegistryStats();
}

// ------------------------------------------------------------
// Registry status
// ------------------------------------------------------------

export function isInitialized() {
  return initialized;
}

export function getRegistryStats() {
  return Object.freeze({
    initialized,
    schemaCount: schemasById.size,
    schemas: [...schemasByFile.keys()].sort()
  });
}

// ------------------------------------------------------------
// Schema lookup
// ------------------------------------------------------------

export function getSchema(schemaId) {
  if (!initialized) {
    initializeSchemas();
  }

  const schema = schemasById.get(schemaId);

  if (!schema) {
    throw new Error(
      `Schema not registered: ${schemaId}`
    );
  }

  return schema;
}

export function getSchemaIdByFile(fileName) {
  if (!initialized) {
    initializeSchemas();
  }

  const schemaId = schemasByFile.get(fileName);

  if (!schemaId) {
    throw new Error(
      `Schema file not registered: ${fileName}`
    );
  }

  return schemaId;
}

// ------------------------------------------------------------
// Validator lookup
// ------------------------------------------------------------

export function getValidator(schemaId) {
  if (!initialized) {
    initializeSchemas();
  }

  const validator = ajv.getSchema(schemaId);

  if (!validator) {
    throw new Error(
      `Validator not available for schema: ${schemaId}`
    );
  }

  return validator;
}

// ------------------------------------------------------------
// Data validation
// ------------------------------------------------------------

export function validateData(schemaId, data) {
  const validator = getValidator(schemaId);

  const valid = validator(data);

  return Object.freeze({
    valid,
    schemaId,
    errors: valid
      ? []
      : (validator.errors ?? []).map((error) => ({
          instancePath: error.instancePath || "/",
          schemaPath: error.schemaPath,
          keyword: error.keyword,
          message: error.message,
          params: error.params
        }))
  });
}

// ------------------------------------------------------------
// File validation
// ------------------------------------------------------------

export function validateFile(schemaId, filePath) {
  const data = readJson(
    path.resolve(filePath)
  );

  return validateData(schemaId, data);
}

// ------------------------------------------------------------
// Direct schema compilation
// ------------------------------------------------------------

export function compileSchema(schema) {
  if (!isObject(schema)) {
    throw new TypeError(
      "Schema must be a JSON object."
    );
  }

  validateSchemaMetadata(
    schema,
    path.join(SCHEMA_DIRECTORY, "inline.schema.json")
  );

  return ajv.compile(schema);
}

// ------------------------------------------------------------
// Registry shutdown
// ------------------------------------------------------------

export function resetSchemas() {
  ajv.removeSchema();

  schemasById.clear();
  schemasByFile.clear();

  initialized = false;
}

// ------------------------------------------------------------
// Default registry export
// ------------------------------------------------------------

const schemaRegistry = Object.freeze({
  initialize: initializeSchemas,
  isInitialized,
  getStats: getRegistryStats,
  getSchema,
  getSchemaIdByFile,
  getValidator,
  validate: validateData,
  validateFile,
  compile: compileSchema,
  reset: resetSchemas
});

export default schemaRegistry;

// ------------------------------------------------------------
// CLI execution
// ------------------------------------------------------------

const isDirectExecution =
  process.argv[1] &&
  path.resolve(process.argv[1]) === __filename;

if (isDirectExecution) {
  try {
    const stats = initializeSchemas();

    console.log("");
    console.log("====================================================");
    console.log(" MEDORBIT | JSON SCHEMA REGISTRY");
    console.log("====================================================");
    console.log(`Standard       : Draft 2020-12`);
    console.log(`Registered     : ${stats.schemaCount}`);
    console.log(`Status         : INITIALIZED`);
    console.log("");

    for (const schemaFile of stats.schemas) {
      console.log(`  [REGISTERED] ${schemaFile}`);
    }

    console.log("");
    console.log("Schema registry initialization passed.");
    console.log("====================================================");
    console.log("");
  } catch (error) {
    console.error("");
    console.error("SCHEMA REGISTRY INITIALIZATION FAILED");
    console.error("-------------------------------------");
    console.error(error.message);
    console.error("");

    process.exitCode = 1;
  }
}
