
'use strict';

/**
 * MedOrbits Local Agent -- Path Guard
 * ----------------------------------
 * Node.js 20+
 *
 * Security controls:
 * - Repository-root confinement
 * - Path traversal prevention
 * - Cross-platform path validation
 * - Symlink escape detection
 * - Protected files and directories
 * - Read/write/delete operation policies
 * - File-size limits
 * - No third-party dependencies
 *
 * Important:
 * Filesystem validation reduces path attacks but cannot completely
 * eliminate TOCTOU races when another process can modify directories.
 */

const fs = require('node:fs');
const path = require('node:path');

const PATH_GUARD_VERSION = '1.1.0';

const DEFAULT_PROTECTED_DIRECTORIES = Object.freeze([
  '.git',
  'node_modules',
  '.ssh',
  '.aws',
  '.config',
  '.local',
  'secrets',
  'credentials',
  'private'
]);

const DEFAULT_PROTECTED_FILES = Object.freeze([
  '.env',
  '.env.local',
  '.env.production',
  'id_rsa',
  'id_ed25519',
  'known_hosts',
  'authorized_keys'
]);

const SENSITIVE_EXTENSIONS = new Set([
  '.pem',
  '.key',
  '.p12',
  '.pfx',
  '.keystore'
]);

const WINDOWS_RESERVED_NAMES =
  /^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\..*)?$/i;

const DEFAULT_MAX_READ_BYTES = 2 * 1024 * 1024;
const DEFAULT_MAX_WRITE_BYTES = 2 * 1024 * 1024;

const ALLOWED_OPERATIONS = new Set([
  'read',
  'write',
  'create',
  'delete',
  'inspect'
]);

class PathGuardError extends Error {
  constructor(message, options = {}) {
    super(
      message,
      options.cause ? { cause: options.cause } : undefined
    );

    this.name = 'PathGuardError';
    this.code = options.code || 'PATH_GUARD_ERROR';
    this.path = options.path || null;
  }
}

/* -------------------------------------------------------------------------- */
/* General validation                                                        */
/* -------------------------------------------------------------------------- */

function isPlainObject(value) {
  if (
    value === null ||
    typeof value !== 'object' ||
    Array.isArray(value)
  ) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return (
    prototype === Object.prototype ||
    prototype === null
  );
}

function validateOptions(options = {}) {
  if (!isPlainObject(options)) {
    throw new TypeError('Path guard options must be a plain object.');
  }

  return options;
}

function validatePositiveInteger(value, fallback, name) {
  const result = value ?? fallback;

  if (
    !Number.isSafeInteger(result) ||
    result <= 0
  ) {
    throw new TypeError(
      `${name} must be a positive safe integer.`
    );
  }

  return result;
}

function validateProtectedList(value, name) {
  if (value === undefined) {
    return [];
  }

  if (!Array.isArray(value)) {
    throw new TypeError(`${name} must be an array.`);
  }

  return value.map((item) => {
    if (
      typeof item !== 'string' ||
      !item.trim() ||
      item !== item.trim() ||
      item.includes('/') ||
      item.includes('\\') ||
      item.includes('\0')
    ) {
      throw new TypeError(
        `${name} must contain valid path names.`
      );
    }

    return item.toLowerCase();
  });
}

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

function isSubPath(root, target) {
  return path.relative(root, target) !== '';
}

/* -------------------------------------------------------------------------- */
/* Relative path validation                                                   */
/* -------------------------------------------------------------------------- */

function normalizeRelativePath(input) {
  if (
    typeof input !== 'string' ||
    input.length === 0
  ) {
    throw new PathGuardError(
      'A non-empty relative path is required.',
      {
        code: 'INVALID_PATH',
        path: typeof input === 'string' ? input : null
      }
    );
  }

  if (
    input.includes('\0') ||
    /[\u0000-\u001f\u007f]/.test(input)
  ) {
    throw new PathGuardError(
      'Control characters are not allowed in paths.',
      {
        code: 'INVALID_PATH',
        path: input
      }
    );
  }

  if (input !== input.trim()) {
    throw new PathGuardError(
      'Leading or trailing whitespace in paths is not allowed.',
      {
        code: 'INVALID_PATH',
        path: input
      }
    );
  }

  // Reject both POSIX and Windows absolute path forms.
  if (
    path.isAbsolute(input) ||
    path.win32.isAbsolute(input) ||
    /^[a-zA-Z]:/.test(input)
  ) {
    throw new PathGuardError(
      'Absolute paths are not allowed.',
      {
        code: 'ABSOLUTE_PATH_DENIED',
        path: input
      }
    );
  }

  // Use forward slashes consistently on every platform.
  if (input.includes('\\')) {
    throw new PathGuardError(
      'Backslash path separators are not allowed.',
      {
        code: 'INVALID_PATH',
        path: input
      }
    );
  }

  if (
    input.startsWith('/') ||
    input.includes('//')
  ) {
    throw new PathGuardError(
      'Invalid path separator sequence.',
      {
        code: 'INVALID_PATH',
        path: input
      }
    );
  }

  const segments = input.split('/');

  if (
    segments.some((segment) =>
      !segment ||
      segment === '.' ||
      segment === '..'
    )
  ) {
    throw new PathGuardError(
      'Empty, current-directory and parent-directory segments are not allowed.',
      {
        code: 'PATH_TRAVERSAL_DENIED',
        path: input
      }
    );
  }

  for (const segment of segments) {
    if (
      segment.includes(':') ||
      /[. ]$/.test(segment) ||
      WINDOWS_RESERVED_NAMES.test(segment)
    ) {
      throw new PathGuardError(
        'The path contains a reserved or invalid filename.',
        {
          code: 'INVALID_PATH',
          path: input
        }
      );
    }
  }

  return segments.join(path.sep);
}

/* -------------------------------------------------------------------------- */
/* Root validation                                                            */
/* -------------------------------------------------------------------------- */

function validateRoot(root) {
  if (
    typeof root !== 'string' ||
    !root.trim() ||
    root.includes('\0')
  ) {
    throw new PathGuardError(
      'A valid repository root is required.',
      { code: 'INVALID_ROOT' }
    );
  }

  let canonicalRoot;

  try {
    canonicalRoot = fs.realpathSync.native(
      path.resolve(root)
    );
  } catch (error) {
    throw new PathGuardError(
      'Repository root must exist and be accessible.',
      {
        code: 'INVALID_ROOT',
        path: root,
        cause: error
      }
    );
  }

  let stat;

  try {
    stat = fs.statSync(canonicalRoot);
  } catch (error) {
    throw new PathGuardError(
      'Unable to inspect repository root.',
      {
        code: 'INVALID_ROOT',
        path: root,
        cause: error
      }
    );
  }

  if (!stat.isDirectory()) {
    throw new PathGuardError(
      'Repository root must be a directory.',
      {
        code: 'INVALID_ROOT',
        path: root
      }
    );
  }

  return canonicalRoot;
}

/* -------------------------------------------------------------------------- */
/* Filesystem inspection                                                      */
/* -------------------------------------------------------------------------- */

function getExistingAncestor(target) {
  let current = target;

  while (true) {
    try {
      fs.lstatSync(current);
      return current;
    } catch (error) {
      if (
        error.code !== 'ENOENT' &&
        error.code !== 'ENOTDIR'
      ) {
        throw new PathGuardError(
          'Unable to inspect the target path.',
          {
            code: 'PATH_INSPECTION_FAILED',
            path: current,
            cause: error
          }
        );
      }

      const parent = path.dirname(current);

      if (parent === current) {
        throw new PathGuardError(
          'No existing ancestor was found.',
          {
            code: 'PATH_INSPECTION_FAILED',
            path: target
          }
        );
      }

      current = parent;
    }
  }
}

function canonicalizeExistingPath(target) {
  try {
    return fs.realpathSync.native(target);
  } catch (error) {
    throw new PathGuardError(
      'Unable to resolve the canonical filesystem path.',
      {
        code: 'PATH_RESOLUTION_FAILED',
        path: target,
        cause: error
      }
    );
  }
}

function inspectPathComponents(root, target, operation) {
  const relative = path.relative(root, target);
  const segments = relative.split(path.sep).filter(Boolean);

  let current = root;

  for (let index = 0; index < segments.length; index += 1) {
    current = path.join(current, segments[index]);

    let stat;

    try {
      stat = fs.lstatSync(current);
    } catch (error) {
      if (
        error.code === 'ENOENT' ||
        error.code === 'ENOTDIR'
      ) {
        break;
      }

      throw new PathGuardError(
        'Unable to inspect a path component.',
        {
          code: 'PATH_INSPECTION_FAILED',
          path: current,
          cause: error
        }
      );
    }

    if (!stat.isSymbolicLink()) {
      continue;
    }

    if (
      operation === 'write' ||
      operation === 'create' ||
      operation === 'delete'
    ) {
      throw new PathGuardError(
        'Symbolic links are not allowed in write or delete paths.',
        {
          code: 'SYMLINK_WRITE_DENIED',
          path: current
        }
      );
    }

    const realTarget = canonicalizeExistingPath(current);

    if (!isInsideRoot(root, realTarget)) {
      throw new PathGuardError(
        'Symbolic link points outside the repository root.',
        {
          code: 'SYMLINK_ESCAPE',
          path: current
        }
      );
    }

    // Continue checking from the resolved internal location.
    current = realTarget;
  }

  const ancestor = getExistingAncestor(target);
  const canonicalAncestor = canonicalizeExistingPath(ancestor);

  if (!isInsideRoot(root, canonicalAncestor)) {
    throw new PathGuardError(
      'A path component resolves outside the repository root.',
      {
        code: 'SYMLINK_ESCAPE',
        path: target
      }
    );
  }
}

/* -------------------------------------------------------------------------- */
/* Protected paths                                                            */
/* -------------------------------------------------------------------------- */

function matchesProtectedPath(relativePath, options = {}) {
  validateOptions(options);

  const customDirectories = validateProtectedList(
    options.protectedDirectories,
    'protectedDirectories'
  );

  const customFiles = validateProtectedList(
    options.protectedFiles,
    'protectedFiles'
  );

  const segments = relativePath
    .split(path.sep)
    .filter(Boolean);

  const protectedDirectories = new Set([
    ...DEFAULT_PROTECTED_DIRECTORIES,
    ...customDirectories
  ]);

  const protectedFiles = new Set([
    ...DEFAULT_PROTECTED_FILES,
    ...customFiles
  ]);

  for (const segment of segments) {
    if (protectedDirectories.has(segment.toLowerCase())) {
      return true;
    }
  }

  const basename = path.basename(relativePath).toLowerCase();

  if (protectedFiles.has(basename)) {
    return true;
  }

  if (
    basename.startsWith('.env.') &&
    ![
      '.env.example',
      '.env.sample',
      '.env.template'
    ].includes(basename)
  ) {
    return true;
  }

  if (
    SENSITIVE_EXTENSIONS.has(
      path.extname(basename).toLowerCase()
    )
  ) {
    return true;
  }

  return false;
}

/* -------------------------------------------------------------------------- */
/* Main path resolver                                                         */
/* -------------------------------------------------------------------------- */

function resolveInsideRoot(root, candidate, options = {}) {
  validateOptions(options);

  const canonicalRoot = validateRoot(root);
  const relativePath = normalizeRelativePath(candidate);

  const target = path.resolve(
    canonicalRoot,
    relativePath
  );

  if (
    !isInsideRoot(canonicalRoot, target) ||
    target === canonicalRoot
  ) {
    throw new PathGuardError(
      'Target escapes the repository root or identifies the root itself.',
      {
        code: 'PATH_OUTSIDE_ROOT',
        path: candidate
      }
    );
  }

  const operation = options.operation || 'read';

  if (!ALLOWED_OPERATIONS.has(operation)) {
    throw new PathGuardError(
      'Unsupported filesystem operation.',
      {
        code: 'INVALID_OPERATION',
        path: candidate
      }
    );
  }

  const relative = path.relative(
    canonicalRoot,
    target
  );

  if (
    options.protectSensitive !== false &&
    matchesProtectedPath(relative, options)
  ) {
    throw new PathGuardError(
      'Access to this protected path is denied.',
      {
        code: 'PROTECTED_PATH',
        path: relative
      }
    );
  }

  inspectPathComponents(
    canonicalRoot,
    target,
    operation
  );

  let targetStat = null;

  try {
    targetStat = fs.lstatSync(target);
  } catch (error) {
    if (
      error.code !== 'ENOENT' &&
      error.code !== 'ENOTDIR'
    ) {
      throw new PathGuardError(
        'Unable to inspect target.',
        {
          code: 'PATH_INSPECTION_FAILED',
          path: target,
          cause: error
        }
      );
    }
  }

  if (
    targetStat &&
    targetStat.isSymbolicLink() &&
    ['write', 'create', 'delete'].includes(operation)
  ) {
    throw new PathGuardError(
      'Symbolic link targets are denied for this operation.',
      {
        code: 'SYMLINK_WRITE_DENIED',
        path: target
      }
    );
  }

  if (
    targetStat &&
    ['write', 'create'].includes(operation) &&
    !targetStat.isFile() &&
    !targetStat.isSymbolicLink()
  ) {
    throw new PathGuardError(
      'Write target must be a regular file.',
      {
        code: 'INVALID_WRITE_TARGET',
        path: target
      }
    );
  }

  if (
    operation === 'delete' &&
    targetStat &&
    (!targetStat.isFile() || targetStat.isSymbolicLink())
  ) {
    throw new PathGuardError(
      'Deleting directories and symbolic links is denied.',
      {
        code: 'UNSAFE_DELETE_TARGET',
        path: target
      }
    );
  }

  if (
    operation === 'create' &&
    !targetStat &&
    options.createDirectories !== true
  ) {
    const parent = path.dirname(target);

    if (!fs.existsSync(parent)) {
      throw new PathGuardError(
        'Parent directory does not exist.',
        {
          code: 'PARENT_NOT_FOUND',
          path: parent
        }
      );
    }
  }

  return target;
}

/* -------------------------------------------------------------------------- */
/* Safe read                                                                  */
/* -------------------------------------------------------------------------- */

function safeReadFile(root, candidate, options = {}) {
  validateOptions(options);

  const target = resolveInsideRoot(root, candidate, {
    ...options,
    operation: 'read'
  });

  const maxBytes = validatePositiveInteger(
    options.maxBytes,
    DEFAULT_MAX_READ_BYTES,
    'maxBytes'
  );

  let descriptor;

  try {
    const noFollow = fs.constants.O_NOFOLLOW || 0;

    descriptor = fs.openSync(
      target,
      fs.constants.O_RDONLY | noFollow
    );

    const stat = fs.fstatSync(descriptor);

    if (!stat.isFile()) {
      throw new PathGuardError(
        'Read target must be a regular file.',
        {
          code: 'UNSAFE_READ_TARGET',
          path: target
        }
      );
    }

    if (stat.size > maxBytes) {
      throw new PathGuardError(
        'File exceeds the configured read-size limit.',
        {
          code: 'FILE_TOO_LARGE',
          path: target
        }
      );
    }

    const buffer = Buffer.alloc(stat.size);
    let offset = 0;

    while (offset < buffer.length) {
      const bytesRead = fs.readSync(
        descriptor,
        buffer,
        offset,
        buffer.length - offset,
        offset
      );

      if (bytesRead === 0) break;

      offset += bytesRead;
    }

    const result = buffer.subarray(0, offset);

    if (options.encoding !== undefined && options.encoding !== null) {
      return result.toString(options.encoding);
    }

    return result;
  } catch (error) {
    if (error instanceof PathGuardError) {
      throw error;
    }

    if (error.code === 'ELOOP') {
      throw new PathGuardError(
        'Symbolic link read was denied.',
        {
          code: 'UNSAFE_READ_TARGET',
          path: target,
          cause: error
        }
      );
    }

    if (error.code === 'ENOENT') {
      throw new PathGuardError(
        'Read target does not exist.',
        {
          code: 'FILE_NOT_FOUND',
          path: target,
          cause: error
        }
      );
    }

    throw new PathGuardError(
      'Failed to read the requested file.',
      {
        code: 'READ_FAILED',
        path: target,
        cause: error
      }
    );
  } finally {
    if (descriptor !== undefined) {
      try {
        fs.closeSync(descriptor);
      } catch {
        // Ignore descriptor cleanup errors.
      }
    }
  }
}

/* -------------------------------------------------------------------------- */
/* Safe write                                                                 */
/* -------------------------------------------------------------------------- */

function safeWriteFile(root, candidate, content, options = {}) {
  validateOptions(options);

  if (
    !Buffer.isBuffer(content) &&
    typeof content !== 'string'
  ) {
    throw new TypeError(
      'Content must be a string or Buffer.'
    );
  }

  if (
    options.overwrite !== undefined &&
    typeof options.overwrite !== 'boolean'
  ) {
    throw new TypeError('overwrite must be a boolean.');
  }

  if (
    options.createDirectories !== undefined &&
    typeof options.createDirectories !== 'boolean'
  ) {
    throw new TypeError('createDirectories must be a boolean.');
  }

  const overwrite = options.overwrite === true;
  const createDirectories = options.createDirectories === true;

  let target = resolveInsideRoot(root, candidate, {
    ...options,
    operation: options.create === true ? 'create' : 'write',
    createDirectories
  });

  const maxBytes = validatePositiveInteger(
    options.maxBytes,
    DEFAULT_MAX_WRITE_BYTES,
    'maxBytes'
  );

  const size = Buffer.isBuffer(content)
    ? content.length
    : Buffer.byteLength(content, options.encoding || 'utf8');

  if (size > maxBytes) {
    throw new PathGuardError(
      'Content exceeds the configured write-size limit.',
      {
        code: 'CONTENT_TOO_LARGE',
        path: target
      }
    );
  }

  const parent = path.dirname(target);

  if (!fs.existsSync(parent)) {
    if (!createDirectories) {
      throw new PathGuardError(
        'Parent directory does not exist.',
        {
          code: 'PARENT_NOT_FOUND',
          path: parent
        }
      );
    }

    try {
      fs.mkdirSync(parent, {
        recursive: true,
        mode: 0o750
      });
    } catch (error) {
      throw new PathGuardError(
        'Unable to create parent directories.',
        {
          code: 'DIRECTORY_CREATE_FAILED',
          path: parent,
          cause: error
        }
      );
    }
  }

  // Revalidate after directory creation.
  target = resolveInsideRoot(root, candidate, {
    ...options,
    operation: options.create === true ? 'create' : 'write',
    createDirectories: true
  });

  const flags = overwrite
    ? fs.constants.O_WRONLY | fs.constants.O_CREAT |
      fs.constants.O_TRUNC | (fs.constants.O_NOFOLLOW || 0)
    : fs.constants.O_WRONLY | fs.constants.O_CREAT |
      fs.constants.O_EXCL | (fs.constants.O_NOFOLLOW || 0);

  let descriptor;

  try {
    descriptor = fs.openSync(
      target,
      flags,
      0o640
    );

    const stat = fs.fstatSync(descriptor);

    if (!stat.isFile()) {
      throw new PathGuardError(
        'Write target must be a regular file.',
        {
          code: 'INVALID_WRITE_TARGET',
          path: target
        }
      );
    }

    const buffer = Buffer.isBuffer(content)
      ? content
      : Buffer.from(content, options.encoding || 'utf8');

    let offset = 0;

    while (offset < buffer.length) {
      const written = fs.writeSync(
        descriptor,
        buffer,
        offset,
        buffer.length - offset
      );

      if (written <= 0) {
        throw new Error('Unable to complete file write.');
      }

      offset += written;
    }

    if (options.fsync === true) {
      fs.fsyncSync(descriptor);
    }
  } catch (error) {
    if (error instanceof PathGuardError) {
      throw error;
    }

    if (error.code === 'EEXIST') {
      throw new PathGuardError(
        'Target already exists and overwrite is disabled.',
        {
          code: 'OVERWRITE_DENIED',
          path: target,
          cause: error
        }
      );
    }

    if (error.code === 'ELOOP') {
      throw new PathGuardError(
        'Writing through a symbolic link is denied.',
        {
          code: 'SYMLINK_WRITE_DENIED',
          path: target,
          cause: error
        }
      );
    }

    throw new PathGuardError(
      'Failed to write the requested file.',
      {
        code: 'WRITE_FAILED',
        path: target,
        cause: error
      }
    );
  } finally {
    if (descriptor !== undefined) {
      try {
        fs.closeSync(descriptor);
      } catch {
        // Ignore descriptor cleanup errors.
      }
    }
  }

  return {
    path: target,
    bytesWritten: size
  };
}

/* -------------------------------------------------------------------------- */
/* Safe delete                                                                */
/* -------------------------------------------------------------------------- */

function safeDeleteFile(root, candidate, options = {}) {
  validateOptions(options);

  const target = resolveInsideRoot(root, candidate, {
    ...options,
    operation: 'delete'
  });

  let stat;

  try {
    stat = fs.lstatSync(target);
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new PathGuardError(
        'Delete target does not exist.',
        {
          code: 'FILE_NOT_FOUND',
          path: target,
          cause: error
        }
      );
    }

    throw new PathGuardError(
      'Unable to inspect delete target.',
      {
        code: 'PATH_INSPECTION_FAILED',
        path: target,
        cause: error
      }
    );
  }

  if (!stat.isFile() || stat.isSymbolicLink()) {
    throw new PathGuardError(
      'Only regular files can be deleted.',
      {
        code: 'UNSAFE_DELETE_TARGET',
        path: target
      }
    );
  }

  // Revalidate immediately before deletion.
  resolveInsideRoot(root, candidate, {
    ...options,
    operation: 'delete'
  });

  try {
    fs.unlinkSync(target);
  } catch (error) {
    throw new PathGuardError(
      'Failed to delete the requested file.',
      {
        code: 'DELETE_FAILED',
        path: target,
        cause: error
      }
    );
  }

  return {
    path: target,
    deleted: true
  };
}

/* -------------------------------------------------------------------------- */
/* Exports                                                                    */
/* -------------------------------------------------------------------------- */

module.exports = {
  PATH_GUARD_VERSION,
  PathGuardError,
  isInsideRoot,
  isSubPath,
  normalizeRelativePath,
  validateRoot,
  matchesProtectedPath,
  resolveInsideRoot,
  safeReadFile,
  safeWriteFile,
  safeDeleteFile
};
