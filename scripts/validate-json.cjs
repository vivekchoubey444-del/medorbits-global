#!/usr/bin/env node
"use strict";

/**
 * MedOrbits Global
 * File: scripts/validate-json.cjs
 * Version: 2.0.0
 *
 * Purpose:
 *   Recursively validate JSON files without executing repository code.
 *
 * Usage:
 *   node scripts/validate-json.cjs
 *   node scripts/validate-json.cjs config
 *   node scripts/validate-json.cjs data
 *   node scripts/validate-json.cjs config/app.json
 *
 * Exit codes:
 *   0 = All discovered JSON files are valid.
 *   1 = Validation errors found.
 *   2 = Invalid invocation or fatal configuration error.
 */

const fs = require("node:fs");
const path = require("node:path");
const { TextDecoder } = require("node:util");

const ROOT = fs.realpathSync(process.cwd());

const SCRIPT_NAME = "MedOrbits JSON Validator";
const VERSION = "2.0.0";

const EXCLUDED_DIRS = new Set([
  ".git",
  "node_modules",
  ".venv",
  "venv",
  "__pycache__",
  "dist",
  "build",
  "coverage",
  ".next",
  ".nuxt",
  ".output",
  "vendor",
  "tmp",
  "temp",
]);

const decoder = new TextDecoder("utf-8", {
  fatal: true,
  ignoreBOM: true,
});

const errors = [];
const warnings = [];

let validated = 0;
let discovered = 0;
let skipped = 0;

function relativePath(target) {
  return path.relative(ROOT, target) || ".";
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

function reportError(file, message) {
  errors.push({
    file: relativePath(file),
    message,
  });
}

function reportWarning(file, message) {
  warnings.push({
    file: relativePath(file),
    message,
  });
}

function getSourceLocation(source, position) {
  const safePosition = Math.max(
    0,
    Math.min(position, source.length)
  );

  const before = source.slice(0, safePosition);
  const lines = before.split("\n");

  return {
    line: lines.length,
    column: lines[lines.length - 1].length + 1,
    context: source.slice(
      Math.max(0, safePosition - 60),
      Math.min(source.length, safePosition + 60)
    ),
  };
}

function parseJsonError(error, source) {
  const match = /position\s+(\d+)/i.exec(error.message);

  if (!match) {
    return {
      message: error.message,
    };
  }

  const position = Number(match[1]);
  const location = getSourceLocation(source, position);

  return {
    message: error.message,
    line: location.line,
    column: location.column,
    context: JSON.stringify(location.context),
  };
}

function shouldSkipDirectory(entry) {
  if (!entry.isDirectory()) {
    return false;
  }

  return (
    EXCLUDED_DIRS.has(entry.name) ||
    (
      entry.name.startsWith(".") &&
      entry.name !== ".well-known"
    )
  );
}

function validateFile(file) {
  discovered++;

  let buffer;

  try {
    buffer = fs.readFileSync(file);
  } catch (error) {
    reportError(file, `Cannot read file: ${error.message}`);
    return;
  }

  let source;

  try {
    source = decoder.decode(buffer);
  } catch (error) {
    reportError(file, `Invalid UTF-8 encoding: ${error.message}`);
    return;
  }

  // Remove UTF-8 BOM before JSON parsing.
  if (source.charCodeAt(0) === 0xFEFF) {
    source = source.slice(1);
  }

  if (!source.trim()) {
    reportError(file, "JSON file is empty.");
    return;
  }

  try {
    JSON.parse(source);

    validated++;

    console.log(`PASS: ${relativePath(file)}`);
  } catch (error) {
    const details = parseJsonError(error, source);

    reportError(
      file,
      details.line
        ? `${details.message} (line ${details.line}, column ${details.column})`
        : details.message
    );

    if (details.line) {
      console.error(
        `  Location: line ${details.line}, column ${details.column}`
      );

      console.error(`  Context: ${details.context}`);
    }
  }
}

function walk(directory) {
  let entries;

  try {
    entries = fs.readdirSync(directory, {
      withFileTypes: true,
    });
  } catch (error) {
    reportError(directory, `Cannot read directory: ${error.message}`);
    return;
  }

  // Stable output regardless of filesystem enumeration order.
  entries.sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    const file = path.join(directory, entry.name);

    if (entry.isSymbolicLink()) {
      skipped++;
      reportWarning(file, "Symbolic link skipped.");
      continue;
    }

    if (entry.isDirectory()) {
      if (shouldSkipDirectory(entry)) {
        skipped++;
        continue;
      }

      walk(file);
      continue;
    }

    if (!entry.isFile()) {
      skipped++;
      continue;
    }

    if (!entry.name.toLowerCase().endsWith(".json")) {
      skipped++;
      continue;
    }

    validateFile(file);
  }
}

function validateTarget(target) {
  const absolute = path.resolve(ROOT, target);

  if (!isInsideRoot(absolute)) {
    reportError(
      absolute,
      "Target resolves outside the repository root."
    );
    return;
  }

  let stats;

  try {
    stats = fs.lstatSync(absolute);
  } catch (error) {
    reportError(absolute, `Target does not exist: ${error.message}`);
    return;
  }

  if (stats.isSymbolicLink()) {
    reportError(absolute, "Symbolic-link targets are not allowed.");
    return;
  }

  if (stats.isDirectory()) {
    walk(absolute);
    return;
  }

  if (stats.isFile() && absolute.toLowerCase().endsWith(".json")) {
    validateFile(absolute);
    return;
  }

  reportError(
    absolute,
    "Target must be a directory or a .json file."
  );
}

function printSummary() {
  console.log(`\n${SCRIPT_NAME} v${VERSION}`);
  console.log("----------------------------------------");
  console.log(`Discovered: ${discovered}`);
  console.log(`Validated:  ${validated}`);
  console.log(`Skipped:    ${skipped}`);
  console.log(`Warnings:   ${warnings.length}`);
  console.log(`Errors:     ${errors.length}`);

  if (warnings.length > 0) {
    console.log("\nWarnings:");

    for (const warning of warnings) {
      console.warn(
        `WARN: ${warning.file}: ${warning.message}`
      );
    }
  }

  if (errors.length > 0) {
    console.error("\nValidation failures:");

    for (const error of errors) {
      console.error(
        `FAIL: ${error.file}: ${error.message}`
      );
    }

    console.error("\nJSON validation failed.");
    return;
  }

  console.log("\nAll discovered JSON files are valid.");
}

function main() {
  console.log(`${SCRIPT_NAME} v${VERSION}\n`);

  const targets = process.argv.slice(2);

  if (targets.length > 1) {
    console.error("Usage: node scripts/validate-json.cjs [path]");
    process.exitCode = 2;
    return;
  }

  if (targets.length === 0) {
    walk(ROOT);
  } else {
    validateTarget(targets[0]);
  }

  printSummary();

  if (errors.length > 0) {
    process.exitCode = 1;
  }
}

try {
  main();
} catch (error) {
  console.error(`FATAL: ${error.stack || error.message}`);
  process.exitCode = 2;
}
