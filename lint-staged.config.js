
/**
 * MedOrbits -- lint-staged Configuration
 * File: /lint-staged.config.js
 * Project version: 3.0.0
 * Configuration revision: 3.0.0
 *
 * Purpose:
 *   Format and validate staged files before Git commits.
 *
 * Requirements:
 *   Node.js >= 22
 *   package.json: "type": "module"
 *   lint-staged
 *   prettier
 *   eslint
 *
 * Optional:
 *   stylelint
 *
 * Safety:
 *   - Operates only on files supplied by lint-staged.
 *   - Uses argument arrays instead of shell-interpolated filenames.
 *   - Does not install dependencies.
 *   - Does not run database migrations or deployments.
 *   - Does not run project tests.
 *   - Python validation does not generate bytecode.
 *   - Lockfiles are excluded from automatic formatting.
 *
 * Important:
 *   Formatting and ESLint fixes intentionally modify staged files.
 *   lint-staged re-adds successful modifications to the Git index.
 */

import { spawnSync } from 'node:child_process';
import path from 'node:path';

const PYTHON = process.env.PYTHON || 'python3';
const BASH = process.env.BASH || 'bash';

const LOCKFILES = new Set([
  'package-lock.json',
  'npm-shrinkwrap.json',
  'api/package-lock.json',
  'api/npm-shrinkwrap.json',
]);

/**
 * Run a local executable without invoking a shell.
 *
 * Filenames are passed as separate arguments, so spaces,
 * quotes and shell metacharacters are not interpreted.
 */
function runTool(command, args, description) {
  const result = spawnSync(command, args, {
    cwd: process.cwd(),
    encoding: 'utf8',
    stdio: 'inherit',
    windowsHide: true,
    maxBuffer: 10 * 1024 * 1024,
  });

  if (result.error) {
    throw new Error(
      `${description}: unable to start ${command}: ${result.error.message}`,
    );
  }

  if (result.signal) {
    throw new Error(
      `${description}: ${command} terminated by ${result.signal}`,
    );
  }

  if (result.status !== 0) {
    throw new Error(
      `${description}: ${command} exited with status ${result.status}`,
    );
  }
}

/**
 * Normalize a filename for lockfile comparisons.
 */
function normalizeFilename(filename) {
  return filename
    .replaceAll('\\', '/')
    .replace(/^\.\/+/, '');
}

/**
 * Exclude dependency lockfiles from automatic formatting.
 *
 * Lockfile formatting can create large, unnecessary diffs.
 */
function withoutLockfiles(files) {
  return files.filter((filename) => {
    const normalized = normalizeFilename(filename);
    const basename = path.posix.basename(normalized);

    return !LOCKFILES.has(normalized) &&
      basename !== 'package-lock.json' &&
      basename !== 'npm-shrinkwrap.json' &&
      basename !== 'yarn.lock' &&
      basename !== 'pnpm-lock.yaml';
  });
}

/**
 * Run Prettier formatting on staged files.
 */
async function prettierWrite(files) {
  const selected = withoutLockfiles(files);

  if (selected.length === 0) {
    return;
  }

  runTool(
    'prettier',
    ['--write', ...selected],
    'Prettier formatting failed',
  );
}

/**
 * Run Prettier followed by ESLint auto-fix.
 *
 * ESLint is run only after formatting succeeds.
 */
async function javascriptChecks(files) {
  if (files.length === 0) {
    return;
  }

  runTool(
    'prettier',
    ['--write', ...files],
    'JavaScript formatting failed',
  );

  runTool(
    'eslint',
    ['--fix', ...files],
    'ESLint validation failed',
  );
}

/**
 * Validate Python syntax without creating __pycache__.
 *
 * Uses ast.parse() rather than py_compile.
 */
async function pythonChecks(files) {
  if (files.length === 0) {
    return;
  }

  const validator = String.raw`
import ast
import pathlib
import sys

failed = False

for filename in sys.argv[1:]:
    path = pathlib.Path(filename)

    try:
        source = path.read_text(encoding="utf-8")
        ast.parse(source, filename=str(path))
        print(f"[PASS] Python syntax: {path}")

    except (OSError, UnicodeError, SyntaxError) as exc:
        print(f"[FAIL] Python syntax: {path}: {exc}", file=sys.stderr)
        failed = True

sys.exit(1 if failed else 0)
`;

  runTool(
    PYTHON,
    ['-c', validator, ...files],
    'Python syntax validation failed',
  );
}

/**
 * Validate Bash syntax without executing scripts.
 */
async function shellChecks(files) {
  if (files.length === 0) {
    return;
  }

  runTool(
    BASH,
    ['-n', ...files],
    'Shell syntax validation failed',
  );
}

/**
 * Format CSS and related stylesheet files.
 */
async function stylesheetChecks(files) {
  await prettierWrite(files);
}

/**
 * Format documentation and configuration files.
 */
async function documentationChecks(files) {
  await prettierWrite(files);
}

/**
 * Format JSON configuration files, excluding npm lockfiles.
 */
async function jsonChecks(files) {
  await prettierWrite(files);
}

/**
 * Export lint-staged configuration.
 *
 * Each glob is intentionally separate to avoid running
 * incompatible tools against the same file.
 */
export default {
  // HTML documents
  '**/*.{html,htm}': prettierWrite,

  // CSS / SCSS / LESS
  '**/*.{css,scss,less}': stylesheetChecks,

  // JavaScript and JSX
  '**/*.{js,mjs,cjs,jsx}': javascriptChecks,

  // TypeScript
  '**/*.{ts,mts,cts,tsx}': javascriptChecks,

  // JSON and JSONC configuration
  '**/*.{json,jsonc}': jsonChecks,

  // Markdown documentation
  '**/*.{md,mdx}': documentationChecks,

  // YAML configuration and GitHub Actions
  '**/*.{yml,yaml}': documentationChecks,

  // GraphQL documents
  '**/*.{graphql,gql}': documentationChecks,

  // Python source files
  '**/*.py': pythonChecks,

  // Shell scripts
  '**/*.sh': shellChecks,
};
