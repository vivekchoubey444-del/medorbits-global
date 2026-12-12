#!/usr/bin/env node

/**
 * =============================================================================
 * MEDORBITS -- TYPESCRIPT VALIDATION ENGINE
 * =============================================================================
 *
 * File: .github/scripts/check-typescript.mjs
 * Policy: MO-CI-TYPESCRIPT-001
 * Version: 1.0.0
 *
 * Purpose:
 *   Validate TypeScript files without failing JavaScript-only repositories
 *   with TS18003.
 *
 * Behavior:
 *   1. Discover TypeScript source files.
 *   2. Ignore generated and dependency directories.
 *   3. Run the configured TypeScript compiler when inputs exist.
 *   4. Report a successful skip when no inputs exist.
 *
 * =============================================================================
 */

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const ROOT = process.cwd();

const EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".mts",
  ".cts"
]);

const EXCLUDED = new Set([
  ".git",
  "node_modules",
  "vendor",
  "dist",
  "build",
  "coverage",
  ".next",
  ".nuxt",
  ".output",
  ".vercel",
  "generated",
  "tmp",
  "temp",
  "mobile"
]);

const CONFIG = path.join(ROOT, "tsconfig.json");

function discover(directory, results = []) {
  let entries;

  try {
    entries = fs.readdirSync(directory, {
      withFileTypes: true
    });
  } catch (error) {
    throw new Error(
      `Cannot inspect directory ${directory}: ${error.message}`
    );
  }

  for (const entry of entries) {
    const absolute = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      if (EXCLUDED.has(entry.name)) {
        continue;
      }

      discover(absolute, results);
      continue;
    }

    if (!entry.isFile()) {
      continue;
    }

    if (EXTENSIONS.has(path.extname(entry.name))) {
      results.push(absolute);
    }
  }

  return results;
}

function runTypeScriptCompiler() {
  const executable = process.platform === "win32"
    ? "tsc.cmd"
    : "tsc";

  const localCompiler = path.join(
    ROOT,
    "node_modules",
    ".bin",
    executable
  );

  if (!fs.existsSync(localCompiler)) {
    throw new Error(
      "TypeScript compiler not found. Install the TypeScript devDependency."
    );
  }

  const result = spawnSync(
    localCompiler,
    [
      "--noEmit",
      "--project",
      CONFIG
    ],
    {
      cwd: ROOT,
      stdio: "inherit",
      shell: process.platform === "win32"
    }
  );

  if (result.error) {
    throw result.error;
  }

  if (result.status !== 0) {
    process.exitCode = result.status ?? 1;
  }
}

function main() {
  console.log("\nMedOrbits TypeScript Validation");
  console.log("--------------------------------");

  if (!fs.existsSync(CONFIG)) {
    throw new Error("tsconfig.json does not exist.");
  }

  const files = discover(ROOT);

  if (files.length === 0) {
    console.log(
      "No TypeScript source files found."
    );

    console.log(
      "TypeScript validation skipped: JavaScript-only repository."
    );

    console.log(
      "Result: PASS (no TypeScript inputs)."
    );

    return;
  }

  console.log(
    `Discovered ${files.length} TypeScript file(s).`
  );

  for (const file of files) {
    console.log(
      `  - ${path.relative(ROOT, file)}`
    );
  }

  runTypeScriptCompiler();
}

try {
  main();
} catch (error) {
  console.error(
    `TypeScript validation failed: ${error.message}`
  );

  process.exitCode = 1;
}
