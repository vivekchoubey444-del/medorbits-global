
'use strict';

/**
 * MedOrbits Local Agent -- Path Configuration
 * ------------------------------------------
 * Centralizes repository paths, application directories,
 * path validation, and safe resolution for local-agent files.
 *
 * Runtime: Node.js 20+
 * Dependencies: Node.js built-ins only.
 *
 * Security:
 * - Repository root must exist.
 * - Paths are confined to the canonical repository root.
 * - Traversal and unsafe absolute paths are rejected.
 * - Symlink escapes are detected.
 * - Sensitive directories are excluded from discovery.
 * - Initialization does not create or modify directories.
 *
 * Important:
 * Filesystem validation cannot completely eliminate TOCTOU
 * races. Sensitive file operations must revalidate paths
 * immediately before reading, writing, or executing them.
 */

const fs = require('node:fs');
const path = require('node:path');

const PATH_CONFIG_VERSION = '1.1.0';

const DEFAULT_DIRECTORY_NAMES = Object.freeze({
  agent: 'local-agent',
  source: 'src',
  config: 'config',
  logs: 'logs',
  backups: 'backups',
  temp: 'tmp',
  reports: 'reports',
  schemas: 'schemas',
  tests: 'tests',
  examples: 'examples',
  services: 'services',
  providers: 'providers',
  safety: 'safety',
  docs: 'docs'
});

const DEFAULT_EXCLUDED_DIRECTORIES = Object.freeze([
  '.git',
  'node_modules',
  '.next',
  'dist',
  'build',
  'coverage',
  '.cache',
  '.venv',
  'venv',
  '.ssh',
  '.aws',
  'secrets',
  'credentials'
]);

const WINDOWS_RESERVED_NAMES = /^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\..*)?$/i;

class PathConfigurationError extends Error {
  constructor(message, options = {}) {
    super(
      message,
      options.cause
        ? { cause: options.cause }
        : undefined
    );

    this.name = 'PathConfigurationError';
    this.code = options.code || 'PATH_CONFIG_ERROR';
    this.path = options.path || null;

    Error.captureStackTrace?.(this, PathConfigurationError);
  }
}

function isPlainObject(value) {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return (
    prototype === Object.prototype ||
    prototype === null
  );
}

/**
 * Determine whether target is equal to or inside root.
 *
 * Both paths should be absolute and preferably canonical.
 */
function isInsideRoot(root, target) {
  if (
    typeof root !== 'string' ||
    typeof target !== 'string'
  ) {
    return false;
  }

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

/**
 * Resolve and verify an existing directory.
 */
function requireDirectory(directory, label) {
  let canonical;

  try {
    canonical = fs.realpathSync.native(directory);
  } catch (error) {
    throw new PathConfigurationError(
      `${label} must exist and be accessible.`,
      {
        code: 'DIRECTORY_NOT_FOUND',
        path: directory,
        cause: error
      }
    );
  }

  let stat;

  try {
    stat = fs.statSync(canonical);
  } catch (error) {
    throw new PathConfigurationError(
      `Unable to inspect ${label}.`,
      {
        code: 'DIRECTORY_INSPECTION_FAILED',
        path: directory,
        cause: error
      }
    );
  }

  if (!stat.isDirectory()) {
    throw new PathConfigurationError(
      `${label} must be a directory.`,
      {
        code: 'NOT_A_DIRECTORY',
        path: directory
      }
    );
  }

  return canonical;
}

/**
 * Validate a repository-relative path.
 *
 * Both slash styles are accepted as separators.
 * The returned path uses the current platform separator.
 */
function validateRelativePath(candidate) {
  if (
    typeof candidate !== 'string' ||
    candidate.length === 0
  ) {
    throw new PathConfigurationError(
      'A non-empty relative path is required.',
      {
        code: 'INVALID_PATH'
      }
    );
  }

  if (candidate !== candidate.trim()) {
    throw new PathConfigurationError(
      'Leading or trailing whitespace is not allowed in paths.',
      {
        code: 'INVALID_PATH',
        path: candidate
      }
    );
  }

  if (candidate.includes('\0')) {
    throw new PathConfigurationError(
      'Null bytes are not allowed in paths.',
      {
        code: 'INVALID_PATH',
        path: candidate
      }
    );
  }

  if (/[\u0001-\u001f\u007f]/.test(candidate)) {
    throw new PathConfigurationError(
      'Control characters are not allowed in paths.',
      {
        code: 'INVALID_PATH',
        path: candidate
      }
    );
  }

  if (
    path.isAbsolute(candidate) ||
    path.win32.isAbsolute(candidate) ||
    /^[a-zA-Z]:/.test(candidate) ||
    candidate.startsWith('\\\\') ||
    candidate.startsWith('//')
  ) {
    throw new PathConfigurationError(
      'Absolute paths are not allowed.',
      {
        code: 'ABSOLUTE_PATH_DENIED',
        path: candidate
      }
    );
  }

  const segments = candidate.split(/[\\/]+/);

  if (
    segments.some((segment) =>
      segment === '..' ||
      segment === '.' ||
      segment === ''
    )
  ) {
    throw new PathConfigurationError(
      'Traversal, empty, and dot path segments are not allowed.',
      {
        code: 'PATH_TRAVERSAL_DENIED',
        path: candidate
      }
    );
  }

  for (const segment of segments) {
    if (segment.includes(':')) {
      throw new PathConfigurationError(
        'Colon characters are not allowed in path segments.',
        {
          code: 'INVALID_PATH_SEGMENT',
          path: candidate
        }
      );
    }

    if (WINDOWS_RESERVED_NAMES.test(segment)) {
      throw new PathConfigurationError(
        'Reserved Windows device names are not allowed.',
        {
          code: 'INVALID_PATH_SEGMENT',
          path: candidate
        }
      );
    }

    if (/[. ]$/.test(segment)) {
      throw new PathConfigurationError(
        'Path segments cannot end with a dot or space.',
        {
          code: 'INVALID_PATH_SEGMENT',
          path: candidate
        }
      );
    }
  }

  const normalized = path.normalize(
    candidate.replace(/[\\/]+/g, path.sep)
  );

  if (
    normalized === '.' ||
    normalized === '..' ||
    normalized.startsWith(`..${path.sep}`) ||
    path.isAbsolute(normalized)
  ) {
    throw new PathConfigurationError(
      'Path does not identify an allowed child.',
      {
        code: 'PATH_TRAVERSAL_DENIED',
        path: candidate
      }
    );
  }

  return normalized;
}

/**
 * Find the nearest existing filesystem ancestor.
 *
 * lstat is used so symbolic links are detected as entries
 * rather than silently followed during the initial lookup.
 */
function findExistingAncestor(target) {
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
        throw new PathConfigurationError(
          'Unable to inspect path ancestor.',
          {
            code: 'PATH_INSPECTION_FAILED',
            path: current,
            cause: error
          }
        );
      }

      const parent = path.dirname(current);

      if (parent === current) {
        throw new PathConfigurationError(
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

/**
 * Resolve a repository-relative path and verify containment.
 *
 * options:
 *   mustExist: require the target to exist.
 *   rejectSymlink: reject a symbolic-link target.
 */
function resolveContainedPath(root, candidate, options = {}) {
  if (!isPlainObject(options)) {
    throw new PathConfigurationError(
      'Path resolution options must be an object.',
      {
        code: 'INVALID_PATH_OPTIONS'
      }
    );
  }

  for (const key of ['mustExist', 'rejectSymlink']) {
    if (
      Object.hasOwn(options, key) &&
      typeof options[key] !== 'boolean'
    ) {
      throw new PathConfigurationError(
        `${key} must be a boolean.`,
        {
          code: 'INVALID_PATH_OPTIONS'
        }
      );
    }
  }

  const relative = validateRelativePath(candidate);

  let canonicalRoot;

  try {
    canonicalRoot = fs.realpathSync.native(root);
  } catch (error) {
    throw new PathConfigurationError(
      'Unable to resolve repository root.',
      {
        code: 'INVALID_ROOT',
        path: root,
        cause: error
      }
    );
  }

  const target = path.resolve(canonicalRoot, relative);

  if (
    !isInsideRoot(canonicalRoot, target) ||
    target === canonicalRoot
  ) {
    throw new PathConfigurationError(
      'Resolved path is outside the configured root.',
      {
        code: 'PATH_OUTSIDE_ROOT',
        path: candidate
      }
    );
  }

  const existingAncestor = findExistingAncestor(target);

  let canonicalAncestor;

  try {
    canonicalAncestor = fs.realpathSync.native(existingAncestor);
  } catch (error) {
    throw new PathConfigurationError(
      'Unable to resolve an existing path ancestor.',
      {
        code: 'PATH_RESOLUTION_FAILED',
        path: candidate,
        cause: error
      }
    );
  }

  if (!isInsideRoot(canonicalRoot, canonicalAncestor)) {
    throw new PathConfigurationError(
      'A symbolic link resolves outside the configured root.',
      {
        code: 'SYMLINK_ESCAPE',
        path: candidate
      }
    );
  }

  let targetStat = null;

  try {
    targetStat = fs.lstatSync(target);
  } catch (error) {
    if (
      error.code !== 'ENOENT' &&
      error.code !== 'ENOTDIR'
    ) {
      throw new PathConfigurationError(
        'Unable to inspect requested path.',
        {
          code: 'PATH_INSPECTION_FAILED',
          path: candidate,
          cause: error
        }
      );
    }
  }

  if (options.mustExist && !targetStat) {
    throw new PathConfigurationError(
      'Requested path does not exist.',
      {
        code: 'PATH_NOT_FOUND',
        path: candidate
      }
    );
  }

  if (targetStat) {
    if (
      options.rejectSymlink &&
      targetStat.isSymbolicLink()
    ) {
      throw new PathConfigurationError(
        'Symbolic-link targets are not allowed.',
        {
          code: 'SYMLINK_DENIED',
          path: candidate
        }
      );
    }

    let realTarget;

    try {
      realTarget = fs.realpathSync.native(target);
    } catch (error) {
      throw new PathConfigurationError(
        'Unable to resolve the requested target.',
        {
          code: 'PATH_RESOLUTION_FAILED',
          path: candidate,
          cause: error
        }
      );
    }

    if (!isInsideRoot(canonicalRoot, realTarget)) {
      throw new PathConfigurationError(
        'Resolved target is outside the configured root.',
        {
          code: 'SYMLINK_ESCAPE',
          path: candidate
        }
      );
    }
  }

  return target;
}

/**
 * Validate a single directory name.
 */
function validateDirectoryName(value, key) {
  if (
    typeof value !== 'string' ||
    !value ||
    value !== value.trim() ||
    value === '.' ||
    value === '..' ||
    value.includes('/') ||
    value.includes('\\') ||
    value.includes(':') ||
    value.includes('\0') ||
    /[\u0001-\u001f\u007f]/.test(value) ||
    /[. ]$/.test(value) ||
    WINDOWS_RESERVED_NAMES.test(value)
  ) {
    throw new PathConfigurationError(
      `Invalid directory name for "${key}".`,
      {
        code: 'INVALID_DIRECTORY_NAME',
        path: typeof value === 'string' ? value : null
      }
    );
  }

  if (value.length > 128) {
    throw new PathConfigurationError(
      `Directory name for "${key}" is too long.`,
      {
        code: 'INVALID_DIRECTORY_NAME',
        path: value
      }
    );
  }

  return value;
}

/**
 * Validate directory-name overrides.
 */
function validateDirectoryNames(names = {}) {
  if (!isPlainObject(names)) {
    throw new PathConfigurationError(
      'directoryNames must be a plain object.',
      {
        code: 'INVALID_DIRECTORY_NAMES'
      }
    );
  }

  const result = {};

  for (const [key, value] of Object.entries(names)) {
    if (!Object.hasOwn(DEFAULT_DIRECTORY_NAMES, key)) {
      throw new PathConfigurationError(
        `Unknown directory name key: "${key}".`,
        {
          code: 'UNKNOWN_DIRECTORY_NAME',
          path: key
        }
      );
    }

    result[key] = validateDirectoryName(value, key);
  }

  return result;
}

/**
 * Validate excluded directory names.
 */
function validateExcludedDirectories(directories = []) {
  if (!Array.isArray(directories)) {
    throw new PathConfigurationError(
      'excludedDirectories must be an array.',
      {
        code: 'INVALID_EXCLUDED_DIRECTORIES'
      }
    );
  }

  const normalized = directories.map((value, index) =>
    validateDirectoryName(value, `excludedDirectories[${index}]`)
  );

  return Object.freeze([
    ...new Set([
      ...DEFAULT_EXCLUDED_DIRECTORIES,
      ...normalized
    ])
  ]);
}

/**
 * Path configuration class.
 */
class PathConfiguration {
  constructor(options = {}) {
    if (!isPlainObject(options)) {
      throw new PathConfigurationError(
        'Path configuration options must be an object.',
        {
          code: 'INVALID_OPTIONS'
        }
      );
    }

    const requestedRoot =
      Object.hasOwn(options, 'root')
        ? options.root
        : (
            process.env.MEDORBITS_REPO_ROOT ||
            process.cwd()
          );

    if (
      typeof requestedRoot !== 'string' ||
      requestedRoot.trim().length === 0
    ) {
      throw new PathConfigurationError(
        'Repository root must be a non-empty string.',
        {
          code: 'INVALID_ROOT'
        }
      );
    }

    let absoluteRoot;

    try {
      absoluteRoot = path.resolve(requestedRoot);
    } catch (error) {
      throw new PathConfigurationError(
        'Unable to resolve requested repository root.',
        {
          code: 'INVALID_ROOT',
          path: requestedRoot,
          cause: error
        }
      );
    }

    this.root = requireDirectory(
      absoluteRoot,
      'Repository root'
    );

    const overrides = validateDirectoryNames(
      Object.hasOwn(options, 'directoryNames')
        ? options.directoryNames
        : {}
    );

    this.directoryNames = Object.freeze({
      ...DEFAULT_DIRECTORY_NAMES,
      ...overrides
    });

    this.excludedDirectories = validateExcludedDirectories(
      Object.hasOwn(options, 'excludedDirectories')
        ? options.excludedDirectories
        : []
    );

    const agentRelativePath =
      Object.hasOwn(options, 'agentRelativePath')
        ? options.agentRelativePath
        : DEFAULT_DIRECTORY_NAMES.agent;

    this.agentRoot = this.resolve(agentRelativePath);

    const agentRelative = path.relative(
      this.root,
      this.agentRoot
    );

    if (
      !agentRelative ||
      !isInsideRoot(this.root, this.agentRoot)
    ) {
      throw new PathConfigurationError(
        'Agent directory must be inside the repository root.',
        {
          code: 'INVALID_AGENT_ROOT',
          path: agentRelativePath
        }
      );
    }

    this.sourceRoot = this.resolveWithin(
      this.agentRoot,
      this.directoryNames.source
    );

    this.directories = Object.freeze({
      agent: this.agentRoot,

      source: this.sourceRoot,

      config: this.resolveWithin(
        this.sourceRoot,
        this.directoryNames.config
      ),

      logs: this.resolveWithin(
        this.agentRoot,
        this.directoryNames.logs
      ),

      backups: this.resolveWithin(
        this.agentRoot,
        this.directoryNames.backups
      ),

      temp: this.resolveWithin(
        this.agentRoot,
        this.directoryNames.temp
      ),

      reports: this.resolveWithin(
        this.agentRoot,
        this.directoryNames.reports
      ),

      schemas: this.resolveWithin(
        this.agentRoot,
        this.directoryNames.schemas
      ),

      tests: this.resolveWithin(
        this.sourceRoot,
        this.directoryNames.tests
      ),

      examples: this.resolveWithin(
        this.sourceRoot,
        this.directoryNames.examples
      ),

      services: this.resolveWithin(
        this.sourceRoot,
        this.directoryNames.services
      ),

      providers: this.resolveWithin(
        this.sourceRoot,
        this.directoryNames.providers
      ),

      safety: this.resolveWithin(
        this.sourceRoot,
        this.directoryNames.safety
      ),

      docs: this.resolveWithin(
        this.agentRoot,
        this.directoryNames.docs
      )
    });

    Object.freeze(this);
  }

  /**
   * Resolve a path relative to the repository root.
   */
  resolve(candidate, options = {}) {
    return resolveContainedPath(
      this.root,
      candidate,
      options
    );
  }

  /**
   * Resolve a path relative to an approved base directory.
   */
  resolveWithin(baseDirectory, candidate, options = {}) {
    if (
      typeof baseDirectory !== 'string' ||
      baseDirectory.length === 0
    ) {
      throw new PathConfigurationError(
        'A valid base directory is required.',
        {
          code: 'INVALID_BASE_DIRECTORY'
        }
      );
    }

    const absoluteBase = path.resolve(baseDirectory);

    if (!isInsideRoot(this.root, absoluteBase)) {
      throw new PathConfigurationError(
        'Base directory is outside the repository root.',
        {
          code: 'PATH_OUTSIDE_ROOT',
          path: baseDirectory
        }
      );
    }

    const baseRelative = path.relative(
      this.root,
      absoluteBase
    );

    const normalizedCandidate = validateRelativePath(candidate);

    const combined = baseRelative
      ? path.join(baseRelative, normalizedCandidate)
      : normalizedCandidate;

    return this.resolve(combined, options);
  }

  /**
   * Determine whether a directory name is excluded.
   */
  isExcludedDirectory(name) {
    if (typeof name !== 'string') {
      return false;
    }

    return this.excludedDirectories.includes(name);
  }

  /**
   * Return a detached status object.
   */
  getStatus() {
    return {
      version: PATH_CONFIG_VERSION,

      root: this.root,

      agentRoot: this.agentRoot,

      sourceRoot: this.sourceRoot,

      directories: {
        ...this.directories
      },

      excludedDirectories: [
        ...this.excludedDirectories
      ]
    };
  }
}

/**
 * Factory used by agent.js.
 */
function createPathConfiguration(options = {}) {
  return new PathConfiguration(options);
}

module.exports = {
  PATH_CONFIG_VERSION,
  DEFAULT_DIRECTORY_NAMES,
  DEFAULT_EXCLUDED_DIRECTORIES,

  PathConfigurationError,

  isInsideRoot,
  requireDirectory,
  validateRelativePath,
  findExistingAncestor,
  resolveContainedPath,

  validateDirectoryNames,
  validateExcludedDirectories,

  createPathConfiguration,
  PathConfiguration
};
