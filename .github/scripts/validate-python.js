#!/usr/bin/env node

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * PYTHON SOURCE VALIDATION UTILITY
 * =============================================================================
 *
 * File           : /.github/scripts/validate-python.js
 * Version        : 2.1.0
 * Policy         : MO-PYTHON-SOURCE-VALIDATION-001
 * Status         : ACTIVE
 * Classification : Code Quality / Repository Integrity
 *
 * =============================================================================
 * 01. PURPOSE
 * =============================================================================
 *
 * Securely validate Git-tracked Python source files without executing
 * application modules or modifying repository contents.
 *
 * =============================================================================
 * 02. VALIDATION CAPABILITIES
 * =============================================================================
 *
 *   - Discovers Git-tracked .py and .pyi files.
 *   - Resolves the Git repository root automatically.
 *   - Enforces the minimum Node.js and Python runtime versions.
 *   - Checks file existence and regular-file status.
 *   - Rejects symbolic links in every path component.
 *   - Rejects paths outside the repository.
 *   - Validates source encoding using tokenize.open().
 *   - Validates Python syntax using ast.parse().
 *   - Supports Python type comments.
 *   - Reports file-specific errors and source locations.
 *   - Publishes GitHub Actions workflow annotations.
 *   - Generates a GitHub Actions job summary.
 *   - Reports accurate validation and failure statistics.
 *
 * =============================================================================
 * 03. RUNTIME REQUIREMENTS
 * =============================================================================
 *
 * Node.js : >= 22.13.0
 * Python  : >= 3.10.0
 * Git     : Available on PATH
 *
 * =============================================================================
 * 04. SECURITY POLICY
 * =============================================================================
 *
 *   - Read-only repository validation.
 *   - Does not execute Python application modules.
 *   - Uses isolated Python interpreter startup.
 *   - Does not invoke a shell.
 *   - Does not install dependencies.
 *   - Does not access repository secrets.
 *   - Rejects symbolic links and path traversal.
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
  realpathSync,
} from 'node:fs';

import path from 'node:path';
import process from 'node:process';

// =============================================================================
// 01. CONSTANTS
// =============================================================================

const VERSION = '2.1.0';

const POLICY = 'MO-PYTHON-SOURCE-VALIDATION-001';

const MINIMUM_NODE_VERSION = [22, 13, 0];

const MINIMUM_PYTHON_VERSION = [3, 10, 0];

const MAX_BUFFER = 32 * 1024 * 1024;

const INITIAL_DIRECTORY = process.cwd();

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
 * Python validation runs in isolated interpreter mode.
 *
 * -I ignores Python environment variables and user-site configuration.
 * -S prevents automatic site initialization.
 *
 * The validator reads and parses source files only. It does not import
 * or execute application modules.
 */

const PYTHON_VALIDATOR = String.raw`
import ast
import json
import os
import stat
import sys
import tokenize


MINIMUM_VERSION = (3, 10, 0)


def normalize_error(error):
    return str(error).replace("\x00", "")


def is_inside_root(filename, root):
    try:
        real_filename = os.path.realpath(filename)
        real_root = os.path.realpath(root)

        return (
            os.path.commonpath([real_filename, real_root])
            == real_root
        )

    except (ValueError, OSError):
        return False


def inspect_path(filename, root):
    """
    Validate every path component without following symbolic links.
    """

    if not filename or not isinstance(filename, str):
        raise ValueError("Invalid Python source path.")

    if os.path.isabs(filename):
        raise ValueError("Absolute source paths are not accepted.")

    components = filename.split("/")

    if any(
        component in ("", ".", "..")
        for component in components
    ):
        raise ValueError("Invalid or traversing source path.")

    current = root

    for index, component in enumerate(components):
        current = os.path.join(current, component)

        information = os.lstat(current)

        if stat.S_ISLNK(information.st_mode):
            raise ValueError(
                "Symbolic links are not accepted."
            )

        is_last = index == len(components) - 1

        if is_last:
            if not stat.S_ISREG(information.st_mode):
                raise ValueError(
                    "Python source is not a regular file."
                )
        else:
            if not stat.S_ISDIR(information.st_mode):
                raise ValueError(
                    "A parent path component is not a directory."
                )

    if not is_inside_root(current, root):
        raise ValueError(
            "File resolves outside the repository."
        )

    return current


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
        absolute_path = inspect_path(filename, root)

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

        if not isinstance(root, str) or not root:
            raise ValueError(
                "Repository root must be a non-empty string."
            )

        if not isinstance(filenames, list):
            raise ValueError(
                "File collection must be a list."
            )

        if not all(
            isinstance(item, str) and item
            for item in filenames
        ):
            raise ValueError(
                "Every file path must be a non-empty string."
            )

        root = os.path.realpath(root)

        if not os.path.isdir(root):
            raise ValueError(
                "Repository root is not a directory."
            )

    except Exception as error:
        print(json.dumps({
            "fatal": "Invalid validation request: {}".format(error)
        }))
        return 2

    version = sys.version_info[:3]

    if version < MINIMUM_VERSION:
        print(json.dumps({
            "fatal": (
                "Python >= 3.10.0 is required. Detected: {}".format(
                    ".".join(map(str, version))
                )
            )
        }))
        return 2

    results = [
        validate_file(filename, root)
        for filename in filenames
    ]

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

function normalizeMessage(value) {
  return String(value ?? '')
    .replaceAll('\0', '')
    .trim();
}

// =============================================================================
// 04. GITHUB ACTIONS ANNOTATION UTILITIES
// =============================================================================

/**
 * GitHub Actions property escaping:
 *   %  -> %25
 *   CR -> %0D
 *   LF -> %0A
 *   :  -> %3A
 *   ,  -> %2C
 */

function escapeWorkflowProperty(value) {
  return String(value)
    .replaceAll('%', '%25')
    .replaceAll('\r', '%0D')
    .replaceAll('\n', '%0A')
    .replaceAll(':', '%3A')
    .replaceAll(',', '%2C');
}

/**
 * GitHub Actions message escaping:
 *   %  -> %25
 *   CR -> %0D
 *   LF -> %0A
 */

function escapeWorkflowMessage(value) {
  return String(value)
    .replaceAll('%', '%25')
    .replaceAll('\r', '%0D')
    .replaceAll('\n', '%0A');
}

function reportError(message, filename, line, column) {
  const location = filename
    ? ` file=${escapeWorkflowProperty(filename)}` +
      (Number.isInteger(line) && line > 0
        ? `,line=${line}`
        : '') +
      (Number.isInteger(column) && column > 0
        ? `,col=${column}`
        : '')
    : '';

  logError(
    `::error${location}::${escapeWorkflowMessage(
      normalizeMessage(message)
    )}`
  );
}

// =============================================================================
// 05. RUNTIME VERSION VALIDATION
// =============================================================================

function parseVersion(value) {
  const match = /^v?(\d+)\.(\d+)\.(\d+)/.exec(value);

  if (!match) {
    return null;
  }

  return [
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
  ];
}

function isVersionAtLeast(actual, minimum) {
  for (let index = 0; index < minimum.length; index += 1) {
    if (actual[index] > minimum[index]) {
      return true;
    }

    if (actual[index] < minimum[index]) {
      return false;
    }
  }

  return true;
}

function validateNodeRuntime() {
  const actual = parseVersion(process.version);

  if (
    !actual ||
    !isVersionAtLeast(actual, MINIMUM_NODE_VERSION)
  ) {
    throw new Error(
      `Node.js >= ${MINIMUM_NODE_VERSION.join('.')} is required. ` +
      `Detected: ${process.version}.`
    );
  }
}

// =============================================================================
// 06. SUBPROCESS EXECUTION
// =============================================================================

/**
 * Execute external commands without a shell.
 *
 * File paths and request data are never interpolated into shell commands.
 */

function run(command, args, options = {}) {
  return spawnSync(command, args, {
    cwd: INITIAL_DIRECTORY,
    encoding: 'utf8',
    maxBuffer: MAX_BUFFER,
    windowsHide: true,
    ...options,
    shell: false,
  });
}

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

  if (result.status === null) {
    throw new Error(
      `${command} did not return an exit status.`
    );
  }

  return result;
}

// =============================================================================
// 07. REPOSITORY ROOT DISCOVERY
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

  const output = result.stdout.replace(/\r?\n$/, '');

  if (!output) {
    throw new Error(
      'Git returned an empty repository root.'
    );
  }

  const root = path.resolve(output);

  try {
    return realpathSync(root);
  } catch (error) {
    throw new Error(
      `Unable to resolve repository root: ${error.message}`
    );
  }
}

// =============================================================================
// 08. PYTHON FILE DISCOVERY
// =============================================================================

/**
 * Discover Git-tracked Python source files.
 *
 * NUL-delimited Git output safely supports filenames containing:
 *   - Spaces
 *   - Tabs
 *   - Quotes
 *   - Newlines
 *
 * Untracked and ignored files are intentionally excluded.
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
// 09. FILESYSTEM PREFLIGHT
// =============================================================================

/**
 * Inspect every path component.
 *
 * This rejects:
 *   - Absolute paths
 *   - Parent-directory traversal
 *   - Symbolic-link files
 *   - Symbolic-link parent directories
 *   - Missing files
 *   - Non-regular source files
 *   - Paths outside the repository
 *
 * Python repeats these checks independently.
 */

function inspectFile(filename, root) {
  if (
    typeof filename !== 'string' ||
    filename.length === 0 ||
    path.isAbsolute(filename)
  ) {
    throw new Error('Invalid or absolute source path.');
  }

  const components = filename.split('/');

  if (
    components.some(
      (component) =>
        component === '' ||
        component === '.' ||
        component === '..'
    )
  ) {
    throw new Error('Invalid or traversing source path.');
  }

  let current = root;

  for (let index = 0; index < components.length; index += 1) {
    current = path.join(current, components[index]);

    const information = lstatSync(current);

    if (information.isSymbolicLink()) {
      throw new Error(
        'Symbolic links are not accepted.'
      );
    }

    const isLast = index === components.length - 1;

    if (isLast && !information.isFile()) {
      throw new Error(
        'Python source is not a regular file.'
      );
    }

    if (!isLast && !information.isDirectory()) {
      throw new Error(
        'A parent path component is not a directory.'
      );
    }
  }

  const relativePath = path.relative(root, current);

  if (
    relativePath === '..' ||
    relativePath.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relativePath)
  ) {
    throw new Error(
      'File resolves outside the repository.'
    );
  }

  const resolvedPath = realpathSync(current);
  const resolvedRelative = path.relative(root, resolvedPath);

  if (
    resolvedRelative === '..' ||
    resolvedRelative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(resolvedRelative)
  ) {
    throw new Error(
      'Resolved file is outside the repository.'
    );
  }
}

function inspectFiles(filenames, root) {
  const valid = [];
  const errors = [];

  for (const filename of filenames) {
    try {
      inspectFile(filename, root);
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
// 10. PYTHON VALIDATION
// =============================================================================

/**
 * Transmit filenames through stdin as JSON.
 *
 * This avoids operating-system command-line length limits and prevents
 * filename interpretation as command-line options.
 */

function validateWithPython(files, root) {
  const request = JSON.stringify({
    root,
    files,
  });

  const result = execute(
    PYTHON_EXECUTABLE,
    [
      '-I',
      '-S',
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

  if (
    !response ||
    typeof response !== 'object' ||
    Array.isArray(response)
  ) {
    throw new Error(
      'Python validator returned an invalid response.'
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

  const validated = response.results.filter(
    (item) => item && item.valid === true
  ).length;

  const failed = response.results.filter(
    (item) => !item || item.valid !== true
  ).length;

  if (
    response.validated !== validated ||
    response.failed !== failed ||
    validated + failed !== files.length
  ) {
    throw new Error(
      'Python validator returned inconsistent validation statistics.'
    );
  }

  if (typeof response.python_version !== 'string') {
    throw new Error(
      'Python validator did not return its runtime version.'
    );
  }

  return response;
}

// =============================================================================
// 11. VALIDATION ANNOTATIONS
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
      ? `${result.error_type}: ${result.message || 'Validation failed.'}`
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
// 12. VALIDATION SUMMARY
// =============================================================================

function createSummary({
  discovered,
  validated,
  failed,
  notValidated = 0,
  pythonVersion = 'Unavailable',
  result = 'PASSED',
}) {
  return [
    '',
    '## MedOrbits -- Python Source Validation',
    '',
    '| Metric | Result |',
    '|---|---:|',
    `| Policy | ${POLICY} |`,
    `| Validator version | ${VERSION} |`,
    `| Node.js version | ${process.version} |`,
    `| Python version | ${pythonVersion} |`,
    `| Files discovered | ${discovered} |`,
    `| Files validated | ${validated} |`,
    `| Files failed | ${failed} |`,
    `| Files not validated | ${notValidated} |`,
    `| Result | **${result}** |`,
    '',
  ].join('\n');
}

/**
 * Publish the summary to GitHub Actions when available.
 * Outside GitHub Actions, print it to standard output.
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

function publishSummarySafely(metrics) {
  try {
    publishSummary(metrics);

  } catch (error) {
    logError(
      `::warning::Unable to publish validation summary: ${error.message}`
    );
  }
}

// =============================================================================
// 13. MAIN EXECUTION
// =============================================================================

function main() {
  log('='.repeat(72));
  log('MEDORBITS GLOBAL | PYTHON SOURCE VALIDATION');
  log('='.repeat(72));

  log(`Version           : ${VERSION}`);
  log(`Policy            : ${POLICY}`);
  log(`Node.js           : ${process.version}`);
  log(`Python executable : ${PYTHON_EXECUTABLE}`);
  log('');

  // ---------------------------------------------------------------------------
  // Runtime validation
  // ---------------------------------------------------------------------------

  try {
    validateNodeRuntime();

  } catch (error) {
    reportError(error.message);

    return EXIT_CODES.CONFIGURATION_ERROR;
  }

  // ---------------------------------------------------------------------------
  // Repository discovery
  // ---------------------------------------------------------------------------

  let root;

  try {
    root = discoverRepositoryRoot();

    log(`Repository root   : ${root}`);

  } catch (error) {
    reportError(error.message);

    return EXIT_CODES.CONFIGURATION_ERROR;
  }

  // ---------------------------------------------------------------------------
  // Tracked Python source discovery
  // ---------------------------------------------------------------------------

  let filenames;

  try {
    filenames = discoverPythonFiles(root);

    log(`Discovered files  : ${filenames.length}`);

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

  log(`Filesystem valid  : ${inspection.valid.length}`);
  log(`Filesystem errors : ${inspection.errors.length}`);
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

    publishSummarySafely({
      discovered: filenames.length,
      validated: 0,
      failed: inspection.errors.length,
      notValidated: inspection.valid.length,
      pythonVersion: 'Unavailable',
      result: 'CONFIGURATION ERROR',
    });

    return EXIT_CODES.CONFIGURATION_ERROR;
  }

  // ---------------------------------------------------------------------------
  // Python validation results
  // ---------------------------------------------------------------------------

  publishPythonErrors(pythonResult.results);

  const totalValidated = pythonResult.validated;

  const totalFailed =
    inspection.errors.length +
    pythonResult.failed;

  // ---------------------------------------------------------------------------
  // Validation summary
  // ---------------------------------------------------------------------------

  log('');
  log('PYTHON SOURCE VALIDATION');
  log('-'.repeat(72));
  log(`Python version    : ${pythonResult.python_version}`);
  log(`Files discovered  : ${filenames.length}`);
  log(`Files validated   : ${totalValidated}`);
  log(`Files failed      : ${totalFailed}`);
  log('-'.repeat(72));

  publishSummarySafely({
    discovered: filenames.length,
    validated: totalValidated,
    failed: totalFailed,
    notValidated: 0,
    pythonVersion: pythonResult.python_version,
    result: totalFailed === 0 ? 'PASSED' : 'FAILED',
  });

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
  log('No repository source files were intentionally modified.');

  return EXIT_CODES.SUCCESS;
}

// =============================================================================
// 14. PROCESS ENTRY POINT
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
// VERSION : 2.1.0
// =============================================================================
