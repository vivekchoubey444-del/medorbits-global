import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";

// ============================================================
// MedOrbits
// File: /schemas/validate-college-fixtures.js
// Purpose: Validate synthetic college fixture records.
// Standard: JSON Schema Draft 2020-12
// ============================================================

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ROOT = path.resolve(__dirname, "..");

const SCHEMA_PATH = path.join(
  __dirname,
  "college-fixture.schema.json"
);

const FIXTURE_PATH = path.join(
  ROOT,
  "data",
  "fixtures",
  "colleges.fixture.json"
);

const REQUIRED_SCHEMA_ID =
  "https://medorbits.in/schemas/college-fixture.schema.json";

// ------------------------------------------------------------
// Logging
// ------------------------------------------------------------

function log(message = "") {
  console.log(message);
}

function fail(message) {
  throw new Error(message);
}

// ------------------------------------------------------------
// JSON file reader
// ------------------------------------------------------------

function readJson(filePath, label) {
  if (!fs.existsSync(filePath)) {
    fail(`${label} not found: ${filePath}`);
  }

  const stats = fs.statSync(filePath);

  if (!stats.isFile()) {
    fail(`${label} is not a regular file.`);
  }

  const content = fs.readFileSync(filePath, "utf8");

  if (!content.trim()) {
    fail(`${label} is empty.`);
  }

  try {
    return JSON.parse(content);
  } catch (error) {
    fail(
      `${label} contains invalid JSON: ${error.message}`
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
    fail("Schema root must be a JSON object.");
  }

  if (
    schema.$schema !==
    "https://json-schema.org/draft/2020-12/schema"
  ) {
    fail(
      "Schema must declare JSON Schema Draft 2020-12."
    );
  }

  if (
    typeof schema.$id !== "string" ||
    schema.$id.trim() === ""
  ) {
    fail("Schema must declare a non-empty $id.");
  }

  if (schema.$id !== REQUIRED_SCHEMA_ID) {
    fail(
      `Unexpected schema $id. Expected: ${REQUIRED_SCHEMA_ID}`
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
    fail("Fixture root must be a JSON object.");
  }

  if (!Array.isArray(fixture.colleges)) {
    fail('Fixture must contain a "colleges" array.');
  }

  if (fixture.colleges.length === 0) {
    fail("Fixture must contain at least one college.");
  }

  fixture.colleges.forEach((college, index) => {
    if (
      !college ||
      typeof college !== "object" ||
      Array.isArray(college)
    ) {
      fail(
        `Invalid college record at colleges[${index}].`
      );
    }

    if (
      typeof college.slug !== "string" ||
      college.slug.trim() === ""
    ) {
      fail(
        `Missing or invalid slug at colleges[${index}].`
      );
    }
  });
}

// ------------------------------------------------------------
// Duplicate slug validation
// ------------------------------------------------------------

function validateUniqueSlugs(colleges) {
  const slugMap = new Map();

  for (const [index, college] of colleges.entries()) {
    const slug = college.slug.trim();

    if (!slugMap.has(slug)) {
      slugMap.set(slug, []);
    }

    slugMap.get(slug).push(index);
  }

  const duplicates = [...slugMap.entries()]
    .filter(([, indexes]) => indexes.length > 1);

  if (duplicates.length > 0) {
    const details = duplicates
      .map(([slug, indexes]) => {
        const positions = indexes
          .map((index) => `colleges[${index}]`)
          .join(", ");

        return `${slug} (${positions})`;
      })
      .join("; ");

    fail(`Duplicate college slugs detected: ${details}`);
  }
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

  log("");
  log("College fixture schema validation failed:");

  for (const error of validateFixture.errors ?? []) {
    const location = error.instancePath || "/";
    const keyword = error.keyword || "validation";
    const message = error.message || "Validation failed";

    log(`  Path    : ${location}`);
    log(`  Rule    : ${keyword}`);
    log(`  Message : ${message}`);

    if (error.params) {
      log(
        `  Details : ${JSON.stringify(error.params)}`
      );
    }

    log("");
  }

  return false;
}

// ------------------------------------------------------------
// Main validation
// ------------------------------------------------------------

function validate() {
  log("");
  log("====================================================");
  log(" MEDORBITS | COLLEGE FIXTURE VALIDATOR");
  log("====================================================");
  log("");

  log("[1/5] Loading college fixture schema...");

  const schema = readJson(
    SCHEMA_PATH,
    "College fixture schema"
  );

  log("[2/5] Validating schema metadata...");

  validateSchemaMetadata(schema);

  log(`      Schema ID: ${schema.$id}`);

  log("[3/5] Loading college fixture data...");

  const fixture = readJson(
    FIXTURE_PATH,
    "College fixture"
  );

  log("[4/5] Checking fixture structure...");

  validateFixtureStructure(fixture);

  log(
    `      College records: ${fixture.colleges.length}`
  );

  log("[5/5] Running Draft 2020-12 validation...");

  const schemaValid = validateAgainstSchema(
    schema,
    fixture
  );

  if (!schemaValid) {
    return false;
  }

  log("      JSON Schema validation: PASSED");

  log("Checking duplicate college slugs...");

  validateUniqueSlugs(fixture.colleges);

  log("      Duplicate slug check: PASSED");

  log("");
  log("====================================================");
  log(" COLLEGE FIXTURE VALIDATION PASSED");
  log("====================================================");
  log(`Schema ID       : ${schema.$id}`);
  log("Schema standard : Draft 2020-12");
  log(`College records : ${fixture.colleges.length}`);
  log("Structure       : PASSED");
  log("Schema rules    : PASSED");
  log("Unique slugs    : PASSED");
  log("====================================================");
  log("");

  return true;
}

// ------------------------------------------------------------
// Execution
// ------------------------------------------------------------

try {
  const success = validate();

  if (!success) {
    process.exitCode = 1;
  }
} catch (error) {
  console.error("");
  console.error("COLLEGE FIXTURE VALIDATION ERROR");
  console.error("--------------------------------");
  console.error(error.message);
  console.error("");

  process.exitCode = 1;
}
