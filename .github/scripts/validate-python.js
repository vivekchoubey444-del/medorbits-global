
#!/usr/bin/env node

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * PYTHON SOURCE VALIDATION UTILITY
 * =============================================================================
 *
 * File           : /.github/scripts/validate-python.js
 * Version        : 2.0.0
 * Policy         : MO-PYTHON-SOURCE-VALIDATION-001
 * Status         : ACTIVE
 * Classification : Code Quality / Repository Integrity
 *
 * =============================================================================
 * 01. PURPOSE
 * =============================================================================
 *
 * Provide a secure Node.js entry point for validating tracked Python source
 * files without executing application code.
 *
 * =============================================================================
 * 02. VALIDATION CAPABILITIES
 * =============================================================================
 *
 *   - Discovers Git-tracked .py and .pyi files.
 *   - Resolves the Git repository root automatically.
 *   - Checks file existence and regular-file status.
 *   - Rejects symbolic links.
 *   - Rejects paths outside the repository.
 *   - Validates Python source encoding using tokenize.open().
 *   - Validates Python syntax using ast.parse().
 *   - Supports Python type comments.
 *   - Checks the minimum Python runtime version.
 *   - Reports file-specific syntax errors and source locations.
 *   - Produces GitHub Actions workflow annotations.
 *   - Generates a GitHub Actions job summary.
 *   - Reports accurate per-file validation statistics.
 *
 * =============================================================================
 * 03. RUNTIME REQUIREMENTS
 * =============================================================================
 *
 * Node.js : >= 22.13.0
 * Python  : >= 3.10
 * Git     : Available on PATH
 *
 * =============================================================================
 * 04. SECURITY POLICY
 * =============================================================================
 *
 *   - Read-only repository validation.
 *   - Does not execute Python application modules.
 *   - Does not modify source files.
 *   - Does not modify Git state.
 *   - Does not invoke a shell.
 *   - Does not install dependencies.
 *   - Does not access repository secrets.
 *   - Rejects symbolic links.
 *   - Enforces repository path boundaries.
 *   - Uses bounded subprocess output.
 *   - Uses structured JSON communication with Python.
 *
 * =============================================================================
 * 05. EXIT CODES
 * =============================================================================
 *
 *   0 = All discovered Python files passed.
 *   1 = One or more Python source files failed validation.
 *   2 = Configuration, runtime, Git, or execution failure.
 *
 * =============================================================================
 */

import { spawnSync } from 'node:child_process';

import {
  appendFileSync,
  lstatSync,
} from 'node:fs';

import path from 'node:path';
import process from 'node:process';

// =============================================================================
// 01. CONSTANTS
// =============================================================================

const VERSION = '2.0.0';

const POLICY = 'MO-PYTHON-SOURCE-VALIDATION-001';

const MINIMUM_PYTHON_VERSION = [3, 10, 0];

const MAX_BUFFER = 32 * 1024 * 1024;

const ROOT_DIRECTORY = process.cwd();

const PYTHON_EXECUTABLE =
  process.env.PYTHON?.trim() || 'python';

const FILE_PATTERNS = [
  '*.py',
  '*.pyi',
];

const EXIT_CODES = Object.freeze({
  SUCCESS: 0,
  VALIDATION_FAILURE: 1,
  CONFIGURATION_ERROR: 2,
});

// =============================================================================
// 02. PYTHON VALIDATION ENGINE
// =============================================================================

/**
 * Python validation runs inside an isolated interpreter process.
 *
 * The script:
 *   - Checks Python runtime compatibility.
 *   - Rechecks filesystem boundaries.
 *   - Rejects symbolic links.
 *   - Reads source using Python's encoding-cookie support.
 *   - Parses syntax without executing application code.
 *   - Returns structured JSON results.
 *
 * Python exceptions are converted into individual file results.
 */

const PYTHON_VALIDATOR = String.raw`
import ast
import json
import os
import stat
import sys
import tokenize
import traceback


MINIMUM_VERSION = (3, 10, 0)


def normalize_error(error):
    return str(error).replace("\x00", "")


def is_inside_root(filename, root):
    try:
        return os.path.commonpath(
            [os.path.realpath(filename), os.path.realpath(root)]
        ) == os.path.realpath(root)
    except (ValueError, OSError):
        return False


def validate_file(filename, root):
    result = {
        "file": filename,
        "valid": False,
        "message": None,
        "line": None,
        "column": None,
        "error_type": None,
    }

    try:
        absolute_path = os.path.abspath(
            os.path.join(root, filename)
        )

        if not is_inside_root(absolute_path, root):
            raise ValueError(
                "File resolves outside the repository."
            )

        information = os.lstat(absolute_path)

        if stat.S_ISLNK(information.st_mode):
            raise ValueError(
                "Symbolic links are not accepted."
            )

        if not stat.S_ISREG(information.st_mode):
            raise ValueError(
                "Python source is not a regular file."
            )

        # tokenize.open() honors Python source encoding declarations
        # according to PEP 263 and the default UTF-8 encoding.
        with tokenize.open(absolute_path) as source_file:
            source = source_file.read()

        # Parse source only. Never execute application code.
        ast.parse(
            source,
            filename=filename,
            type_comments=True,
        )

        result["valid"] = True
        return result

    except SyntaxError as error:
        result["error_type"] = "SyntaxError"
        result["message"] = normalize_error(error.msg)
        result["line"] = error.lineno
        result["column"] = error.offset
        return result

    except UnicodeError as error:
        result["error_type"] = type(error).__name__
        result["message"] = normalize_error(error)
        return result

    except OSError as error:
        result["error_type"] = type(error).__name__
        result["message"] = normalize_error(error)
        return result

    except Exception as error:
        result["error_type"] = type(error).__name__
        result["message"] = normalize_error(error)
        return result


def main():
    try:
        request = json.load(sys.stdin)

        root = request["root"]
        filenames = request["files"]

        if not isinstance(root, str):
            raise ValueError("Repository root must be a string.")

        if not isinstance(filenames, list):
            raise ValueError("File collection must be a list.")

        if not all(isinstance(item, str) for item in filenames):
            raise ValueError("Every file path must be a string.")

    except Exception as error:
        print(json.dumps({
            "fatal": "Invalid validation request: {}".format(error)
        }))
        return 2

    version = sys.version_info[:3]

    if version < MINIMUM_VERSION:
        print(json.dumps({
            "fatal": (
                "Python >= 3.10 is required. Detected: {}".format(
                    ".".join(map(str, version))
                )
            )
        }))
        return 2

    results = []

    for filename in filenames:
        results.append(
            validate_file(filename, root)
        )

    response = {
        "python_version": ".".join(map(str, version)),
        "discovered": len(filenames),
        "validated": sum(
            1 for item in results if item["valid"]
        ),
        "failed": sum(
            1 for item in results if not item["valid"]
        ),
        "results": results,
    }

    print(json.dumps(response, ensure_ascii=True))
    return 0


if __name__ == "__main__":
    sys.exit(main())
`;

// =============================================================================
// 03. LOGGING UTILITIES
// =============================================================================

function log(message = '') {
  process.stdout.write(`${message}\n`);
}

function logError(message = '') {
  process.stderr.write(`${message}\n`);
}

/**
 * GitHub Actions workflow command escaping.
 *
 * Property values require escaping of:
 *   %
 *   CR
 *   LF
 *   :
 *   ,
 *
 * Annotation messages require escaping of:
 *   %
 *   CR
 *   LF
 */

function escapeWorkflowProperty(value) {
  return String(value)
    .replaceAll('%', '%25')
    .replaceAll('\r', '%0D')
    .replaceAll('\n', '%0A')
    .replaceAll(':', '%3A')
    .replaceAll(',', '%2C');
}

function escapeWorkflowMessage(value) {
  return String(value)
    .replaceAll('%', '%25')
    .replaceAll('\r', '%0D')
    .replaceAll('\n', '%0A');
}

function reportError(message, filename, line, column) {
  const location = filename
    ? ` file=${escapeWorkflowProperty(filename)}` +
      (line ? `,line=${line}` : '') +
      (column ? `,col=${column}` : '')
    : '';

  logError(
    `::error${location}::${escapeWorkflowMessage(message)}`
  );
}

// =============================================================================
// 04. SUBPROCESS EXECUTION
// =============================================================================

/**
 * Execute external commands without a shell.
 *
 * Shell execution is intentionally disabled to prevent shell
 * interpretation of file paths and environment values.
 */

function run(command, args, options = {}) {
  return spawnSync(command, args, {
    cwd: ROOT_DIRECTORY,
    encoding: 'utf8',
    maxBuffer: MAX_BUFFER,
    windowsHide: true,
    shell: false,
    ...options,
  });
}

/**
 * Execute a command and convert startup failures into explicit errors.
 */

function execute(command, args, options = {}) {
  const result = run(command, args, options);

  if (result.error) {
    throw new Error(
      `Unable to execute ${command}: ${result.error.message}`
    );
  }

  if (result.signal) {
    throw new Error(
      `${command} terminated by signal ${result.signal}.`
    );
  }

  return result;
}

// =============================================================================
// 05. REPOSITORY ROOT DISCOVERY
// =============================================================================

function discoverRepositoryRoot() {
  const result = execute('git', [
    'rev-parse',
    '--show-toplevel',
  ]);

  if (result.status !== 0) {
    throw new Error(
      result.stderr?.trim() ||
      'Unable to determine Git repository root.'
    );
  }

  const root = result.stdout.trim();

  if (!root) {
    throw new Error('Git returned an empty repository root.');
  }

  return path.resolve(root);
}

// =============================================================================
// 06. PYTHON FILE DISCOVERY
// =============================================================================

/**
 * Discover tracked Python source files.
 *
 * Git output uses NUL separators so filenames containing spaces,
 * tabs, quotes, or newlines are not split incorrectly.
 *
 * Untracked files are intentionally excluded.
 */

function discoverPythonFiles(root) {
  const result = execute(
    'git',
    [
      'ls-files',
      '--cached',
      '-z',
      '--',
      ...FILE_PATTERNS,
    ],
    {
      cwd: root,
    }
  );

  if (result.status !== 0) {
    throw new Error(
      result.stderr?.trim() ||
      'Git Python source discovery failed.'
    );
  }

  return [
    ...new Set(
      result.stdout
        .split('\0')
        .filter(Boolean)
    ),
  ].sort();
}

// =============================================================================
// 07. FILESYSTEM PREFLIGHT
// =============================================================================

/**
 * Perform Node.js filesystem checks before invoking Python.
 *
 * Python repeats the important checks to avoid relying solely on
 * preflight results.
 */

function inspectFiles(filenames, root) {
  const valid = [];
  const errors = [];

  for (const filename of filenames) {
    const absolutePath = path.resolve(root, filename);

    const relativePath = path.relative(root, absolutePath);

    if (
      relativePath === '..' ||
      relativePath.startsWith(`..${path.sep}`) ||
      path.isAbsolute(relativePath)
    ) {
      errors.push({
        filename,
        message: 'File resolves outside the repository.',
      });

      continue;
    }

    try {
      const information = lstatSync(absolutePath);

      if (information.isSymbolicLink()) {
        errors.push({
          filename,
          message: 'Tracked Python file is a symbolic link.',
        });

        continue;
      }

      if (!information.isFile()) {
        errors.push({
          filename,
          message: 'Tracked Python file is not a regular file.',
        });

        continue;
      }

      valid.push(filename);

    } catch (error) {
      errors.push({
        filename,
        message: error.message,
      });
    }
  }

  return {
    valid,
    errors,
  };
}

// =============================================================================
// 08. PYTHON RUNTIME VALIDATION
// =============================================================================

/**
 * Validate the supplied source files with the configured Python
 * interpreter.
 *
 * The file list is transmitted through stdin as JSON rather than
 * command-line arguments. This avoids operating-system argument
 * length limits and filename argument interpretation.
 */

function validateWithPython(files, root) {
  const request = JSON.stringify({
    root,
    files,
  });

  const result = execute(
    PYTHON_EXECUTABLE,
    [
      '-c',
      PYTHON_VALIDATOR,
    ],
    {
      cwd: root,
      input: request,
      encoding: 'utf8',
    }
  );

  if (result.status !== 0) {
    throw new Error(
      result.stderr?.trim() ||
      `Python validation process exited with code ${result.status}.`
    );
  }

  let response;

  try {
    response = JSON.parse(result.stdout);
  } catch {
    throw new Error(
      'Python validator returned invalid JSON output.'
    );
  }

  if (response.fatal) {
    throw new Error(response.fatal);
  }

  if (!Array.isArray(response.results)) {
    throw new Error(
      'Python validator returned an invalid results collection.'
    );
  }

  if (
    response.discovered !== files.length ||
    response.results.length !== files.length
  ) {
    throw new Error(
      'Python validator returned inconsistent file counts.'
    );
  }

  return response;
}

// =============================================================================
// 09. VALIDATION ANNOTATIONS
// =============================================================================

function publishFileErrors(errors) {
  for (const error of errors) {
    reportError(
      error.message,
      error.filename
    );
  }
}

function publishPythonErrors(results) {
  for (const result of results) {
    if (result.valid) {
      continue;
    }

    const message = result.error_type
      ? `${result.error_type}: ${result.message}`
      : result.message || 'Python source validation failed.';

    reportError(
      message,
      result.file,
      result.line,
      result.column
    );
  }
}

// =============================================================================
// 10. VALIDATION SUMMARY
// =============================================================================

function createSummary({
  discovered,
  validated,
  failed,
  pythonVersion,
}) {
  const status = failed === 0
    ? 'PASSED'
    : 'FAILED';

  return [
    '',
    '## MedOrbits -- Python Source Validation',
    '',
    '| Metric | Result |',
    '|---|---:|',
    `| Policy | ${POLICY} |`,
    `| Validator version | ${VERSION} |`,
    `| Python version | ${pythonVersion || 'Unavailable'} |`,
    `| Files discovered | ${discovered} |`,
    `| Files validated | ${validated} |`,
    `| Files failed | ${failed} |`,
    `| Result | **${status}** |`,
    '',
  ].join('\n');
}

/**
 * Publish the validation summary.
 *
 * GITHUB_STEP_SUMMARY is provided by GitHub Actions.
 * Outside GitHub Actions, the summary is printed to stdout.
 */

function publishSummary(metrics) {
  const summary = createSummary(metrics);

  const summaryFile = process.env.GITHUB_STEP_SUMMARY;

  if (!summaryFile) {
    log(summary);
    return;
  }

  appendFileSync(summaryFile, summary, {
    encoding: 'utf8',
    flag: 'a',
  });
}

// =============================================================================
// 11. MAIN EXECUTION
// =============================================================================

function main() {
  log('='.repeat(72));
  log('MEDORBITS GLOBAL | PYTHON SOURCE VALIDATION');
  log('='.repeat(72));

  log(`Version          : ${VERSION}`);
  log(`Policy           : ${POLICY}`);
  log(`Node.js          : ${process.version}`);
  log(`Python executable: ${PYTHON_EXECUTABLE}`);
  log('');

  let root;
  let filenames;

  // ---------------------------------------------------------------------------
  // Repository discovery
  // ---------------------------------------------------------------------------

  try {
    root = discoverRepositoryRoot();

    log(`Repository root  : ${root}`);

  } catch (error) {
    reportError(error.message);

    return EXIT_CODES.CONFIGURATION_ERROR;
  }

  // ---------------------------------------------------------------------------
  // Tracked Python source discovery
  // ---------------------------------------------------------------------------

  try {
    filenames = discoverPythonFiles(root);

    log(`Discovered files : ${filenames.length}`);

  } catch (error) {
    reportError(error.message);

    return EXIT_CODES.CONFIGURATION_ERROR;
  }

  // ---------------------------------------------------------------------------
  // Filesystem preflight
  // ---------------------------------------------------------------------------

  const inspection = inspectFiles(
    filenames,
    root
  );

  publishFileErrors(inspection.errors);

  log(`Filesystem valid : ${inspection.valid.length}`);
  log(`Filesystem errors: ${inspection.errors.length}`);
  log('');

  // ---------------------------------------------------------------------------
  // Python syntax and encoding validation
  // ---------------------------------------------------------------------------

  let pythonResult;

  try {
    pythonResult = validateWithPython(
      inspection.valid,
      root
    );

  } catch (error) {
    reportError(error.message);

    const failed = inspection.errors.length + 1;

    try {
      publishSummary({
        discovered: filenames.length,
        validated: 0,
        failed,
        pythonVersion: 'Unavailable',
      });
    } catch (summaryError) {
      logError(
        `::warning::Summary publication failed: ${summaryError.message}`
      );
    }

    return EXIT_CODES.CONFIGURATION_ERROR;
  }

  // ---------------------------------------------------------------------------
  // Python validation results
  // ---------------------------------------------------------------------------

  publishPythonErrors(pythonResult.results);

  const pythonValidated = pythonResult.validated;
  const pythonFailed = pythonResult.failed;

  const totalValidated = pythonValidated;

  const totalFailed =
    inspection.errors.length +
    pythonFailed;

  // ---------------------------------------------------------------------------
  // Validation summary
  // ---------------------------------------------------------------------------

  log('');
  log('PYTHON SOURCE VALIDATION');
  log('-'.repeat(72));
  log(`Python version   : ${pythonResult.python_version}`);
  log(`Files discovered : ${filenames.length}`);
  log(`Files validated  : ${totalValidated}`);
  log(`Files failed     : ${totalFailed}`);
  log('-'.repeat(72));

  try {
    publishSummary({
      discovered: filenames.length,
      validated: totalValidated,
      failed: totalFailed,
      pythonVersion: pythonResult.python_version,
    });

  } catch (error) {
    logError(
      `::warning::Unable to publish validation summary: ${error.message}`
    );
  }

  // ---------------------------------------------------------------------------
  // Final status
  // ---------------------------------------------------------------------------

  if (totalFailed > 0) {
    logError('');
    logError('::error::Python source validation failed.');

    return EXIT_CODES.VALIDATION_FAILURE;
  }

  log('');
  log('SUCCESS: All tracked Python files passed validation.');
  log('No repository files were modified.');

  return EXIT_CODES.SUCCESS;
}

// =============================================================================
// 12. PROCESS ENTRY POINT
// =============================================================================

try {
  process.exitCode = main();

} catch (error) {
  reportError(
    error instanceof Error
      ? error.message
      : String(error)
  );

  process.exitCode = EXIT_CODES.CONFIGURATION_ERROR;
}

// =============================================================================
// END OF MEDORBITS PYTHON SOURCE VALIDATION UTILITY
// POLICY  : MO-PYTHON-SOURCE-VALIDATION-001
// VERSION : 2.0.0
// =============================================================================
