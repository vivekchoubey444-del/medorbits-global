/**
 * MedOrbits -- OpenAPI Version Checker
 * File: /openai/scripts/check-api-version.js
 *
 * Purpose:
 * - Verify that openapi.yaml exists.
 * - Detect the OpenAPI specification version.
 * - Extract API title and API version.
 * - Display the last modified timestamp.
 * - Validate required metadata.
 * - Return a non-zero exit code when validation fails.
 *
 * Runtime:
 * - Node.js >= 22
 * - ES Modules
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const OPENAPI_FILE = path.resolve(
  __dirname,
  "../openapi.yaml"
);

const SUPPORTED_OPENAPI_VERSIONS = new Set([
  "3.0.0",
  "3.0.1",
  "3.0.2",
  "3.0.3",
  "3.1.0",
  "3.1.1"
]);

const REQUIRED_METADATA = Object.freeze([
  "openapi",
  "title",
  "version"
]);

/**
 * Reads the OpenAPI specification file.
 *
 * @returns {string}
 */
function readSpecification() {
  if (!fs.existsSync(OPENAPI_FILE)) {
    throw new Error(
      "openapi.yaml is missing. Run npm run download:openapi."
    );
  }

  const stats = fs.statSync(OPENAPI_FILE);

  if (!stats.isFile()) {
    throw new Error("OpenAPI specification path is not a file.");
  }

  return fs.readFileSync(OPENAPI_FILE, "utf8");
}

/**
 * Extracts a top-level scalar YAML property.
 *
 * This lightweight parser supports the simple scalar metadata
 * fields used in the OpenAPI header. It is not a full YAML parser.
 *
 * @param {string} content
 * @param {string} key
 * @returns {string | null}
 */
function extractTopLevelValue(content, key) {
  const escapedKey = key.replace(
    /[.*+?^${}()|[\]\\]/g,
    "\\$&"
  );

  const expression = new RegExp(
    `^${escapedKey}:\\s*(.*?)\\s*(?:#.*)?$`,
    "m"
  );

  const match = content.match(expression);

  if (!match) {
    return null;
  }

  const value = match[1].trim();

  if (!value || value === "null" || value === "~") {
    return null;
  }

  return value.replace(/^(['"])(.*)\1$/, "$2");
}

/**
 * Extracts API metadata from the specification.
 *
 * @param {string} content
 * @returns {{
 *   openapi: string | null,
 *   title: string | null,
 *   version: string | null
 * }}
 */
function extractMetadata(content) {
  const infoMatch = content.match(/^info:\s*(?:#.*)?$/m);

  if (!infoMatch) {
    return {
      openapi: extractTopLevelValue(content, "openapi"),
      title: null,
      version: null
    };
  }

  const infoStart = infoMatch.index + infoMatch[0].length;
  const remaining = content.slice(infoStart);

  const infoEndMatch = remaining.match(
    /^(?=\S|\s*#\s*[^#])/m
  );

  const infoBlock = infoEndMatch
    ? remaining.slice(0, infoEndMatch.index)
    : remaining;

  const titleMatch = infoBlock.match(
    /^\s{2}title:\s*(.*?)\s*(?:#.*)?$/m
  );

  const versionMatch = infoBlock.match(
    /^\s{2}version:\s*(.*?)\s*(?:#.*)?$/m
  );

  return {
    openapi: extractTopLevelValue(content, "openapi"),
    title: titleMatch?.[1]?.trim().replace(/^(['"])(.*)\1$/, "$2") || null,
    version: versionMatch?.[1]?.trim().replace(/^(['"])(.*)\1$/, "$2") || null
  };
}

/**
 * Validates extracted metadata.
 *
 * @param {ReturnType<typeof extractMetadata>} metadata
 * @returns {string[]}
 */
function validateMetadata(metadata) {
  const errors = [];

  for (const field of REQUIRED_METADATA) {
    if (!metadata[field]) {
      errors.push(`Required metadata field "${field}" was not detected.`);
    }
  }

  if (
    metadata.openapi &&
    !SUPPORTED_OPENAPI_VERSIONS.has(metadata.openapi)
  ) {
    errors.push(
      `Unsupported OpenAPI specification version: ${metadata.openapi}`
    );
  }

  if (
    metadata.version &&
    !/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(metadata.version)
  ) {
    errors.push(
      `API version "${metadata.version}" does not follow semantic versioning.`
    );
  }

  return errors;
}

/**
 * Formats the specification file's modification time.
 *
 * @returns {string}
 */
function getLastModified() {
  return fs.statSync(OPENAPI_FILE).mtime.toISOString();
}

/**
 * Main execution.
 */
function main() {
  try {
    const content = readSpecification();

    if (!content.trim()) {
      throw new Error("openapi.yaml is empty.");
    }

    const metadata = extractMetadata(content);
    const errors = validateMetadata(metadata);

    console.log("\nMedOrbits -- OpenAPI Specification Check");
    console.log("========================================");
    console.log(
      `Specification: ${metadata.openapi ?? "unknown"}`
    );
    console.log(
      `API title:     ${metadata.title ?? "not detected"}`
    );
    console.log(
      `API version:   ${metadata.version ?? "not detected"}`
    );
    console.log(
      `Last modified: ${getLastModified()}`
    );

    if (errors.length > 0) {
      console.error("\nValidation failed:");

      for (const error of errors) {
        console.error(`- ${error}`);
      }

      process.exitCode = 1;
      return;
    }

    console.log("\nOpenAPI metadata validation passed.");
  } catch (error) {
    console.error(
      "\nOpenAPI version check failed:",
      error instanceof Error ? error.message : String(error)
    );

    process.exitCode = 1;
  }
}

main();
