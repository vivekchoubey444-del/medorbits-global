/**
 * MedOrbits -- OpenAPI Specification Validator
 * File: /openai/scripts/validate-openapi.js
 *
 * Purpose:
 * - Verify that openapi.yaml exists and is readable.
 * - Check required OpenAPI 3.x metadata.
 * - Validate info and paths sections.
 * - Use Swagger Parser for full validation when installed.
 * - Fall back to basic structural validation when unavailable.
 * - Return a non-zero exit code when validation fails.
 *
 * Runtime:
 * - Node.js >= 22
 * - ES Modules
 */

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CONFIG = Object.freeze({
  file: path.resolve(__dirname, "../openapi.yaml"),
  parserPackage: "@apidevtools/swagger-parser"
});

/**
 * Check that the specification file exists and is readable.
 *
 * @returns {string}
 */
function readSpecification() {
  if (!fs.existsSync(CONFIG.file)) {
    throw new Error(
      "openapi.yaml not found. Run npm run download:openapi."
    );
  }

  const stats = fs.statSync(CONFIG.file);

  if (!stats.isFile()) {
    throw new Error("OpenAPI specification path is not a file.");
  }

  const content = fs.readFileSync(CONFIG.file, "utf8");

  if (!content.trim()) {
    throw new Error("OpenAPI specification file is empty.");
  }

  return content;
}

/**
 * Perform basic structural checks.
 *
 * This is not a replacement for full YAML/OpenAPI validation.
 *
 * @param {string} content
 * @returns {{ version: string }}
 */
function validateBasicStructure(content) {
  const versionMatch = content.match(
    /^openapi:\s*["']?(3\.\d+\.\d+)["']?\s*(?:#.*)?$/m
  );

  if (!versionMatch) {
    throw new Error(
      "The file does not declare a valid OpenAPI 3.x version."
    );
  }

  const infoMatch = content.match(
    /^info:\s*(?:#.*)?$/m
  );

  if (!infoMatch) {
    throw new Error("OpenAPI info section is missing.");
  }

  const pathsMatch = content.match(
    /^paths:\s*(?:#.*)?$/m
  );

  if (!pathsMatch) {
    throw new Error("OpenAPI paths section is missing.");
  }

  const infoStart = infoMatch.index + infoMatch[0].length;
  const remaining = content.slice(infoStart);

  const infoEnd = remaining.search(/^\S/m);
  const infoBlock = infoEnd === -1
    ? remaining
    : remaining.slice(0, infoEnd);

  if (!/^\s{2}title:\s*\S+/m.test(infoBlock)) {
    throw new Error("OpenAPI info.title is missing.");
  }

  if (!/^\s{2}version:\s*\S+/m.test(infoBlock)) {
    throw new Error("OpenAPI info.version is missing.");
  }

  return {
    version: versionMatch[1]
  };
}

/**
 * Load Swagger Parser without requiring it to be installed.
 *
 * @returns {object | null}
 */
function loadSwaggerParser() {
  try {
    return require(CONFIG.parserPackage);
  } catch (error) {
    if (
      error.code === "MODULE_NOT_FOUND" &&
      error.message.includes(CONFIG.parserPackage)
    ) {
      return null;
    }

    throw error;
  }
}

/**
 * Run full validation with Swagger Parser.
 *
 * @param {object} parserModule
 * @returns {Promise<object>}
 */
async function validateWithSwaggerParser(parserModule) {
  const SwaggerParser =
    parserModule.default ?? parserModule;

  if (
    !SwaggerParser ||
    typeof SwaggerParser.validate !== "function"
  ) {
    throw new Error(
      "Swagger Parser is installed but does not expose validate()."
    );
  }

  return SwaggerParser.validate(CONFIG.file);
}

/**
 * Main validation workflow.
 */
async function main() {
  console.log("\nMedOrbits -- OpenAPI Specification Validation");
  console.log("=============================================");

  const content = readSpecification();

  const metadata = validateBasicStructure(content);

  console.log(
    `Basic structure: passed (OpenAPI ${metadata.version})`
  );

  const parser = loadSwaggerParser();

  if (!parser) {
    console.warn(
      "\nSwagger Parser is not installed."
    );

    console.warn(
      "Only basic structural checks were performed."
    );

    console.warn(
      "Install it with: npm install --save-dev @apidevtools/swagger-parser"
    );

    console.log("\nBasic OpenAPI checks passed.");

    return;
  }

  const api = await validateWithSwaggerParser(parser);

  console.log(
    `\nFull OpenAPI validation passed: ${api.info?.title || "Untitled API"}`
  );

  console.log(
    `API version: ${api.info?.version || "not specified"}`
  );

  console.log("Swagger Parser validation completed successfully.");
}

/**
 * Execute and handle validation errors.
 */
main().catch((error) => {
  console.error("\nOpenAPI validation failed:");

  console.error(
    error instanceof Error
      ? error.message
      : String(error)
  );

  if (error?.details?.length) {
    for (const detail of error.details) {
      console.error(
        `- ${detail.message ?? String(detail)}`
      );
    }
  }

  process.exitCode = 1;
});
