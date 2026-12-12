#!/usr/bin/env node

/**
 * =============================================================================
 * MedOrbits -- Python Source Validation Utility
 * File: .github/scripts/validate-python.js
 * Version: 1.0.0
 *
 * Purpose:
 *   Validate Python source files through a Node.js entry point.
 *
 * Validation:
 *   - Discovers tracked .py and .pyi files.
 *   - Checks file existence and regular-file status.
 *   - Rejects symbolic links.
 *   - Validates UTF-8 and Python source encoding.
 *   - Parses Python syntax using ast.parse().
 *   - Supports Python type comments.
 *   - Reports GitHub Actions annotations.
 *   - Produces a validation summary.
 *
 * Requirements:
 *   - Node.js 22+
 *   - Python 3.10+
 *   - Git
 *
 * Security:
 *   - Read-only validation.
 *   - Does not execute Python application code.
 *   - Does not modify repository files.
 *   - No third-party npm dependencies.
 * =============================================================================
 */

import { spawnSync } from "node:child_process";
import {
  lstatSync,
  readFileSync,
} from "node:fs";
import path from "node:path";
import process from "node:process";

const VERSION = "1.0.0";

const ROOT = process.cwd();

const PYTHON_EXECUTABLE =
  process.env.PYTHON || "python";

const FILE_PATTERNS = [
  "*.py",
  "*.pyi",
];

const MAX_BUFFER = 16 * 1024 * 1024;

const EXIT_CODES = {
  SUCCESS: 0,
  VALIDATION_FAILURE: 1,
  CONFIGURATION_ERROR: 2,
};

const PYTHON_VALIDATOR = String.raw`
import ast
import os
import sys
import tokenize
import traceback

def escape_property(value):
    return (
        str(value)
        .replace("%", "%25")
        .replace("\r", "%0D")
        .replace("\n", "%0A")
        .replace(":", "%3A")
        .replace(",", "%2C")
    )

def validate_file(filename):
    try:
        if not os.path.isfile(filename):
            raise FileNotFoundError(
                "Python source file is missing."
            )

        if os.path.islink(filename):
            raise ValueError(
                "Symbolic links are not accepted."
            )

        with tokenize.open(filename) as source_file:
            source = source_file.read()

        ast.parse(
            source,
            filename=filename,
            type_comments=True,
        )

        return None

    except Exception as error:
        return str(error)

def main():
    filenames = sys.argv[1:]

    if not filenames:
        print("No Python files were supplied.")
        return 0

    errors = []
    validated = 0

    for filename in filenames:
        error = validate_file(filename)

        if error is None:
            validated += 1
            continue

        errors.append((filename, error))

    for filename, error in errors:
        annotation = escape_property(error)
        file_property = escape_property(filename)

        print(
            "::error file={0}::{1}".format(
                file_property,
                annotation,
            )
        )

    print("")
    print("PYTHON SOURCE VALIDATION")
    print("=" * 60)
    print("Discovered files : {}".format(len(filenames)))
    print("Validated files  : {}".format(validated))
    print("Failed files     : {}".format(len(errors)))
    print("=" * 60)

    return 1 if errors else 0

if __name__ == "__main__":
    sys.exit(main())
`;

function log(message) {
  process.stdout.write(`${message}\n`);
}

function logError(message) {
  process.stderr.write(`${message}\n`);
}

function escapeWorkflowMessage(value) {
  return String(value)
    .replaceAll("%", "%25")
    .replaceAll("\r", "%0D")
    .replaceAll("\n", "%0A");
}

function run(command, args, options = {}) {
  return spawnSync(command, args, {
    cwd: ROOT,
    encoding: null,
    maxBuffer: MAX_BUFFER,
    ...options,
  });
}

function discoverPythonFiles() {
  const result = run("git", [
    "ls-files",
    "-z",
    "--",
    ...FILE_PATTERNS,
  ]);

  if (result.error) {
    throw new Error(
      `Unable to execute Git: ${result.error.message}`,
    );
  }

  if (result.status !== 0) {
    throw new Error(
      result.stderr?.toString("utf8") ||
      "Git file discovery failed.",
    );
  }

  return result.stdout
    .toString("utf8")
    .split("\0")
    .filter(Boolean);
}

function inspectFiles(filenames) {
  const valid = [];
  const errors = [];

  for (const filename of filenames) {
    const absolutePath = path.resolve(ROOT, filename);

    if (
      absolutePath !== ROOT &&
      !absolutePath.startsWith(ROOT + path.sep)
    ) {
      errors.push({
        filename,
        message: "File resolves outside the repository.",
      });
      continue;
    }

    try {
      const information = lstatSync(absolutePath);

      if (information.isSymbolicLink()) {
        errors.push({
          filename,
          message: "Tracked Python file is a symbolic link.",
        });
        continue;
      }

      if (!information.isFile()) {
        errors.push({
          filename,
          message: "Tracked Python file is not a regular file.",
        });
        continue;
      }

      // Detect unreadable files before invoking Python.
      readFileSync(absolutePath);

      valid.push(absolutePath);
    } catch (error) {
      errors.push({
        filename,
        message: error.message,
      });
    }
  }

  return { valid, errors };
}

function validateWithPython(files) {
  if (files.length === 0) {
    return {
      status: 0,
      stdout: "No readable Python files to validate.\n",
      stderr: "",
    };
  }

  const result = run(
    PYTHON_EXECUTABLE,
    [
      "-c",
      PYTHON_VALIDATOR,
      ...files,
    ],
    {
      encoding: "utf8",
      maxBuffer: MAX_BUFFER,
    },
  );

  if (result.error) {
    throw new Error(
      `Unable to execute Python: ${result.error.message}`,
    );
  }

  return {
    status: result.status,
    stdout: result.stdout || "",
    stderr: result.stderr || "",
  };
}

function publishSummary({
  discovered,
  validated,
  failed,
}) {
  const summary = [
    "",
    "## MedOrbits -- Python Validation",
    "",
    "| Metric | Result |",
    "|---|---:|",
    `| Validator version | ${VERSION} |`,
    `| Python files discovered | ${discovered} |`,
    `| Files validated | ${validated} |`,
    `| Files failed | ${failed} |`,
    `| Result | ${failed === 0 ? "PASSED" : "FAILED"} |`,
    "",
  ].join("\n");

  const summaryFile = process.env.GITHUB_STEP_SUMMARY;

  if (!summaryFile) {
    log(summary);
    return;
  }

  // Append the summary without invoking a shell.
  const { appendFileSync } = requireFileSystem();

  appendFileSync(summaryFile, summary, {
    encoding: "utf8",
  });
}

function requireFileSystem() {
  return {
    appendFileSync: (
      awaitlessAppendFileSync
    ),
  };
}

// Load the append function without external dependencies.
import { appendFileSync } from "node:fs";

const awaitlessAppendFileSync = appendFileSync;

function main() {
  log("=".repeat(68));
  log("MEDORBITS PYTHON VALIDATION");
  log("=".repeat(68));
  log(`Validator version: ${VERSION}`);
  log(`Repository root: ${ROOT}`);
  log(`Python executable: ${PYTHON_EXECUTABLE}`);
  log("");

  let filenames;

  try {
    filenames = discoverPythonFiles();
  } catch (error) {
    logError(
      `::error::${escapeWorkflowMessage(error.message)}`,
    );

    return EXIT_CODES.CONFIGURATION_ERROR;
  }

  log(`Discovered Python files: ${filenames.length}`);

  const inspection = inspectFiles(filenames);

  for (const error of inspection.errors) {
    logError(
      `::error file=${escapeWorkflowMessage(error.filename)}::` +
      escapeWorkflowMessage(error.message),
    );
  }

  let pythonResult;

  try {
    pythonResult = validateWithPython(inspection.valid);
  } catch (error) {
    logError(
      `::error::${escapeWorkflowMessage(error.message)}`,
    );

    return EXIT_CODES.CONFIGURATION_ERROR;
  }

  if (pythonResult.stdout) {
    log(pythonResult.stdout.trimEnd());
  }

  if (pythonResult.stderr) {
    logError(pythonResult.stderr.trimEnd());
  }

  const failed =
    inspection.errors.length +
    (pythonResult.status === 0 ? 0 : 1);

  const validated =
    pythonResult.status === 0
      ? inspection.valid.length
      : 0;

  try {
    publishSummary({
      discovered: filenames.length,
      validated,
      failed,
    });
  } catch (error) {
    logError(
      `::warning::Unable to publish summary: ${escapeWorkflowMessage(error.message)}`,
    );
  }

  if (failed > 0) {
    logError("::error::Python validation failed.");
    return EXIT_CODES.VALIDATION_FAILURE;
  }

  log("");
  log("SUCCESS: All tracked Python files passed validation.");

  return EXIT_CODES.SUCCESS;
}

process.exitCode = main();
