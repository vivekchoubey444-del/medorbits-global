
'use strict';

/**
 * MedOrbits Local Agent -- Filesystem Path Guard Tests
 * File: /local-agent/src/tests/path-guard.test.js
 * Version: 1.1.0
 *
 * Runtime: Node.js 20+
 * Dependencies: Node.js built-in test runner only
 *
 * Run:
 *   node --test local-agent/src/tests/path-guard.test.js
 *
 * Coverage:
 * - Valid repository-relative paths
 * - Absolute path rejection
 * - Parent traversal rejection
 * - Invalid path input
 * - File and directory symlink escapes
 * - Symlink escapes with missing targets
 * - Symlinked repository-root canonicalization
 * - Null-byte rejection
 * - Shared-prefix sibling directory protection
 * - Normalized traversal rejection
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { resolveInsideRoot } = require('../index');

/* -------------------------------------------------------------------------- */
/* Test helpers                                                               */
/* -------------------------------------------------------------------------- */

const PATH_REJECTION_CODES = new Set([
  'PATH_NOT_ALLOWED',
  'PATH_OUTSIDE_ROOT',
  'INVALID_PATH',
  'INVALID_ROOT',
  'SYMLINK_NOT_ALLOWED'
]);

function createSandbox() {
  const parent = fs.mkdtempSync(
    path.join(os.tmpdir(), 'medorbits-path-guard-')
  );

  const root = path.join(parent, 'repository');
  const outside = path.join(parent, 'outside');

  fs.mkdirSync(root, { recursive: true });
  fs.mkdirSync(outside, { recursive: true });

  fs.writeFileSync(
    path.join(root, 'safe.txt'),
    'safe'
  );

  fs.writeFileSync(
    path.join(outside, 'secret.txt'),
    'secret'
  );

  return {
    parent,
    root,
    outside,

    cleanup() {
      fs.rmSync(parent, {
        recursive: true,
        force: true,
        maxRetries: 3,
        retryDelay: 100
      });
    }
  };
}

function resolvePath(root, candidate, options = {}) {
  return resolveInsideRoot(root, candidate, options);
}

function assertPathRejected(root, candidate, options = {}) {
  assert.throws(
    () => resolvePath(root, candidate, options),
    (error) => {
      assert.ok(
        error instanceof Error,
        'Expected a filesystem path validation error.'
      );

      assert.ok(
        PATH_REJECTION_CODES.has(error.code),
        `Unexpected path error code: ${error.code}`
      );

      return true;
    }
  );
}

function createSymlinkOrSkip(t, target, linkPath, type = 'file') {
  try {
    fs.symlinkSync(target, linkPath, type);
    return true;
  } catch (error) {
    const unavailableCodes = [
      'EPERM',
      'EACCES',
      'ENOTSUP',
      'ENOSYS'
    ];

    if (unavailableCodes.includes(error.code)) {
      t.skip(`Symbolic links unavailable: ${error.code}`);
      return false;
    }

    throw error;
  }
}

/* -------------------------------------------------------------------------- */
/* Valid path tests                                                           */
/* -------------------------------------------------------------------------- */

test('accepts a file inside the repository root', (t) => {
  const sandbox = createSandbox();
  t.after(() => sandbox.cleanup());

  const resolved = resolvePath(
    sandbox.root,
    'safe.txt'
  );

  assert.equal(
    resolved,
    path.join(fs.realpathSync(sandbox.root), 'safe.txt')
  );

  assert.equal(
    fs.readFileSync(resolved, 'utf8'),
    'safe'
  );
});

test('accepts a nested file inside the repository root', (t) => {
  const sandbox = createSandbox();
  t.after(() => sandbox.cleanup());

  const nestedDirectory = path.join(
    sandbox.root,
    'src',
    'utils'
  );

  fs.mkdirSync(nestedDirectory, {
    recursive: true
  });

  const nestedFile = path.join(
    nestedDirectory,
    'helper.js'
  );

  fs.writeFileSync(
    nestedFile,
    'module.exports = {};'
  );

  const resolved = resolvePath(
    sandbox.root,
    'src/utils/helper.js'
  );

  assert.equal(resolved, nestedFile);
  assert.equal(
    fs.readFileSync(resolved, 'utf8'),
    'module.exports = {};'
  );
});

test('accepts a valid path containing spaces', (t) => {
  const sandbox = createSandbox();
  t.after(() => sandbox.cleanup());

  const directory = path.join(
    sandbox.root,
    'project files'
  );

  fs.mkdirSync(directory);

  const file = path.join(
    directory,
    'example file.txt'
  );

  fs.writeFileSync(file, 'valid');

  const resolved = resolvePath(
    sandbox.root,
    'project files/example file.txt'
  );

  assert.equal(resolved, file);
});

/* -------------------------------------------------------------------------- */
/* Traversal and absolute path tests                                          */
/* -------------------------------------------------------------------------- */

test('rejects paths that traverse outside the repository', (t) => {
  const sandbox = createSandbox();
  t.after(() => sandbox.cleanup());

  assertPathRejected(
    sandbox.root,
    '../outside/secret.txt'
  );
});

test('rejects absolute paths outside the repository', (t) => {
  const sandbox = createSandbox();
  t.after(() => sandbox.cleanup());

  const externalFile = path.join(
    sandbox.outside,
    'secret.txt'
  );

  assertPathRejected(
    sandbox.root,
    externalFile
  );
});

test('rejects the repository root parent traversal', (t) => {
  const sandbox = createSandbox();
  t.after(() => sandbox.cleanup());

  assertPathRejected(
    sandbox.root,
    '..'
  );
});

test('rejects normalized parent traversal', (t) => {
  const sandbox = createSandbox();
  t.after(() => sandbox.cleanup());

  assertPathRejected(
    sandbox.root,
    'src/../../outside/secret.txt'
  );
});

test('rejects paths that escape through a sibling directory', (t) => {
  const sandbox = createSandbox();
  t.after(() => sandbox.cleanup());

  const sibling = `${sandbox.root}-outside`;

  fs.mkdirSync(sibling, {
    recursive: true
  });

  t.after(() => {
    fs.rmSync(sibling, {
      recursive: true,
      force: true
    });
  });

  const secretFile = path.join(
    sibling,
    'secret.txt'
  );

  fs.writeFileSync(secretFile, 'secret');

  assertPathRejected(
    sandbox.root,
    secretFile
  );
});

test('rejects outside directory expressed as a relative path', (t) => {
  const sandbox = createSandbox();
  t.after(() => sandbox.cleanup());

  const relative = path.relative(
    sandbox.root,
    path.join(sandbox.outside, 'secret.txt')
  );

  assertPathRejected(
    sandbox.root,
    relative
  );
});

/* -------------------------------------------------------------------------- */
/* Invalid input tests                                                        */
/* -------------------------------------------------------------------------- */

test('rejects empty and non-string candidate paths', (t) => {
  const sandbox = createSandbox();
  t.after(() => sandbox.cleanup());

  const invalidCandidates = [
    '',
    '   ',
    null,
    undefined,
    42,
    {},
    [],
    false
  ];

  for (const candidate of invalidCandidates) {
    assert.throws(
      () => resolvePath(sandbox.root, candidate),
      (error) => {
        assert.ok(
          error instanceof Error,
          `Candidate ${String(candidate)} should produce an Error.`
        );

        assert.equal(
          error.code,
          'INVALID_PATH',
          `Unexpected error for candidate ${String(candidate)}`
        );

        return true;
      }
    );
  }
});

test('rejects null bytes in candidate paths', (t) => {
  const sandbox = createSandbox();
  t.after(() => sandbox.cleanup());

  assert.throws(
    () => resolvePath(
      sandbox.root,
      'safe.txt\u0000unexpected'
    ),
    (error) => {
      assert.ok(error instanceof Error);
      assert.ok(
        PATH_REJECTION_CODES.has(error.code),
        `Unexpected error code: ${error.code}`
      );
      return true;
    }
  );
});

/* -------------------------------------------------------------------------- */
/* File symbolic-link tests                                                   */
/* -------------------------------------------------------------------------- */

test('rejects a symbolic link pointing outside the repository', (t) => {
  const sandbox = createSandbox();
  t.after(() => sandbox.cleanup());

  const linkPath = path.join(
    sandbox.root,
    'external-link.txt'
  );

  const target = path.join(
    sandbox.outside,
    'secret.txt'
  );

  if (!createSymlinkOrSkip(t, target, linkPath, 'file')) {
    return;
  }

  assertPathRejected(
    sandbox.root,
    'external-link.txt'
  );
});

test('rejects a symbolic link escape when the target does not exist', (t) => {
  const sandbox = createSandbox();
  t.after(() => sandbox.cleanup());

  const missingTarget = path.join(
    sandbox.outside,
    'missing-secret.txt'
  );

  const linkPath = path.join(
    sandbox.root,
    'missing-external-link.txt'
  );

  if (!createSymlinkOrSkip(
    t,
    missingTarget,
    linkPath,
    'file'
  )) {
    return;
  }

  assertPathRejected(
    sandbox.root,
    'missing-external-link.txt'
  );
});

/* -------------------------------------------------------------------------- */
/* Directory symbolic-link tests                                              */
/* -------------------------------------------------------------------------- */

test('rejects a directory symbolic link pointing outside the repository', (t) => {
  const sandbox = createSandbox();
  t.after(() => sandbox.cleanup());

  const linkPath = path.join(
    sandbox.root,
    'external-directory'
  );

  if (!createSymlinkOrSkip(
    t,
    sandbox.outside,
    linkPath,
    'dir'
  )) {
    return;
  }

  assertPathRejected(
    sandbox.root,
    'external-directory/secret.txt'
  );
});

test('rejects traversal through a symlinked parent directory', (t) => {
  const sandbox = createSandbox();
  t.after(() => sandbox.cleanup());

  const linkPath = path.join(
    sandbox.root,
    'external-parent'
  );

  if (!createSymlinkOrSkip(
    t,
    sandbox.outside,
    linkPath,
    'dir'
  )) {
    return;
  }

  assertPathRejected(
    sandbox.root,
    'external-parent/secret.txt'
  );
});

test('rejects symlink escapes when the target file does not exist', (t) => {
  const sandbox = createSandbox();
  t.after(() => sandbox.cleanup());

  const linkPath = path.join(
    sandbox.root,
    'external-parent'
  );

  if (!createSymlinkOrSkip(
    t,
    sandbox.outside,
    linkPath,
    'dir'
  )) {
    return;
  }

  assertPathRejected(
    sandbox.root,
    'external-parent/new-file.txt'
  );
});

test('rejects nested symlink escapes', (t) => {
  const sandbox = createSandbox();
  t.after(() => sandbox.cleanup());

  const internalDirectory = path.join(
    sandbox.root,
    'src'
  );

  fs.mkdirSync(internalDirectory);

  const firstLink = path.join(
    internalDirectory,
    'external'
  );

  if (!createSymlinkOrSkip(
    t,
    sandbox.outside,
    firstLink,
    'dir'
  )) {
    return;
  }

  assertPathRejected(
    sandbox.root,
    'src/external/secret.txt'
  );
});

/* -------------------------------------------------------------------------- */
/* Repository root canonicalization tests                                     */
/* -------------------------------------------------------------------------- */

test('canonicalizes a symlinked repository root', (t) => {
  const sandbox = createSandbox();
  t.after(() => sandbox.cleanup());

  const rootLink = path.join(
    sandbox.parent,
    'repository-link'
  );

  if (!createSymlinkOrSkip(
    t,
    sandbox.root,
    rootLink,
    'dir'
  )) {
    return;
  }

  const resolved = resolvePath(
    rootLink,
    'safe.txt'
  );

  const canonicalRoot = fs.realpathSync(sandbox.root);
  const canonicalFile = fs.realpathSync(
    path.join(sandbox.root, 'safe.txt')
  );

  assert.equal(
    fs.realpathSync(resolved),
    canonicalFile
  );

  const relative = path.relative(
    canonicalRoot,
    fs.realpathSync(resolved)
  );

  assert.ok(
    relative === '' ||
    (
      !path.isAbsolute(relative) &&
      relative !== '..' &&
      !relative.startsWith(`..${path.sep}`)
    ),
    'Resolved file must remain inside the canonical repository root.'
  );
});

/* -------------------------------------------------------------------------- */
/* Path boundary tests                                                        */
/* -------------------------------------------------------------------------- */

test('does not permit a sibling directory with a shared prefix', (t) => {
  const sandbox = createSandbox();
  t.after(() => sandbox.cleanup());

  const sibling = `${sandbox.root}-outside`;

  fs.mkdirSync(sibling, {
    recursive: true
  });

  t.after(() => {
    fs.rmSync(sibling, {
      recursive: true,
      force: true
    });
  });

  const secretFile = path.join(
    sibling,
    'secret.txt'
  );

  fs.writeFileSync(secretFile, 'secret');

  assertPathRejected(
    sandbox.root,
    secretFile
  );
});

test('rejects paths that normalize to an outside location', (t) => {
  const sandbox = createSandbox();
  t.after(() => sandbox.cleanup());

  const candidates = [
    '../outside/secret.txt',
    'src/../../outside/secret.txt',
    'a/b/../../../outside/secret.txt'
  ];

  for (const candidate of candidates) {
    assertPathRejected(
      sandbox.root,
      candidate
    );
  }
});

/* -------------------------------------------------------------------------- */
/* Nonexistent path tests                                                     */
/* -------------------------------------------------------------------------- */

test('allows a non-existing destination inside the repository', (t) => {
  const sandbox = createSandbox();
  t.after(() => sandbox.cleanup());

  const resolved = resolvePath(
    sandbox.root,
    'generated/new-file.json'
  );

  assert.equal(
    resolved,
    path.join(
      fs.realpathSync(sandbox.root),
      'generated',
      'new-file.json'
    )
  );
});

test('rejects a non-existing destination outside the repository', (t) => {
  const sandbox = createSandbox();
  t.after(() => sandbox.cleanup());

  assertPathRejected(
    sandbox.root,
    '../outside/new-file.json'
  );
});
