#!/usr/bin/env node

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * ADVANCED PYTHON SOURCE VALIDATION UTILITY
 * =============================================================================
 *
 * File           : /.github/scripts/validate-python.js
 * Version        : 3.0.0
 * Policy         : MO-PYTHON-SOURCE-VALIDATION-001
 * Status         : ACTIVE
 * Classification : Code Quality / Repository Integrity / Security
 *
 * =============================================================================
 * 01. PURPOSE
 * =============================================================================
 *
 * Securely validate Git-tracked Python source files without importing,
 * executing, or modifying application modules.
 *
 * =============================================================================
 * 02. VALIDATION CAPABILITIES
 * =============================================================================
 *
 * DISCOVERY
 *   - Discovers Git-tracked .py and .pyi files.
 *   - Uses NUL-delimited Git output.
 *   - Handles filenames containing spaces, tabs and newlines.
 *   - Removes duplicate discovery results.
 *   - Supports explicit repository-root selection.
 *
 * RUNTIME
 *   - Enforces Node.js >= 22.13.0.
 *   - Enforces Python >= 3.10.0.
 *   - Supports configurable Python executable selection.
 *   - Runs Python in isolated mode.
 *   - Enforces subprocess execution timeouts.
 *
 * FILESYSTEM SECURITY
 *   - Rejects symbolic links in every path component.
 *   - Rejects absolute and traversing paths.
 *   - Rejects paths outside the repository.
 *   - Rejects missing and non-regular source files.
 *   - Rechecks file paths independently in Python.
 *
 * PYTHON VALIDATION
 *   - Validates source encoding using tokenize.open().
 *   - Validates syntax using ast.parse().
 *   - Supports Python type comments.
 *   - Does not import application modules.
 *   - Does not execute application code.
 *
 * REPORTING
 *   - File-specific diagnostics.
 *   - Source line and column reporting.
 *   - GitHub Actions error annotations.
 *   - GitHub Actions job summary.
 *   - GitHub Actions step outputs.
 *   - Accurate validation statistics.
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
 *   - No shell command execution.
 *   - No application-module execution.
 *   - No dependency installation.
 *   - No repository source modification.
 *   - No repository secret access.
 *   - Isolated Python interpreter startup.
 *   - Bounded subprocess output.
 *   - Subprocess timeout protection.
 *   - Structured JSON communication.
 *   - Independent filesystem checks in Node.js and Python.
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
 * 06. CONFIGURATION
 * =============================================================================
 *
 * Environment:
 *
 *   PYTHON
 *   PYTHON_EXECUTABLE
 *   PYTHON_VALIDATION_ROOT
 *   PYTHON_VALIDATION_TIMEOUT
 *   PYTHON_VALIDATION_MAX_BUFFER
 *   PYTHON_VALIDATION_STRICT_EMPTY
 *
 * GitHub Actions:
 *
 *   GITHUB_ACTIONS
 *   GITHUB_STEP_SUMMARY
 *   GITHUB_OUTPUT
 *
 * =============================================================================
 */

// =============================================================================
// 01. IMPORTS
// =============================================================================

import { spawnSync } from 'node:child_process';

import {
  appendFileSync,
  existsSync,
  lstatSync,
  realpathSync,
} from 'node:fs';

import path from 'node:path';
import process from 'node:process';

// =============================================================================
// 02. CONSTANTS
// =============================================================================

const VERSION = '3.0.0';

const POLICY = 'MO-PYTHON-SOURCE-VALIDATION-001';

const MINIMUM_NODE_VERSION = Object.freeze([
  22,
  13,
  0,
]);

const MINIMUM_PYTHON_VERSION = Object.freeze([
  3,
  10,
  0,
]);

const DEFAULT_MAX_BUFFER = 32 * 1024 * 1024;

const DEFAULT_TIMEOUT = 120_000;

const MAX_TIMEOUT = 600_000;

const INITIAL_DIRECTORY = process.cwd();

const FILE_PATTERNS = Object.freeze([
  '*.py',
  '*.pyi',
]);

const EXIT_CODES = Object.freeze({
  SUCCESS: 0,
  VALIDATION_FAILURE: 1,
  CONFIGURATION_ERROR: 2,
});

const ENVIRONMENT = Object.freeze({
  PYTHON:
    process.env.PYTHON_EXECUTABLE?.trim() ||
    process.env.PYTHON?.trim() ||
    'python',

  ROOT:
    process.env.PYTHON_VALIDATION_ROOT?.trim() || '',

  TIMEOUT:
    process.env.PYTHON_VALIDATION_TIMEOUT?.trim() || '',

  MAX_BUFFER:
    process.env.PYTHON_VALIDATION_MAX_BUFFER?.trim() || '',

  STRICT_EMPTY:
    process.env.PYTHON_VALIDATION_STRICT_EMPTY?.trim() || '',
});

const IS_GITHUB_ACTIONS =
  process.env.GITHUB_ACTIONS === 'true';

// =============================================================================
// 03. PYTHON VALIDATION ENGINE
// =============================================================================

/**
 * Python validation runs in isolated interpreter mode.
 *
 * -I : Isolated mode.
 * -S : Do not initialize the site module.
 *
 * Python source files are read and parsed only.
 * No application module is imported or executed.
 */

const PYTHON_VALIDATOR = String.raw`
import ast
import json
import os
import stat
import sys
import tokenize


MINIMUM_VERSION = (3, 10, 0)

ALLOWED_EXTENSIONS = (".py", ".pyi")


def clean_message(value):
    return str(value).replace("\x00", "")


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
    Validate all path components without following symbolic links.
    """

    if not isinstance(filename, str) or not filename:
        raise ValueError("Invalid Python source path.")

    if "\x00" in filename:
        raise ValueError("Source path contains a null character.")

    if os.path.isabs(filename):
        raise ValueError("Absolute source paths are not accepted.")

    if "\\" in filename:
        raise ValueError(
            "Source paths must use Git-compatible forward slashes."
        )

    components = filename.split("/")

    if any(
        component in ("", ".", "..")
        for component in components
    ):
        raise ValueError("Invalid or traversing source path.")

    if not filename.endswith(ALLOWED_EXTENSIONS):
        raise ValueError(
            "File does not have an accepted Python source extension."
        )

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

        # Honor PEP 263 source encoding declarations.
        with tokenize.open(absolute_path) as source_file:
            source = source_file.read()

        # Parse only. Never execute application code.
        ast.parse(
            source,
            filename=filename,
            type_comments=True,
        )

        result["valid"] = True

        return result

    except SyntaxError as error:
        result["error_type"] = "SyntaxError"
        result["message"] = clean_message(error.msg)
        result["line"] = error.lineno
        result["column"] = error.offset

        return result

    except UnicodeError as error:
        result["error_type"] = type(error).__name__
        result["message"] = clean_message(error)

        return result

    except OSError as error:
        result["error_type"] = type(error).__name__
        result["message"] = clean_message(error)

        return result

    except Exception as error:
        result["error_type"] = type(error).__name__
        result["message"] = clean_message(error)

        return result


def main():
    try:
        request = json.load(sys.stdin)

        if not isinstance(request, dict):
            raise ValueError(
                "Validation request must be a JSON object."
            )

        root = request.get("root")
        filenames = request.get("files")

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

        if len(filenames) != len(set(filenames)):
            raise ValueError(
                "Duplicate source paths were supplied."
            )

        root = os.path.realpath(root)

        if not os.path.isdir(root):
            raise ValueError(
                "Repository root is not a directory."
            )

    except Exception as error:
        print(json.dumps({
            "fatal": "Invalid validation request: {}".format(
                clean_message(error)
            )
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

    validated = sum(
        1 for item in results if item["valid"]
    )

    failed = len(results) - validated

    response = {
        "python_version": ".".join(map(str, version)),
        "discovered": len(filenames),
        "validated": validated,
        "failed": failed,
        "results": results,
    }

    print(json.dumps(response, ensure_ascii=True))

    return 0


if __name__ == "__main__":
    sys.exit(main())
`;

// =============================================================================
// 04. LOGGING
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

function errorMessage(error) {
  return error instanceof Error
    ? normalizeMessage(error.message)
    : normalizeMessage(error);
}

// =============================================================================
// 05. GITHUB ACTIONS ANNOTATIONS
// =============================================================================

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

function reportAnnotation(
  level,
  message,
  filename = null,
  line = null,
  column = null
) {
  const validLevels = new Set([
    'error',
    'warning',
    'notice',
  ]);

  if (!validLevels.has(level)) {
    level = 'error';
  }

  let location = '';

  if (filename) {
    location +=
      ` file=${escapeWorkflowProperty(filename)}`;

    if (Number.isInteger(line) && line > 0) {
      location += `,line=${line}`;
    }

    if (Number.isInteger(column) && column > 0) {
      location += `,col=${column}`;
    }
  }

  const safeMessage = escapeWorkflowMessage(
    normalizeMessage(message)
  );

  logError(`::${level}${location}::${safeMessage}`);
}

function reportError(
  message,
  filename = null,
  line = null,
  column = null
) {
  reportAnnotation(
    'error',
    message,
    filename,
    line,
    column
  );
}

function reportWarning(message) {
  reportAnnotation('warning', message);
}

// =============================================================================
// 06. VERSION VALIDATION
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
// 07. CONFIGURATION
// =============================================================================

function parsePositiveInteger(value, fallback, maximum, name) {
  if (value === '') {
    return fallback;
  }

  if (!/^\d+$/.test(value)) {
    throw new Error(
      `${name} must be a positive integer.`
    );
  }

  const parsed = Number(value);

  if (
    !Number.isSafeInteger(parsed) ||
    parsed <= 0 ||
    parsed > maximum
  ) {
    throw new Error(
      `${name} must be between 1 and ${maximum}.`
    );
  }

  return parsed;
}

function parseBoolean(value, fallback = false) {
  if (value === '') {
    return fallback;
  }

  const normalized = value.toLowerCase();

  if (['true', '1', 'yes'].includes(normalized)) {
    return true;
  }

  if (['false', '0', 'no'].includes(normalized)) {
    return false;
  }

  throw new Error(
    `Invalid boolean configuration: ${value}`
  );
}

function createConfiguration() {
  const python = ENVIRONMENT.PYTHON;

  if (
    !python ||
    python.includes('\0') ||
    python.includes('\n') ||
    python.includes('\r')
  ) {
    throw new Error(
      'Python executable configuration is invalid.'
    );
  }

  return Object.freeze({
    python,

    root: ENVIRONMENT.ROOT,

    timeout: parsePositiveInteger(
      ENVIRONMENT.TIMEOUT,
      DEFAULT_TIMEOUT,
      MAX_TIMEOUT,
      'PYTHON_VALIDATION_TIMEOUT'
    ),

    maxBuffer: parsePositiveInteger(
      ENVIRONMENT.MAX_BUFFER,
      DEFAULT_MAX_BUFFER,
      256 * 1024 * 1024,
      'PYTHON_VALIDATION_MAX_BUFFER'
    ),

    strictEmpty: parseBoolean(
      ENVIRONMENT.STRICT_EMPTY,
      false
    ),
  });
}

// =============================================================================
// 08. SUBPROCESS EXECUTION
// =============================================================================

/**
 * External processes are started without a shell.
 *
 * No source filename is interpolated into a shell command.
 */

function run(command, args, options = {}) {
  return spawnSync(command, args, {
    cwd: INITIAL_DIRECTORY,
    encoding: 'utf8',
    maxBuffer: DEFAULT_MAX_BUFFER,
    windowsHide: true,
    shell: false,
    ...options,
  });
}

function execute(command, args, options = {}) {
  const result = run(command, args, options);

  if (result.error) {
    const detail = result.error.message;

    if (result.error.code === 'ETIMEDOUT') {
      throw new Error(
        `${command} exceeded its execution timeout.`
      );
    }

    throw new Error(
      `Unable to execute ${command}: ${detail}`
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

function executeGit(args, root) {
  const result = execute(
    'git',
    args,
    {
      cwd: root,
    }
  );

  if (result.status !== 0) {
    throw new Error(
      result.stderr?.trim() ||
      `Git command failed: git ${args.join(' ')}`
    );
  }

  return result;
}

// =============================================================================
// 09. REPOSITORY ROOT DISCOVERY
// =============================================================================

function discoverRepositoryRoot(configuredRoot = '') {
  if (configuredRoot) {
    const requestedRoot = path.resolve(configuredRoot);

    if (!existsSync(requestedRoot)) {
      throw new Error(
        `Configured repository root does not exist: ${requestedRoot}`
      );
    }

    const result = execute(
      'git',
      [
        'rev-parse',
        '--show-toplevel',
      ],
      {
        cwd: requestedRoot,
      }
    );

    if (result.status !== 0) {
      throw new Error(
        result.stderr?.trim() ||
        'Configured directory is not inside a Git repository.'
      );
    }

    return resolveGitRoot(result.stdout);
  }

  const result = execute(
    'git',
    [
      'rev-parse',
      '--show-toplevel',
    ],
    {
      cwd: INITIAL_DIRECTORY,
    }
  );

  if (result.status !== 0) {
    throw new Error(
      result.stderr?.trim() ||
      'Unable to determine Git repository root.'
    );
  }

  return resolveGitRoot(result.stdout);
}

function resolveGitRoot(output) {
  const value = output.replace(/\r?\n$/, '');

  if (!value) {
    throw new Error(
      'Git returned an empty repository root.'
    );
  }

  try {
    const root = realpathSync(path.resolve(value));

    const information = lstatSync(root);

    if (!information.isDirectory()) {
      throw new Error(
        'Resolved Git repository root is not a directory.'
      );
    }

    return root;

  } catch (error) {
    throw new Error(
      `Unable to resolve repository root: ${error.message}`
    );
  }
}

// =============================================================================
// 10. PYTHON SOURCE DISCOVERY
// =============================================================================

/**
 * Discover Git-tracked Python source files.
 *
 * NUL-delimited output safely preserves filenames containing:
 *   - Spaces
 *   - Tabs
 *   - Quotes
 *   - Newlines
 *
 * Untracked and ignored files are intentionally excluded.
 */

function discoverPythonFiles(root) {
  const result = executeGit(
    [
      'ls-files',
      '--cached',
      '-z',
      '--',
      ...FILE_PATTERNS,
    ],
    root
  );

  if (result.stdout.includes('\uFFFD')) {
    throw new Error(
      'Git output contains invalid UTF-8 filename data.'
    );
  }

  const filenames = result.stdout
    .split('\0')
    .filter(Boolean);

  const unique = [...new Set(filenames)];

  return unique.sort();
}

// =============================================================================
// 11. PATH VALIDATION
// =============================================================================

function isPathInsideRoot(candidate, root) {
  const relative = path.relative(root, candidate);

  return (
    relative !== '..' &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative)
  );
}

/**
 * Inspect every source path component.
 *
 * Rejects:
 *   - Absolute paths
 *   - Parent traversal
 *   - Symbolic-link files
 *   - Symbolic-link directories
 *   - Missing files
 *   - Non-regular files
 *   - Paths outside the repository
 */

function inspectFile(filename, root) {
  if (
    typeof filename !== 'string' ||
    filename.length === 0 ||
    filename.includes('\0') ||
    path.isAbsolute(filename)
  ) {
    throw new Error(
      'Invalid or absolute source path.'
    );
  }

  if (
    filename.includes('\\') ||
    !filename.endsWith('.py') &&
    !filename.endsWith('.pyi')
  ) {
    throw new Error(
      'Invalid Python source path or file extension.'
    );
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
    throw new Error(
      'Invalid or traversing source path.'
    );
  }

  let current = root;

  for (
    let index = 0;
    index < components.length;
    index += 1
  ) {
    current = path.join(
      current,
      components[index]
    );

    const information = lstatSync(current);

    if (information.isSymbolicLink()) {
      throw new Error(
        'Symbolic links are not accepted.'
      );
    }

    const isLast =
      index === components.length - 1;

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

  if (!isPathInsideRoot(current, root)) {
    throw new Error(
      'File resolves outside the repository.'
    );
  }

  const resolvedPath = realpathSync(current);

  if (!isPathInsideRoot(resolvedPath, root)) {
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
        message: errorMessage(error),
      });
    }
  }

  return {
    valid,
    errors,
  };
}

// =============================================================================
// 12. PYTHON VALIDATION
// =============================================================================

/**
 * Send the file list to Python through stdin.
 *
 * This avoids command-line length limits and prevents filenames from being
 * interpreted as Python command-line arguments.
 */

function validateWithPython(
  files,
  root,
  configuration
) {
  const request = JSON.stringify({
    root,
    files,
  });

  const result = execute(
    configuration.python,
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
      timeout: configuration.timeout,
      maxBuffer: configuration.maxBuffer,
    }
  );

  if (result.status !== 0) {
    throw new Error(
      result.stderr?.trim() ||
      `Python validation process exited with code ${result.status}.`
    );
  }

  if (
    typeof result.stdout !== 'string' ||
    !result.stdout.trim()
  ) {
    throw new Error(
      'Python validator returned empty output.'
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
    throw new Error(
      normalizeMessage(response.fatal)
    );
  }

  validatePythonResponse(
    response,
    files
  );

  return response;
}

// =============================================================================
// 13. PYTHON RESPONSE INTEGRITY
// =============================================================================

function validatePythonResponse(response, files) {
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

  if (
    typeof response.python_version !== 'string'
  ) {
    throw new Error(
      'Python validator did not return its runtime version.'
    );
  }

  const actualVersion = parseVersion(
    response.python_version
  );

  if (
    !actualVersion ||
    !isVersionAtLeast(
      actualVersion,
      MINIMUM_PYTHON_VERSION
    )
  ) {
    throw new Error(
      `Python >= ${MINIMUM_PYTHON_VERSION.join('.')} is required. ` +
      `Detected: ${response.python_version}.`
    );
  }

  let validated = 0;
  let failed = 0;

  for (
    let index = 0;
    index < response.results.length;
    index += 1
  ) {
    const item = response.results[index];

    if (
      !item ||
      typeof item !== 'object' ||
      Array.isArray(item)
    ) {
      throw new Error(
        `Invalid Python validation result at index ${index}.`
      );
    }

    if (item.file !== files[index]) {
      throw new Error(
        `Python validation result does not match source file: ${files[index]}`
      );
    }

    if (typeof item.valid !== 'boolean') {
      throw new Error(
        `Invalid validation status for ${files[index]}.`
      );
    }

    if (item.valid) {
      validated += 1;
    } else {
      failed += 1;
    }

    if (
      item.line !== null &&
      item.line !== undefined &&
      (!Number.isInteger(item.line) || item.line < 1)
    ) {
      throw new Error(
        `Invalid source line information for ${files[index]}.`
      );
    }

    if (
      item.column !== null &&
      item.column !== undefined &&
      (!Number.isInteger(item.column) || item.column < 1)
    ) {
      throw new Error(
        `Invalid source column information for ${files[index]}.`
      );
    }
  }

  if (
    response.validated !== validated ||
    response.failed !== failed ||
    validated + failed !== files.length
  ) {
    throw new Error(
      'Python validator returned inconsistent validation statistics.'
    );
  }
}

// =============================================================================
// 14. VALIDATION ANNOTATIONS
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

    const errorType = result.error_type
      ? `${result.error_type}: `
      : '';

    const message =
      errorType +
      (
        result.message ||
        'Python source validation failed.'
      );

    reportError(
      message,
      result.file,
      result.line,
      result.column
    );
  }
}

// =============================================================================
// 15. GITHUB ACTIONS OUTPUTS
// =============================================================================

function createOutputDelimiter() {
  return `MEDORBITS_${process.pid}_${Date.now()}_END`;
}

function publishOutput(name, value) {
  const outputFile = process.env.GITHUB_OUTPUT;

  if (!outputFile) {
    return;
  }

  const delimiter = createOutputDelimiter();

  const stringValue = String(value ?? '');

  if (stringValue.includes(delimiter)) {
    throw new Error(
      `Unable to safely publish GitHub output: ${name}.`
    );
  }

  appendFileSync(
    outputFile,
    `${name}<<${delimiter}\n${stringValue}\n${delimiter}\n`,
    {
      encoding: 'utf8',
      flag: 'a',
    }
  );
}

function publishOutputs(metrics) {
  try {
    publishOutput(
      'python_validation_result',
      metrics.result
    );

    publishOutput(
      'python_validation_discovered',
      metrics.discovered
    );

    publishOutput(
      'python_validation_validated',
      metrics.validated
    );

    publishOutput(
      'python_validation_failed',
      metrics.failed
    );

    publishOutput(
      'python_validation_not_validated',
      metrics.notValidated
    );

    publishOutput(
      'python_validation_version',
      metrics.pythonVersion
    );

  } catch (error) {
    reportWarning(
      `Unable to publish GitHub Actions outputs: ${errorMessage(error)}`
    );
  }
}

// =============================================================================
// 16. VALIDATION SUMMARY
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
    '### Validation policy',
    '',
    '- Git-tracked Python source discovery.',
    '- Python source encoding validation.',
    '- Python AST syntax validation.',
    '- Python type-comment parsing.',
    '- Symbolic-link and path-boundary checks.',
    '- Isolated Python interpreter execution.',
    '- No application-module execution.',
    '- No intentional repository source modifications.',
    '',
  ].join('\n');
}

function publishSummary(metrics) {
  const summary = createSummary(metrics);

  const summaryFile =
    process.env.GITHUB_STEP_SUMMARY;

  if (!summaryFile) {
    log(summary);
    return;
  }

  const information = lstatSync(summaryFile);

  if (
    information.isSymbolicLink() ||
    !information.isFile()
  ) {
    throw new Error(
      'GitHub Actions summary destination is not a regular file.'
    );
  }

  appendFileSync(
    summaryFile,
    summary,
    {
      encoding: 'utf8',
      flag: 'a',
    }
  );
}

function publishSummarySafely(metrics) {
  try {
    publishSummary(metrics);

  } catch (error) {
    reportWarning(
      `Unable to publish validation summary: ${errorMessage(error)}`
    );
  }
}

// =============================================================================
// 17. METRICS
// =============================================================================

function createMetrics({
  discovered = 0,
  validated = 0,
  failed = 0,
  notValidated = 0,
  pythonVersion = 'Unavailable',
  result = 'CONFIGURATION ERROR',
}) {
  return Object.freeze({
    discovered,
    validated,
    failed,
    notValidated,
    pythonVersion,
    result,
  });
}

function printMetrics(metrics) {
  log('');
  log('PYTHON SOURCE VALIDATION');
  log('-'.repeat(72));

  log(`Files discovered  : ${metrics.discovered}`);
  log(`Files validated   : ${metrics.validated}`);
  log(`Files failed      : ${metrics.failed}`);
  log(`Not validated     : ${metrics.notValidated}`);
  log(`Python version    : ${metrics.pythonVersion}`);
  log(`Result            : ${metrics.result}`);

  log('-'.repeat(72));
}

// =============================================================================
// 18. HELP AND VERSION
// =============================================================================

function printHelp() {
  log(`
MedOrbits Python Source Validation Utility

Usage:
  node .github/scripts/validate-python.js

Options:
  --help       Display this help message.
  --version    Display validator version.

Environment:
  PYTHON
  PYTHON_EXECUTABLE
  PYTHON_VALIDATION_ROOT
  PYTHON_VALIDATION_TIMEOUT
  PYTHON_VALIDATION_MAX_BUFFER
  PYTHON_VALIDATION_STRICT_EMPTY

Exit codes:
  0  All tracked Python files passed.
  1  One or more source files failed validation.
  2  Configuration, runtime, Git, or execution failure.
`);
}

function handleInformationalArguments() {
  const args = process.argv.slice(2);

  const supported = new Set([
    '--help',
    '--version',
  ]);

  for (const argument of args) {
    if (!supported.has(argument)) {
      throw new Error(
        `Unsupported argument: ${argument}`
      );
    }
  }

  if (args.length > 1) {
    throw new Error(
      'Only one informational argument may be supplied.'
    );
  }

  if (args[0] === '--help') {
    printHelp();
    return true;
  }

  if (args[0] === '--version') {
    log(`${VERSION}`);
    return true;
  }

  return false;
}

// =============================================================================
// 19. MAIN EXECUTION
// =============================================================================

function main() {
  log('='.repeat(76));
  log('MEDORBITS GLOBAL | PYTHON SOURCE VALIDATION');
  log('='.repeat(76));

  log(`Version           : ${VERSION}`);
  log(`Policy            : ${POLICY}`);
  log(`Node.js           : ${process.version}`);

  // ---------------------------------------------------------------------------
  // 19.01. Informational arguments
  // ---------------------------------------------------------------------------

  try {
    if (handleInformationalArguments()) {
      return EXIT_CODES.SUCCESS;
    }

  } catch (error) {
    reportError(errorMessage(error));

    return EXIT_CODES.CONFIGURATION_ERROR;
  }

  // ---------------------------------------------------------------------------
  // 19.02. Node.js runtime validation
  // ---------------------------------------------------------------------------

  try {
    validateNodeRuntime();

  } catch (error) {
    reportError(errorMessage(error));

    return EXIT_CODES.CONFIGURATION_ERROR;
  }

  // ---------------------------------------------------------------------------
  // 19.03. Configuration validation
  // ---------------------------------------------------------------------------

  let configuration;

  try {
    configuration = createConfiguration();

    log(`Python executable : ${configuration.python}`);
    log(`Execution timeout : ${configuration.timeout} ms`);

  } catch (error) {
    reportError(errorMessage(error));

    return EXIT_CODES.CONFIGURATION_ERROR;
  }

  // ---------------------------------------------------------------------------
  // 19.04. Repository discovery
  // ---------------------------------------------------------------------------

  let root;

  try {
    root = discoverRepositoryRoot(
      configuration.root
    );

    log(`Repository root   : ${root}`);

  } catch (error) {
    reportError(errorMessage(error));

    return EXIT_CODES.CONFIGURATION_ERROR;
  }

  // ---------------------------------------------------------------------------
  // 19.05. Tracked Python source discovery
  // ---------------------------------------------------------------------------

  let filenames;

  try {
    filenames = discoverPythonFiles(root);

    log(`Discovered files  : ${filenames.length}`);

  } catch (error) {
    reportError(errorMessage(error));

    return EXIT_CODES.CONFIGURATION_ERROR;
  }

  // ---------------------------------------------------------------------------
  // 19.06. Empty-repository policy
  // ---------------------------------------------------------------------------

  if (
    filenames.length === 0 &&
    configuration.strictEmpty
  ) {
    reportError(
      'No Git-tracked Python source files were discovered.'
    );

    const metrics = createMetrics({
      discovered: 0,
      validated: 0,
      failed: 1,
      notValidated: 0,
      result: 'FAILED',
    });

    printMetrics(metrics);
    publishSummarySafely(metrics);
    publishOutputs(metrics);

    return EXIT_CODES.VALIDATION_FAILURE;
  }

  // ---------------------------------------------------------------------------
  // 19.07. Filesystem preflight
  // ---------------------------------------------------------------------------

  const inspection = inspectFiles(
    filenames,
    root
  );

  publishFileErrors(inspection.errors);

  log(`Filesystem valid  : ${inspection.valid.length}`);
  log(`Filesystem errors : ${inspection.errors.length}`);

  // ---------------------------------------------------------------------------
  // 19.08. Python source validation
  // ---------------------------------------------------------------------------

  let pythonResult;

  try {
    pythonResult = validateWithPython(
      inspection.valid,
      root,
      configuration
    );

  } catch (error) {
    reportError(errorMessage(error));

    const metrics = createMetrics({
      discovered: filenames.length,
      validated: 0,
      failed: inspection.errors.length,
      notValidated: inspection.valid.length,
      result: 'CONFIGURATION ERROR',
    });

    printMetrics(metrics);
    publishSummarySafely(metrics);
    publishOutputs(metrics);

    return EXIT_CODES.CONFIGURATION_ERROR;
  }

  // ---------------------------------------------------------------------------
  // 19.09. Publish Python source errors
  // ---------------------------------------------------------------------------

  publishPythonErrors(
    pythonResult.results
  );

  const totalValidated =
    pythonResult.validated;

  const totalFailed =
    inspection.errors.length +
    pythonResult.failed;

  // ---------------------------------------------------------------------------
  // 19.10. Final metrics
  // ---------------------------------------------------------------------------

  const metrics = createMetrics({
    discovered: filenames.length,
    validated: totalValidated,
    failed: totalFailed,
    notValidated: 0,
    pythonVersion: pythonResult.python_version,
    result: totalFailed === 0
      ? 'PASSED'
      : 'FAILED',
  });

  printMetrics(metrics);

  publishSummarySafely(metrics);
  publishOutputs(metrics);

  // ---------------------------------------------------------------------------
  // 19.11. Final status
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
// 20. PROCESS ENTRY POINT
// =============================================================================

try {
  process.exitCode = main();

} catch (error) {
  reportError(errorMessage(error));

  process.exitCode =
    EXIT_CODES.CONFIGURATION_ERROR;
}

// =============================================================================
// END OF MEDORBITS PYTHON SOURCE VALIDATION UTILITY
// POLICY  : MO-PYTHON-SOURCE-VALIDATION-001
// VERSION : 3.0.0
// =============================================================================