import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";

// ============================================================
// MedOrbits
// File: /schemas/validate-application-fixtures.js
//
// Purpose:
// Validate synthetic application fixtures against the
// application fixture JSON Schema.
//
// Standard: JSON Schema Draft 2020-12
// ============================================================

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ROOT = path.resolve(__dirname, "..");

const SCHEMA_PATH = path.join(
  __dirname,
  "application-fixture.schema.json"
);

const FIXTURE_PATH = path.join(
  ROOT,
  "data",
  "fixtures",
  "applications.fixture.json"
);

// ------------------------------------------------------------
// JSON file reader
// ------------------------------------------------------------

function readJson(filePath, label) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`${label} not found: ${filePath}`);
  }

  const stats = fs.statSync(filePath);

  if (!stats.isFile()) {
    throw new Error(`${label} is not a regular file.`);
  }

  const content = fs.readFileSync(filePath, "utf8");

  if (!content.trim()) {
    throw new Error(`${label} is empty.`);
  }

  try {
    return JSON.parse(content);
  } catch (error) {
    throw new Error(
      `Invalid JSON in ${label}: ${error.message}`
    );
  }
}

// ------------------------------------------------------------
// Schema metadata validation
// ------------------------------------------------------------

function validateSchemaMetadata(schema) {
  if (
    !schema ||
    typeof schema !== "object" ||
    Array.isArray(schema)
  ) {
    throw new Error(
      "Application fixture schema must be a JSON object."
    );
  }

  if (
    schema.$schema !==
    "https://json-schema.org/draft/2020-12/schema"
  ) {
    throw new Error(
      "Application fixture schema must declare JSON Schema Draft 2020-12."
    );
  }

  if (
    typeof schema.$id !== "string" ||
    schema.$id.trim() === ""
  ) {
    throw new Error(
      "Application fixture schema must declare a non-empty $id."
    );
  }
}

// ------------------------------------------------------------
// Fixture structure validation
// ------------------------------------------------------------

function validateFixtureStructure(fixture) {
  if (
    !fixture ||
    typeof fixture !== "object" ||
    Array.isArray(fixture)
  ) {
    throw new Error(
      "Application fixture root must be a JSON object."
    );
  }

  if (!Array.isArray(fixture.applications)) {
    throw new Error(
      'Application fixture must contain an "applications" array.'
    );
  }

  if (fixture.applications.length === 0) {
    throw new Error(
      "Application fixture must contain at least one application record."
    );
  }

  fixture.applications.forEach((application, index) => {
    if (
      !application ||
      typeof application !== "object" ||
      Array.isArray(application)
    ) {
      throw new Error(
        `Invalid application record at applications[${index}].`
      );
    }
  });
}

// ------------------------------------------------------------
// JSON Schema validation
// ------------------------------------------------------------

function validateAgainstSchema(schema, fixture) {
  const ajv = new Ajv2020({
    allErrors: true,
    strict: true,
    validateFormats: true,
    verbose: true
  });

  addFormats(ajv);

  const validateFixture = ajv.compile(schema);
  const valid = validateFixture(fixture);

  if (valid) {
    return true;
  }

  console.error("");
  console.error("Application fixture validation failed:");
  console.error("");

  for (const error of validateFixture.errors ?? []) {
    console.error(`Path: ${error.instancePath || "/"}`);
    console.error(`Rule: ${error.keyword}`);
    console.error(`Error: ${error.message}`);

    if (error.params) {
      console.error(
        `Details: ${JSON.stringify(error.params)}`
      );
    }

    console.error("");
  }

  return false;
}

// ------------------------------------------------------------
// Main validation process
// ------------------------------------------------------------

function main() {
  console.log("");
  console.log("====================================================");
  console.log(" MEDORBIT | APPLICATION FIXTURE VALIDATOR");
  console.log("====================================================");
  console.log("");

  console.log("[1/4] Loading application fixture schema...");

  const schema = readJson(
    SCHEMA_PATH,
    "Application fixture schema"
  );

  console.log("[2/4] Validating schema metadata...");

  validateSchemaMetadata(schema);

  console.log(`      Schema ID: ${schema.$id}`);

  console.log("[3/4] Loading application fixture data...");

  const fixture = readJson(
    FIXTURE_PATH,
    "Application fixture"
  );

  console.log("[4/4] Validating fixture structure...");

  validateFixtureStructure(fixture);

  console.log(
    `      Application records: ${fixture.applications.length}`
  );

  console.log("Running Draft 2020-12 schema validation...");

  const valid = validateAgainstSchema(schema, fixture);

  if (!valid) {
    return false;
  }

  console.log("");
  console.log("====================================================");
  console.log(" APPLICATION FIXTURE VALIDATION PASSED");
  console.log("====================================================");
  console.log(`Schema ID          : ${schema.$id}`);
  console.log("Schema standard    : Draft 2020-12");
  console.log(`Validated records  : ${fixture.applications.length}`);
  console.log("Fixture structure  : PASSED");
  console.log("Schema validation  : PASSED");
  console.log("====================================================");
  console.log("");

  return true;
}

// ------------------------------------------------------------
// Execution entry point
// ------------------------------------------------------------

try {
  const success = main();

  if (!success) {
    process.exitCode = 1;
  }
} catch (error) {
  console.error("");
  console.error("APPLICATION FIXTURE VALIDATION ERROR");
  console.error("------------------------------------");
  console.error(error.message);
  console.error("");

  process.exitCode = 1;
}
