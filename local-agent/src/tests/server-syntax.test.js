
'use strict';

/**
 * MedOrbits Local Agent -- Server and JavaScript Syntax Tests
 * File: /local-agent/src/tests/server-syntax.test.js
 * Version: 1.1.0
 *
 * Runtime: Node.js 20+
 * Dependencies: Node.js built-in test runner only
 *
 * Run:
 *   node --test local-agent/src/tests/server-syntax.test.js
 *
 * Coverage:
 * - Repository and local-agent directory validation
 * - Node.js runtime validation
 * - Main entry-point validation
 * - JavaScript source discovery
 * - Symlink-safe source discovery
 * - Repository boundary enforcement
 * - Maximum file-count enforcement
 * - JavaScript syntax validation
 * - Syntax error reporting
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const REPOSITORY_ROOT = path.resolve(__dirname, '../../..');
const AGENT_ROOT = path.resolve(__dirname, '../..');
const SOURCE_ROOT = path.join(AGENT_ROOT, 'src');

const EXCLUDED_DIRECTORIES = new Set([
  '.git',
  'node_modules',
  'coverage',
  'dist',
  'build',
  '.next',
  '.cache',
  'vendor',
  'venv',
  '.venv'
]);

const EXCLUDED_FILES = new Set([
  'package-lock.json',
  'npm-shrinkwrap.json',
  'yarn.lock',
  'pnpm-lock.yaml'
]);

const MAX_FILES = 5000;
const SYNTAX_TIMEOUT_MS = 15000;
const SYNTAX_MAX_BUFFER = 1024 * 1024;

/* -------------------------------------------------------------------------- */
/* Path helpers                                                               */
/* -------------------------------------------------------------------------- */

function isInsideRoot(root, target) {
  const relative = path.relative(root, target);

  return (
    relative === '' ||
    (
      relative !== '..' &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative)
    )
  );
}

function createTemporaryDirectory(prefix = 'medorbits-syntax-') {
  return fs.mkdtempSync(
    path.join(os.tmpdir(), prefix)
  );
}

function removeTemporaryDirectory(directory) {
  if (!directory || !fs.existsSync(directory)) {
    return;
  }

  fs.rmSync(directory, {
    recursive: true,
    force: true,
    maxRetries: 3,
    retryDelay: 100
  });
}

function canCreateSymlinks(error) {
  return [
    'EPERM',
    'EACCES',
    'ENOTSUP',
    'ENOSYS'
  ].includes(error.code);
}

/* -------------------------------------------------------------------------- */
/* JavaScript discovery                                                       */
/* -------------------------------------------------------------------------- */

/**
 * Collect JavaScript source files without following symbolic links.
 *
 * @param {string} startDirectory Directory to scan.
 * @param {string} allowedRoot Canonical filesystem boundary.
 * @param {number} maxFiles Maximum permitted number of files.
 * @returns {string[]} Sorted absolute file paths.
 */
function collectJavaScriptFiles(
  startDirectory,
  allowedRoot = AGENT_ROOT,
  maxFiles = MAX_FILES
) {
  if (
    typeof startDirectory !== 'string' ||
    !startDirectory.trim()
  ) {
    throw new TypeError('startDirectory must be a non-empty string.');
  }

  if (
    typeof allowedRoot !== 'string' ||
    !allowedRoot.trim()
  ) {
    throw new TypeError('allowedRoot must be a non-empty string.');
  }

  if (!Number.isSafeInteger(maxFiles) || maxFiles < 1) {
    throw new TypeError('maxFiles must be a positive integer.');
  }

  if (!fs.existsSync(startDirectory)) {
    return [];
  }

  const realRoot = fs.realpathSync(allowedRoot);
  const realStart = fs.realpathSync(startDirectory);

  if (!isInsideRoot(realRoot, realStart)) {
    throw new Error(
      `Source directory resolves outside allowed root: ${startDirectory}`
    );
  }

  const results = [];
  const visitedDirectories = new Set();

  function walk(directory) {
    const realDirectory = fs.realpathSync(directory);

    if (!isInsideRoot(realRoot, realDirectory)) {
      throw new Error(
        `Directory resolves outside allowed root: ${directory}`
      );
    }

    if (visitedDirectories.has(realDirectory)) {
      return;
    }

    visitedDirectories.add(realDirectory);

    const entries = fs.readdirSync(directory, {
      withFileTypes: true
    });

    for (const entry of entries) {
      if (EXCLUDED_DIRECTORIES.has(entry.name)) {
        continue;
      }

      const fullPath = path.join(directory, entry.name);

      // Never follow symbolic links.
      if (entry.isSymbolicLink()) {
        continue;
      }

      if (entry.isDirectory()) {
        walk(fullPath);
        continue;
      }

      if (
        !entry.isFile() ||
        EXCLUDED_FILES.has(entry.name)
      ) {
        continue;
      }

      if (!/\.(?:cjs|js|mjs)$/i.test(entry.name)) {
        continue;
      }

      // Check the actual filesystem object again.
      // This prevents accidentally accepting a replaced symlink
      // discovered between directory enumeration and this check.
      const stat = fs.lstatSync(fullPath);

      if (stat.isSymbolicLink() || !stat.isFile()) {
        continue;
      }

      const realFile = fs.realpathSync(fullPath);

      if (!isInsideRoot(realRoot, realFile)) {
        throw new Error(
          `File resolves outside allowed root: ${fullPath}`
        );
      }

      if (results.length >= maxFiles) {
        throw new Error(
          `JavaScript file limit exceeded (${maxFiles}).`
        );
      }

      results.push(fullPath);
    }
  }

  walk(realStart);

  return results.sort();
}

/* -------------------------------------------------------------------------- */
/* JavaScript syntax checker                                                  */
/* -------------------------------------------------------------------------- */

function checkJavaScriptSyntax(filePath) {
  const relativeFile = path.relative(
    REPOSITORY_ROOT,
    filePath
  );

  const result = spawnSync(
    process.execPath,
    ['--check', filePath],
    {
      cwd: REPOSITORY_ROOT,
      encoding: 'utf8',
      timeout: SYNTAX_TIMEOUT_MS,
      maxBuffer: SYNTAX_MAX_BUFFER,
      windowsHide: true,
      shell: false
    }
  );

  if (result.error) {
    return {
      file: relativeFile,
      ok: false,
      message: result.error.message
    };
  }

  if (result.signal) {
    return {
      file: relativeFile,
      ok: false,
      message: `Node syntax check terminated by signal ${result.signal}`
    };
  }

  if (result.status !== 0) {
    return {
      file: relativeFile,
      ok: false,
      message: (
        result.stderr ||
        result.stdout ||
        `Syntax check failed with exit code ${result.status}`
      ).trim()
    };
  }

  return {
    file: relativeFile,
    ok: true,
    message: 'Syntax OK'
  };
}

/* -------------------------------------------------------------------------- */
/* Repository tests                                                           */
/* -------------------------------------------------------------------------- */

test('repository root exists', () => {
  assert.ok(
    fs.existsSync(REPOSITORY_ROOT),
    `Missing repository root: ${REPOSITORY_ROOT}`
  );

  assert.ok(
    fs.statSync(REPOSITORY_ROOT).isDirectory(),
    'Repository root must be a directory.'
  );
});

test('local-agent directory exists', () => {
  assert.ok(
    fs.existsSync(AGENT_ROOT),
    `Missing local-agent directory: ${AGENT_ROOT}`
  );

  assert.ok(
    fs.statSync(AGENT_ROOT).isDirectory(),
    'local-agent must be a directory.'
  );
});

test('local-agent source directory exists', () => {
  assert.ok(
    fs.existsSync(SOURCE_ROOT),
    `Missing source directory: ${SOURCE_ROOT}`
  );

  assert.ok(
    fs.statSync(SOURCE_ROOT).isDirectory(),
    'local-agent/src must be a directory.'
  );
});

test('Node.js runtime is available and meets minimum version', () => {
  const result = spawnSync(
    process.execPath,
    ['--version'],
    {
      encoding: 'utf8',
      timeout: 5000,
      windowsHide: true,
      shell: false
    }
  );

  assert.ifError(result.error);

  assert.equal(
    result.status,
    0,
    result.stderr || 'Unable to execute Node.js.'
  );

  const version = result.stdout.trim();

  assert.match(
    version,
    /^v\d+\.\d+\.\d+/,
    'Node.js returned an invalid version string.'
  );

  const major = Number(
    version.replace(/^v/, '').split('.')[0]
  );

  assert.ok(
    major >= 20,
    `Node.js 20 or newer is required; found ${version}`
  );
});

test('main local-agent entry point exists', () => {
  const entryPoint = path.join(
    AGENT_ROOT,
    'src',
    'index.js'
  );

  assert.ok(
    fs.existsSync(entryPoint),
    `Missing entry point: ${entryPoint}`
  );

  assert.ok(
    fs.statSync(entryPoint).isFile(),
    'Main entry point must be a regular file.'
  );
});

/* -------------------------------------------------------------------------- */
/* Discovery tests                                                            */
/* -------------------------------------------------------------------------- */

test('discovers JavaScript files inside local-agent/src', () => {
  const files = collectJavaScriptFiles(SOURCE_ROOT);

  assert.ok(
    files.length > 0,
    `No JavaScript files found in ${SOURCE_ROOT}`
  );

  for (const file of files) {
    assert.ok(
      isInsideRoot(
        fs.realpathSync(AGENT_ROOT),
        fs.realpathSync(file)
      ),
      `Discovered file is outside local-agent: ${file}`
    );
  }
});

test('discovers JavaScript extensions case-insensitively', (t) => {
  const root = createTemporaryDirectory();
  t.after(() => removeTemporaryDirectory(root));

  const source = path.join(root, 'src');
  fs.mkdirSync(source);

  const names = [
    'first.js',
    'second.cjs',
    'third.mjs',
    'ignored.txt'
  ];

  for (const name of names) {
    fs.writeFileSync(
      path.join(source, name),
      "'use strict';\n"
    );
  }

  const files = collectJavaScriptFiles(source, root);

  assert.deepEqual(
    files.map((file) => path.basename(file)),
    ['first.js', 'second.cjs', 'third.mjs']
  );
});

test('excludes configured dependency and build directories', (t) => {
  const root = createTemporaryDirectory();
  t.after(() => removeTemporaryDirectory(root));

  const source = path.join(root, 'src');
  fs.mkdirSync(source);

  for (const directory of EXCLUDED_DIRECTORIES) {
    const excluded = path.join(source, directory);

    fs.mkdirSync(excluded, {
      recursive: true
    });

    fs.writeFileSync(
      path.join(excluded, 'ignored.js'),
      'const ignored = true;'
    );
  }

  fs.writeFileSync(
    path.join(source, 'valid.js'),
    'const valid = true;'
  );

  const files = collectJavaScriptFiles(source, root);

  assert.deepEqual(
    files.map((file) => path.basename(file)),
    ['valid.js']
  );
});

test('excludes package-manager lockfiles', (t) => {
  const root = createTemporaryDirectory();
  t.after(() => removeTemporaryDirectory(root));

  const source = path.join(root, 'src');
  fs.mkdirSync(source);

  for (const file of EXCLUDED_FILES) {
    fs.writeFileSync(
      path.join(source, file),
      '{}'
    );
  }

  fs.writeFileSync(
    path.join(source, 'valid.js'),
    'const valid = true;'
  );

  const files = collectJavaScriptFiles(source, root);

  assert.deepEqual(
    files.map((file) => path.basename(file)),
    ['valid.js']
  );
});

test('returns an empty list for a missing source directory', (t) => {
  const root = createTemporaryDirectory();
  t.after(() => removeTemporaryDirectory(root));

  const missing = path.join(root, 'missing');

  assert.deepEqual(
    collectJavaScriptFiles(missing, root),
    []
  );
});

test('rejects a source directory outside the allowed root', (t) => {
  const root = createTemporaryDirectory();
  const outside = createTemporaryDirectory();

  t.after(() => removeTemporaryDirectory(root));
  t.after(() => removeTemporaryDirectory(outside));

  assert.throws(
    () => collectJavaScriptFiles(outside, root),
    /outside allowed root/
  );
});

test('rejects invalid discovery limits', (t) => {
  const root = createTemporaryDirectory();
  t.after(() => removeTemporaryDirectory(root));

  const source = path.join(root, 'src');
  fs.mkdirSync(source);

  for (const limit of [0, -1, 1.5, '10', null]) {
    assert.throws(
      () => collectJavaScriptFiles(source, root, limit),
      /maxFiles must be a positive integer/
    );
  }
});

test('enforces the JavaScript file limit', (t) => {
  const root = createTemporaryDirectory();
  t.after(() => removeTemporaryDirectory(root));

  const source = path.join(root, 'src');
  fs.mkdirSync(source);

  for (let index = 0; index < 4; index += 1) {
    fs.writeFileSync(
      path.join(source, `file-${index}.js`),
      'const valid = true;'
    );
  }

  assert.throws(
    () => collectJavaScriptFiles(source, root, 3),
    /JavaScript file limit exceeded/
  );
});

test('does not follow symbolic links during discovery', (t) => {
  const root = createTemporaryDirectory();
  const outside = createTemporaryDirectory();

  t.after(() => removeTemporaryDirectory(root));
  t.after(() => removeTemporaryDirectory(outside));

  const source = path.join(root, 'src');
  const linkedDirectory = path.join(source, 'linked-outside');

  fs.mkdirSync(source);

  fs.writeFileSync(
    path.join(source, 'valid.js'),
    "'use strict';\nconst valid = true;\n"
  );

  fs.writeFileSync(
    path.join(outside, 'outside.js'),
    "'use strict';\nconst outside = true;\n"
  );

  try {
    fs.symlinkSync(
      outside,
      linkedDirectory,
      'dir'
    );
  } catch (error) {
    if (canCreateSymlinks(error)) {
      t.skip(`Symbolic links unavailable: ${error.code}`);
      return;
    }

    throw error;
  }

  const files = collectJavaScriptFiles(source, root);

  assert.deepEqual(
    files.map((file) => path.basename(file)),
    ['valid.js']
  );
});

test('does not follow symbolic links to individual JavaScript files', (t) => {
  const root = createTemporaryDirectory();
  const outside = createTemporaryDirectory();

  t.after(() => removeTemporaryDirectory(root));
  t.after(() => removeTemporaryDirectory(outside));

  const source = path.join(root, 'src');

  fs.mkdirSync(source);

  fs.writeFileSync(
    path.join(source, 'valid.js'),
    'const valid = true;'
  );

  const outsideFile = path.join(
    outside,
    'outside.js'
  );

  fs.writeFileSync(
    outsideFile,
    'const outside = true;'
  );

  const linkPath = path.join(
    source,
    'linked.js'
  );

  try {
    fs.symlinkSync(
      outsideFile,
      linkPath,
      'file'
    );
  } catch (error) {
    if (canCreateSymlinks(error)) {
      t.skip(`Symbolic links unavailable: ${error.code}`);
      return;
    }

    throw error;
  }

  const files = collectJavaScriptFiles(source, root);

  assert.deepEqual(
    files.map((file) => path.basename(file)),
    ['valid.js']
  );
});

test('canonicalizes a symlinked source directory inside the allowed root', (t) => {
  const root = createTemporaryDirectory();
  t.after(() => removeTemporaryDirectory(root));

  const source = path.join(root, 'src');
  const alias = path.join(root, 'source-alias');

  fs.mkdirSync(source);

  fs.writeFileSync(
    path.join(source, 'valid.js'),
    'const valid = true;'
  );

  try {
    fs.symlinkSync(source, alias, 'dir');
  } catch (error) {
    if (canCreateSymlinks(error)) {
      t.skip(`Symbolic links unavailable: ${error.code}`);
      return;
    }

    throw error;
  }

  const files = collectJavaScriptFiles(alias, root);

  assert.equal(files.length, 1);

  assert.equal(
    fs.realpathSync(files[0]),
    fs.realpathSync(path.join(source, 'valid.js'))
  );
});

test('rejects a symlinked source directory outside the allowed root', (t) => {
  const root = createTemporaryDirectory();
  const outside = createTemporaryDirectory();

  t.after(() => removeTemporaryDirectory(root));
  t.after(() => removeTemporaryDirectory(outside));

  const alias = path.join(root, 'source-alias');

  fs.writeFileSync(
    path.join(outside, 'outside.js'),
    'const outside = true;'
  );

  try {
    fs.symlinkSync(outside, alias, 'dir');
  } catch (error) {
    if (canCreateSymlinks(error)) {
      t.skip(`Symbolic links unavailable: ${error.code}`);
      return;
    }

    throw error;
  }

  assert.throws(
    () => collectJavaScriptFiles(alias, root),
    /outside allowed root/
  );
});

/* -------------------------------------------------------------------------- */
/* Syntax checker tests                                                       */
/* -------------------------------------------------------------------------- */

test('all discovered local-agent JavaScript files have valid syntax', (t) => {
  if (!fs.existsSync(SOURCE_ROOT)) {
    t.skip('No local-agent/src directory exists yet.');
    return;
  }

  const files = collectJavaScriptFiles(SOURCE_ROOT);

  assert.ok(
    files.length > 0,
    `No JavaScript files found in ${SOURCE_ROOT}`
  );

  const failures = [];

  for (const file of files) {
    const result = checkJavaScriptSyntax(file);

    if (!result.ok) {
      failures.push(result);
    }
  }

  assert.deepEqual(
    failures,
    [],
    failures.map((failure) =>
      `\n${failure.file}\n${failure.message}`
    ).join('\n')
  );
});

test('syntax checker accepts valid CommonJS JavaScript', (t) => {
  const root = createTemporaryDirectory();
  t.after(() => removeTemporaryDirectory(root));

  const file = path.join(root, 'valid.cjs');

  fs.writeFileSync(
    file,
    [
      "'use strict';",
      'const value = 42;',
      'module.exports = value;',
      ''
    ].join('\n')
  );

  const result = checkJavaScriptSyntax(file);

  assert.equal(result.ok, true);
  assert.equal(result.message, 'Syntax OK');
});

test('syntax checker reports malformed JavaScript', (t) => {
  const root = createTemporaryDirectory();
  t.after(() => removeTemporaryDirectory(root));

  const invalidFile = path.join(root, 'invalid.js');

  fs.writeFileSync(
    invalidFile,
    [
      'function broken( {',
      '  return true;',
      ''
    ].join('\n')
  );

  const result = checkJavaScriptSyntax(invalidFile);

  assert.equal(result.ok, false);

  assert.match(
    result.message,
    /SyntaxError|Unexpected|missing|expected/i
  );
});

test('syntax checker accepts valid ES module syntax', (t) => {
  const root = createTemporaryDirectory();
  t.after(() => removeTemporaryDirectory(root));

  const file = path.join(root, 'valid.mjs');

  fs.writeFileSync(
    file,
    [
      'export const value = 42;',
      ''
    ].join('\n')
  );

  const result = checkJavaScriptSyntax(file);

  assert.equal(result.ok, true);
  assert.equal(result.message, 'Syntax OK');
});

test('syntax checker reports its file path in results', (t) => {
  const root = createTemporaryDirectory();
  t.after(() => removeTemporaryDirectory(root));

  const file = path.join(root, 'valid.js');

  fs.writeFileSync(
    file,
    'const valid = true;'
  );

  const result = checkJavaScriptSyntax(file);

  assert.equal(
    result.file,
    path.relative(REPOSITORY_ROOT, file)
  );
});
