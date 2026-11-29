
'use strict';

/**
 * MedOrbits Local Agent -- Read-Only Safety Layer
 * ------------------------------------------------
 * Node.js 20+
 *
 * Features:
 * - Read-only repository access
 * - Repository-root confinement
 * - Protected path filtering
 * - File-size and cumulative read limits
 * - Bounded directory listings and inventories
 * - Symlink-safe inspection
 * - No shell execution or network access
 *
 * All public filesystem methods are synchronous.
 */

const fs = require('node:fs');
const path = require('node:path');

const {
  PathGuardError,
  resolveInsideRoot,
  safeReadFile
} = require('./path-guard');

const READ_ONLY_VERSION = '1.1.0';

const DEFAULT_MAX_FILE_BYTES = 2 * 1024 * 1024;
const DEFAULT_MAX_TOTAL_BYTES = 10 * 1024 * 1024;
const DEFAULT_MAX_DIRECTORY_ENTRIES = 500;
const DEFAULT_MAX_DEPTH = 8;

class ReadOnlyError extends Error {
  constructor(message, options = {}) {
    super(
      message,
      options.cause ? { cause: options.cause } : undefined
    );

    this.name = 'ReadOnlyError';
    this.code = options.code || 'READ_ONLY_ERROR';
    this.path = options.path || null;
  }
}

/* -------------------------------------------------------------------------- */
/* Validation                                                                 */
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

function validateOptions(options, name = 'options') {
  if (!isPlainObject(options)) {
    throw new TypeError(`${name} must be a plain object.`);
  }

  return options;
}

function positiveInteger(value, fallback, name) {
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

function boundedInteger(value, maximum, fallback, name) {
  const requested = positiveInteger(
    value,
    fallback,
    name
  );

  return Math.min(requested, maximum);
}

function validateRoot(root) {
  if (
    typeof root !== 'string' ||
    !root.trim() ||
    root.includes('\0')
  ) {
    throw new ReadOnlyError(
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
    throw new ReadOnlyError(
      'Repository root must exist and be accessible.',
      {
        code: 'INVALID_ROOT',
        cause: error
      }
    );
  }

  let stat;

  try {
    stat = fs.statSync(canonicalRoot);
  } catch (error) {
    throw new ReadOnlyError(
      'Unable to inspect repository root.',
      {
        code: 'INVALID_ROOT',
        cause: error
      }
    );
  }

  if (!stat.isDirectory()) {
    throw new ReadOnlyError(
      'Repository root must be a directory.',
      { code: 'INVALID_ROOT' }
    );
  }

  return canonicalRoot;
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

function normalizeInventoryPath(root, target) {
  const relative = path.relative(root, target);

  return relative
    .split(path.sep)
    .join('/');
}

function mapPathError(error, candidate) {
  if (error instanceof ReadOnlyError) {
    return error;
  }

  return new ReadOnlyError(
    'Repository path failed safety validation.',
    {
      code: error.code || 'PATH_REJECTED',
      path: candidate,
      cause: error
    }
  );
}

/* -------------------------------------------------------------------------- */
/* Read-only repository                                                       */
/* -------------------------------------------------------------------------- */

class ReadOnlyRepository {
  constructor(options = {}) {
    validateOptions(options, 'repository options');

    this.root = validateRoot(
      options.root ||
      process.env.MEDORBITS_REPO_ROOT ||
      process.cwd()
    );

    this.maxFileBytes = positiveInteger(
      options.maxFileBytes,
      DEFAULT_MAX_FILE_BYTES,
      'maxFileBytes'
    );

    this.maxTotalBytes = positiveInteger(
      options.maxTotalBytes,
      DEFAULT_MAX_TOTAL_BYTES,
      'maxTotalBytes'
    );

    this.maxDirectoryEntries = positiveInteger(
      options.maxDirectoryEntries,
      DEFAULT_MAX_DIRECTORY_ENTRIES,
      'maxDirectoryEntries'
    );

    this.maxDepth = positiveInteger(
      options.maxDepth,
      DEFAULT_MAX_DEPTH,
      'maxDepth'
    );

    if (this.maxFileBytes > this.maxTotalBytes) {
      throw new TypeError(
        'maxFileBytes cannot exceed maxTotalBytes.'
      );
    }

    this.bytesRead = 0;
    this.closed = false;
  }

  ensureOpen() {
    if (this.closed) {
      throw new ReadOnlyError(
        'Read-only repository instance is closed.',
        { code: 'READER_CLOSED' }
      );
    }
  }

  resolve(candidate) {
    this.ensureOpen();

    try {
      const target = resolveInsideRoot(
        this.root,
        candidate,
        {
          operation: 'read',
          protectSensitive: true
        }
      );

      if (
        !isInsideRoot(this.root, target) ||
        target === this.root
      ) {
        throw new ReadOnlyError(
          'Requested path is outside the repository root.',
          {
            code: 'PATH_OUTSIDE_ROOT',
            path: candidate
          }
        );
      }

      return target;
    } catch (error) {
      throw mapPathError(error, candidate);
    }
  }

  /* ------------------------------------------------------------------------ */
  /* File reading                                                             */
  /* ------------------------------------------------------------------------ */

  readFile(candidate, options = {}) {
    this.ensureOpen();
    validateOptions(options, 'read options');

    const target = this.resolve(candidate);

    const requestedLimit = positiveInteger(
      options.maxBytes,
      this.maxFileBytes,
      'maxBytes'
    );

    const effectiveLimit = Math.min(
      requestedLimit,
      this.maxFileBytes
    );

    let stat;

    try {
      stat = fs.lstatSync(target);
    } catch (error) {
      throw new ReadOnlyError(
        error.code === 'ENOENT'
          ? 'Requested file does not exist.'
          : 'Unable to inspect requested file.',
        {
          code: error.code === 'ENOENT'
            ? 'FILE_NOT_FOUND'
            : 'FILE_INSPECTION_FAILED',
          path: candidate,
          cause: error
        }
      );
    }

    if (stat.isSymbolicLink() || !stat.isFile()) {
      throw new ReadOnlyError(
        'Only regular files can be read.',
        {
          code: 'UNSAFE_READ_TARGET',
          path: candidate
        }
      );
    }

    if (stat.size > effectiveLimit) {
      throw new ReadOnlyError(
        'File exceeds the configured read-size limit.',
        {
          code: 'FILE_TOO_LARGE',
          path: candidate
        }
      );
    }

    if (
      this.bytesRead + stat.size >
      this.maxTotalBytes
    ) {
      throw new ReadOnlyError(
        'Total read budget would be exceeded.',
        {
          code: 'READ_BUDGET_EXCEEDED',
          path: candidate
        }
      );
    }

    let content;

    try {
      content = safeReadFile(
        this.root,
        candidate,
        {
          maxBytes: effectiveLimit,
          encoding: null,
          protectSensitive: true
        }
      );
    } catch (error) {
      throw new ReadOnlyError(
        error.message || 'Failed to read requested file.',
        {
          code: error.code || 'FILE_READ_FAILED',
          path: candidate,
          cause: error
        }
      );
    }

    // Account for actual bytes returned, not just the earlier stat size.
    if (
      this.bytesRead + content.length >
      this.maxTotalBytes
    ) {
      throw new ReadOnlyError(
        'Total read budget exceeded while reading.',
        {
          code: 'READ_BUDGET_EXCEEDED',
          path: candidate
        }
      );
    }

    this.bytesRead += content.length;

    if (options.encoding === null) {
      return content;
    }

    const encoding = options.encoding || 'utf8';

    try {
      return content.toString(encoding);
    } catch (error) {
      throw new ReadOnlyError(
        'Invalid file encoding.',
        {
          code: 'INVALID_ENCODING',
          path: candidate,
          cause: error
        }
      );
    }
  }

  readJson(candidate) {
    const contents = this.readFile(candidate, {
      encoding: 'utf8'
    });

    try {
      return JSON.parse(contents);
    } catch (error) {
      throw new ReadOnlyError(
        'Requested file contains invalid JSON.',
        {
          code: 'INVALID_JSON',
          path: candidate,
          cause: error
        }
      );
    }
  }

  /* ------------------------------------------------------------------------ */
  /* Directory listing                                                        */
  /* ------------------------------------------------------------------------ */

  listDirectory(candidate = '.', options = {}) {
    this.ensureOpen();
    validateOptions(options, 'directory options');

    const directory = candidate === '.'
      ? this.root
      : this.resolve(candidate);

    let stat;

    try {
      stat = fs.lstatSync(directory);
    } catch (error) {
      throw new ReadOnlyError(
        'Directory does not exist or cannot be inspected.',
        {
          code: error.code === 'ENOENT'
            ? 'DIRECTORY_NOT_FOUND'
            : 'DIRECTORY_INSPECTION_FAILED',
          path: candidate,
          cause: error
        }
      );
    }

    if (stat.isSymbolicLink() || !stat.isDirectory()) {
      throw new ReadOnlyError(
        'Requested path is not a safe directory.',
        {
          code: 'UNSAFE_DIRECTORY',
          path: candidate
        }
      );
    }

    const limit = boundedInteger(
      options.limit,
      this.maxDirectoryEntries,
      this.maxDirectoryEntries,
      'limit'
    );

    let entries;

    try {
      entries = fs.readdirSync(directory, {
        withFileTypes: true
      });
    } catch (error) {
      throw new ReadOnlyError(
        'Unable to list directory.',
        {
          code: 'DIRECTORY_READ_FAILED',
          path: candidate,
          cause: error
        }
      );
    }

    const visibleEntries = [];

    for (const entry of entries) {
      const fullPath = path.join(directory, entry.name);
      const relative = normalizeInventoryPath(
        this.root,
        fullPath
      );

      // Filter protected paths and symlink escapes.
      try {
        resolveInsideRoot(this.root, relative, {
          operation: 'inspect',
          protectSensitive: true
        });
      } catch {
        continue;
      }

      visibleEntries.push({
        name: entry.name,
        type: entry.isDirectory()
          ? 'directory'
          : entry.isFile()
            ? 'file'
            : entry.isSymbolicLink()
              ? 'symlink'
              : 'other'
      });
    }

    const truncated = visibleEntries.length > limit;

    return {
      path: path.relative(this.root, directory) || '.',
      totalEntries: visibleEntries.length,
      truncated,
      entries: visibleEntries.slice(0, limit)
    };
  }

  /* ------------------------------------------------------------------------ */
  /* File and directory inspection                                            */
  /* ------------------------------------------------------------------------ */

  inspect(candidate) {
    this.ensureOpen();

    const target = this.resolve(candidate);

    let stat;

    try {
      stat = fs.lstatSync(target);
    } catch (error) {
      throw new ReadOnlyError(
        error.code === 'ENOENT'
          ? 'Requested path does not exist.'
          : 'Unable to inspect requested path.',
        {
          code: error.code === 'ENOENT'
            ? 'PATH_NOT_FOUND'
            : 'PATH_INSPECTION_FAILED',
          path: candidate,
          cause: error
        }
      );
    }

    if (stat.isSymbolicLink()) {
      throw new ReadOnlyError(
        'Symbolic links cannot be inspected as regular targets.',
        {
          code: 'UNSAFE_PATH',
          path: candidate
        }
      );
    }

    return {
      path: path.relative(this.root, target),
      type: stat.isFile()
        ? 'file'
        : stat.isDirectory()
          ? 'directory'
          : 'other',
      size: stat.isFile()
        ? stat.size
        : null,
      modifiedAt: stat.mtime.toISOString(),
      readable: true,
      writable: false
    };
  }

  /* ------------------------------------------------------------------------ */
  /* Bounded inventory                                                        */
  /* ------------------------------------------------------------------------ */

  inventory(candidate = '.', options = {}) {
    this.ensureOpen();
    validateOptions(options, 'inventory options');

    const maxDepth = boundedInteger(
      options.maxDepth,
      this.maxDepth,
      this.maxDepth,
      'maxDepth'
    );

    const maxEntries = boundedInteger(
      options.maxEntries,
      this.maxDirectoryEntries,
      this.maxDirectoryEntries,
      'maxEntries'
    );

    const start = candidate === '.'
      ? this.root
      : this.resolve(candidate);

    const results = [];
    const visited = new Set();

    let truncated = false;

    const walk = (directory, depth) => {
      if (results.length >= maxEntries) {
        truncated = true;
        return;
      }

      let realDirectory;

      try {
        realDirectory = fs.realpathSync.native(directory);
      } catch {
        return;
      }

      if (
        !isInsideRoot(this.root, realDirectory) ||
        visited.has(realDirectory)
      ) {
        return;
      }

      visited.add(realDirectory);

      let entries;

      try {
        entries = fs.readdirSync(directory, {
          withFileTypes: true
        });
      } catch {
        results.push({
          path: normalizeInventoryPath(
            this.root,
            directory
          ),
          type: 'directory',
          error: 'DIRECTORY_READ_FAILED'
        });

        return;
      }

      for (const entry of entries) {
        if (results.length >= maxEntries) {
          truncated = true;
          return;
        }

        const fullPath = path.join(
          directory,
          entry.name
        );

        const relative = normalizeInventoryPath(
          this.root,
          fullPath
        );

        // Do not expose protected paths or paths resolving outside root.
        try {
          resolveInsideRoot(this.root, relative, {
            operation: 'inspect',
            protectSensitive: true
          });
        } catch {
          continue;
        }

        let type = 'other';

        if (entry.isSymbolicLink()) {
          type = 'symlink';
        } else if (entry.isDirectory()) {
          type = 'directory';
        } else if (entry.isFile()) {
          type = 'file';
        }

        results.push({
          path: relative,
          type
        });

        // Never follow symlinks.
        if (
          type === 'directory' &&
          depth < maxDepth
        ) {
          walk(fullPath, depth + 1);
        }
      }
    };

    let startStat;

    try {
      startStat = fs.lstatSync(start);
    } catch (error) {
      throw new ReadOnlyError(
        'Inventory target does not exist.',
        {
          code: error.code === 'ENOENT'
            ? 'PATH_NOT_FOUND'
            : 'PATH_INSPECTION_FAILED',
          path: candidate,
          cause: error
        }
      );
    }

    if (
      startStat.isSymbolicLink() ||
      !startStat.isDirectory()
    ) {
      throw new ReadOnlyError(
        'Inventory target must be a regular directory.',
        {
          code: 'UNSAFE_DIRECTORY',
          path: candidate
        }
      );
    }

    walk(start, 0);

    return {
      root: this.root,
      directory: path.relative(this.root, start) || '.',
      count: results.length,
      truncated,
      entries: results
    };
  }

  /* ------------------------------------------------------------------------ */
  /* Status and cleanup                                                       */
  /* ------------------------------------------------------------------------ */

  getStatus() {
    return {
      version: READ_ONLY_VERSION,
      root: this.root,
      mode: 'read-only',
      closed: this.closed,
      bytesRead: this.bytesRead,
      maxFileBytes: this.maxFileBytes,
      maxTotalBytes: this.maxTotalBytes,
      maxDirectoryEntries: this.maxDirectoryEntries,
      maxDepth: this.maxDepth
    };
  }

  close() {
    this.closed = true;
  }
}

/* -------------------------------------------------------------------------- */
/* Factory                                                                    */
/* -------------------------------------------------------------------------- */

function createReadOnlyRepository(options = {}) {
  return new ReadOnlyRepository(options);
}

/* -------------------------------------------------------------------------- */
/* Exports                                                                    */
/* -------------------------------------------------------------------------- */

module.exports = {
  READ_ONLY_VERSION,
  ReadOnlyError,
  ReadOnlyRepository,
  createReadOnlyRepository,
  validateRoot,
  isInsideRoot
};
