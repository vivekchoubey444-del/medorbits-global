
'use strict';

/**
 * MedOrbits Local Agent
 * File: /local-agent/src/commands/check.js
 * Version: 1.1.0
 *
 * Read-only repository health checks:
 * - Required project files and directories
 * - JSON syntax and package.json validation
 * - JavaScript syntax using Node.js --check
 * - Python syntax using Python AST parser, when available
 * - Protected paths and symbolic-link checks
 * - Bounded file inspection and subprocess execution
 *
 * Security:
 * - Never executes repository application code.
 * - Never installs dependencies.
 * - Never modifies inspected files.
 * - Never follows repository symbolic links.
 * - Never prints source lines or file contents in diagnostics.
 * - Restricts inspected paths to the canonical repository root.
 *
 * Runtime: Node.js 20+
 * Dependencies: Node.js built-ins only.
 */

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const CHECK_VERSION = '1.1.0';

const DEFAULTS = Object.freeze({
  maxFiles: 3000,
  maxDepth: 12,
  maxFileBytes: 2 * 1024 * 1024,
  maxTotalBytes: 30 * 1024 * 1024,
  maxCommandOutputBytes: 64 * 1024,
  maxResults: 10000,
  timeoutMs: 10000,
  checkJavaScript: true,
  checkPython: true,
  checkJson: true,
  checkRequiredFiles: true,
  checkSecurityIndicators: true
});

const LIMITS = Object.freeze({
  maxFiles: 50000,
  maxDepth: 100,
  maxFileBytes: 50 * 1024 * 1024,
  maxTotalBytes: 500 * 1024 * 1024,
  maxCommandOutputBytes: 1024 * 1024,
  maxResults: 50000,
  timeoutMs: 120000
});

const EXCLUDED_DIRECTORIES = new Set([
  '.git',
  'node_modules',
  'dist',
  'build',
  'coverage',
  '.next',
  '.nuxt',
  '.venv',
  'venv',
  '__pycache__',
  '.pytest_cache',
  '.cache'
]);

const REQUIRED_FILES = Object.freeze([
  'package.json',
  'README.md'
]);

const REQUIRED_DIRECTORIES = Object.freeze([
  'local-agent',
  'local-agent/src'
]);

const PROTECTED_SEGMENTS = new Set([
  '.ssh',
  '.aws',
  '.azure',
  '.config',
  '.local',
  'credentials',
  'secrets',
  'private'
]);

const SENSITIVE_FILENAME_PATTERN =
  /(^|[._-])(?:\.env(?:\..*)?|id_rsa|id_ed25519|credentials?|secrets?|private[-_.]?key|service[-_.]?account)(?:$|[._-])/i;

const JAVASCRIPT_EXTENSIONS = new Set([
  '.js',
  '.cjs',
  '.mjs'
]);

class CheckError extends Error {
  constructor(message, code = 'CHECK_ERROR', options = {}) {
    super(
      message,
      options.cause ? { cause: options.cause } : undefined
    );

    this.name = 'CheckError';
    this.code = code;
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

function validateOptions(options = {}) {
  if (!isPlainObject(options)) {
    throw new CheckError(
      'Options must be a plain object.',
      'INVALID_OPTIONS'
    );
  }

  const config = {
    ...DEFAULTS,
    ...options
  };

  for (const [key, maximum] of Object.entries(LIMITS)) {
    if (
      !Number.isSafeInteger(config[key]) ||
      config[key] < 1 ||
      config[key] > maximum
    ) {
      throw new CheckError(
        `${key} must be between 1 and ${maximum}.`,
        'INVALID_OPTIONS'
      );
    }
  }

  if (config.maxFileBytes > config.maxTotalBytes) {
    throw new CheckError(
      'maxFileBytes cannot exceed maxTotalBytes.',
      'INVALID_OPTIONS'
    );
  }

  for (const key of [
    'checkJavaScript',
    'checkPython',
    'checkJson',
    'checkRequiredFiles',
    'checkSecurityIndicators'
  ]) {
    if (typeof config[key] !== 'boolean') {
      throw new CheckError(
        `${key} must be a boolean.`,
        'INVALID_OPTIONS'
      );
    }
  }

  return Object.freeze(config);
}

function canonicalRoot(rootPath) {
  if (
    typeof rootPath !== 'string' ||
    !rootPath.trim() ||
    rootPath.includes('\0')
  ) {
    throw new CheckError(
      'A valid repository root is required.',
      'INVALID_ROOT'
    );
  }

  let root;

  try {
    root = fs.realpathSync.native(path.resolve(rootPath));
  } catch (error) {
    throw new CheckError(
      'Repository root does not exist or cannot be accessed.',
      'INVALID_ROOT',
      { cause: error }
    );
  }

  let stat;

  try {
    stat = fs.statSync(root);
  } catch (error) {
    throw new CheckError(
      'Repository root cannot be inspected.',
      'INVALID_ROOT',
      { cause: error }
    );
  }

  if (!stat.isDirectory()) {
    throw new CheckError(
      'Repository root must be a directory.',
      'INVALID_ROOT'
    );
  }

  return root;
}

function isInsideRoot(root, target) {
  const relative = path.relative(root, target);

  return (
    relative === '' ||
    (
      !path.isAbsolute(relative) &&
      relative !== '..' &&
      !relative.startsWith(`..${path.sep}`)
    )
  );
}

function normalizeRelativePath(relative) {
  if (
    typeof relative !== 'string' ||
    !relative ||
    relative.includes('\0') ||
    relative.length > 4096
  ) {
    throw new CheckError(
      'Invalid repository-relative path.',
      'INVALID_PATH'
    );
  }

  const normalized = relative.replace(/\\/g, '/');

  if (
    normalized.startsWith('/') ||
    /^[A-Za-z]:/.test(normalized) ||
    normalized.split('/').some(
      (segment) =>
        segment === '..' ||
        segment === '.' ||
        segment === ''
    )
  ) {
    throw new CheckError(
      'Unsafe repository-relative path.',
      'PATH_ESCAPE'
    );
  }

  return normalized;
}

function resolveInsideRoot(root, relative) {
  const safeRelative = normalizeRelativePath(relative);

  const absolute = path.resolve(
    root,
    ...safeRelative.split('/')
  );

  if (!isInsideRoot(root, absolute)) {
    throw new CheckError(
      'Path escapes repository root.',
      'PATH_ESCAPE'
    );
  }

  return absolute;
}

function relativePath(root, target) {
  if (!isInsideRoot(root, target)) {
    throw new CheckError(
      'Path escapes repository root.',
      'PATH_ESCAPE'
    );
  }

  return path.relative(root, target)
    .split(path.sep)
    .join('/');
}

function isProtected(relative) {
  const normalized = normalizeRelativePath(relative);

  return normalized.split('/').some((segment) => {
    const name = segment.toLowerCase();

    return (
      PROTECTED_SEGMENTS.has(name) ||
      name === '.env' ||
      name.startsWith('.env.') ||
      SENSITIVE_FILENAME_PATTERN.test(segment)
    );
  });
}

function addResult(results, options, result) {
  if (results.length >= options.maxResults) {
    return false;
  }

  const validStatuses = new Set([
    'pass',
    'fail',
    'warn',
    'skip',
    'info'
  ]);

  const validSeverities = new Set([
    'critical',
    'high',
    'medium',
    'low',
    'info'
  ]);

  const status = validStatuses.has(result.status)
    ? result.status
    : 'fail';

  const severity = validSeverities.has(result.severity)
    ? result.severity
    : 'medium';

  results.push({
    check: String(result.check || 'general.unknown').slice(0, 120),
    status,
    severity,
    path: String(result.path || '').slice(0, 4096),
    message: String(result.message || 'Check completed.').slice(0, 1000),
    ...(result.details
      ? { details: String(result.details).slice(0, 500) }
      : {})
  });

  return true;
}

/**
 * Inventories regular files only.
 * Symbolic links are never followed.
 */
function listFiles(root, options, results) {
  const files = [];
  const visitedDirectories = new Set();

  let truncated = false;
  let directoryCount = 0;

  function walk(directory, depth) {
    if (truncated) return;

    if (depth > options.maxDepth) {
      addResult(results, options, {
        check: 'inventory.depth',
        status: 'warn',
        severity: 'low',
        path: relativePath(root, directory),
        message: 'Maximum directory depth reached.'
      });

      return;
    }

    let realDirectory;

    try {
      realDirectory = fs.realpathSync.native(directory);
    } catch {
      addResult(results, options, {
        check: 'inventory.directory',
        status: 'warn',
        severity: 'low',
        path: relativePath(root, directory),
        message: 'Directory could not be resolved.'
      });

      return;
    }

    if (!isInsideRoot(root, realDirectory)) {
      addResult(results, options, {
        check: 'security.directory-escape',
        status: 'fail',
        severity: 'high',
        path: relativePath(root, directory),
        message: 'Directory resolves outside the repository root.'
      });

      return;
    }

    if (visitedDirectories.has(realDirectory)) return;

    visitedDirectories.add(realDirectory);
    directoryCount += 1;

    let entries;

    try {
      entries = fs.readdirSync(directory, {
        withFileTypes: true
      });
    } catch {
      addResult(results, options, {
        check: 'inventory.read',
        status: 'warn',
        severity: 'low',
        path: relativePath(root, directory),
        message: 'Directory could not be listed.'
      });

      return;
    }

    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      if (truncated) return;

      // Hidden files and directories are skipped by default.
      if (entry.name.startsWith('.')) continue;

      const absolute = path.join(directory, entry.name);
      const rel = relativePath(root, absolute);

      if (isProtected(rel)) {
        addResult(results, options, {
          check: 'security.protected-path',
          status: 'info',
          severity: 'low',
          path: rel,
          message: 'Protected path skipped; its contents were not inspected.'
        });

        continue;
      }

      let stat;

      try {
        stat = fs.lstatSync(absolute);
      } catch {
        addResult(results, options, {
          check: 'inventory.stat',
          status: 'warn',
          severity: 'low',
          path: rel,
          message: 'File metadata could not be inspected.'
        });

        continue;
      }

      if (stat.isSymbolicLink()) {
        let target;

        try {
          target = fs.realpathSync.native(absolute);
        } catch {
          addResult(results, options, {
            check: 'inventory.symlink',
            status: 'warn',
            severity: 'low',
            path: rel,
            message: 'Broken or inaccessible symbolic link skipped.'
          });

          continue;
        }

        if (!isInsideRoot(root, target)) {
          addResult(results, options, {
            check: 'security.symlink',
            status: 'fail',
            severity: 'high',
            path: rel,
            message: 'Symbolic link escapes the repository root.'
          });
        } else {
          addResult(results, options, {
            check: 'inventory.symlink',
            status: 'info',
            severity: 'low',
            path: rel,
            message: 'Internal symbolic link skipped; it was not followed.'
          });
        }

        continue;
      }

      if (stat.isDirectory()) {
        if (EXCLUDED_DIRECTORIES.has(entry.name.toLowerCase())) {
          continue;
        }

        walk(absolute, depth + 1);
        continue;
      }

      if (!stat.isFile()) continue;

      if (files.length >= options.maxFiles) {
        truncated = true;

        addResult(results, options, {
          check: 'inventory.limit',
          status: 'warn',
          severity: 'medium',
          path: rel,
          message: 'Maximum file count reached; inventory is incomplete.'
        });

        return;
      }

      files.push({
        path: rel,
        extension: path.extname(entry.name).toLowerCase(),
        size: stat.size,
        inspected: false
      });
    }
  }

  walk(root, 0);

  return {
    files,
    truncated,
    directoryCount
  };
}

/**
 * Bounded, descriptor-based content reader.
 *
 * Each unique file is charged against the cumulative byte budget once.
 * Symbolic links are rejected, including final-component symlinks.
 */
function createContentReader(root, options) {
  const cache = new Map();

  let bytesRead = 0;
  let budgetExceeded = false;

  function read(relative) {
    const safeRelative = normalizeRelativePath(relative);

    if (cache.has(safeRelative)) {
      return cache.get(safeRelative);
    }

    if (isProtected(safeRelative)) {
      throw new CheckError(
        'Protected paths cannot be inspected.',
        'PROTECTED_PATH'
      );
    }

    const absolute = resolveInsideRoot(root, safeRelative);

    let descriptor;

    try {
      // Reject final-component symlinks where supported.
      descriptor = fs.openSync(
        absolute,
        fs.constants.O_RDONLY |
          (fs.constants.O_NOFOLLOW || 0)
      );

      const stat = fs.fstatSync(descriptor);

      if (!stat.isFile()) {
        throw new CheckError(
          'Target is not a regular file.',
          'INVALID_FILE_TYPE'
        );
      }

      if (stat.size > options.maxFileBytes) {
        throw new CheckError(
          'File exceeds the individual inspection limit.',
          'FILE_TOO_LARGE'
        );
      }

      if (stat.size > options.maxTotalBytes - bytesRead) {
        budgetExceeded = true;

        throw new CheckError(
          'Cumulative content inspection limit reached.',
          'TOTAL_BYTES_LIMIT'
        );
      }

      const chunks = [];
      const chunk = Buffer.allocUnsafe(
        Math.min(64 * 1024, Math.max(1, stat.size))
      );

      let position = 0;
      let actualBytes = 0;

      while (true) {
        const count = fs.readSync(
          descriptor,
          chunk,
          0,
          chunk.length,
          position
        );

        if (count === 0) break;

        actualBytes += count;
        position += count;

        if (actualBytes > options.maxFileBytes) {
          throw new CheckError(
            'File grew beyond its individual inspection limit.',
            'FILE_TOO_LARGE'
          );
        }

        if (actualBytes > options.maxTotalBytes - bytesRead) {
          budgetExceeded = true;

          throw new CheckError(
            'Cumulative content inspection limit reached.',
            'TOTAL_BYTES_LIMIT'
          );
        }

        chunks.push(Buffer.from(chunk.subarray(0, count)));
      }

      const buffer = Buffer.concat(chunks);

      bytesRead += buffer.length;

      const value = buffer.includes(0)
        ? null
        : buffer.toString('utf8');

      cache.set(safeRelative, value);

      return value;
    } catch (error) {
      if (error instanceof CheckError) {
        throw error;
      }

      throw new CheckError(
        'File could not be safely inspected.',
        'FILE_READ_FAILED',
        { cause: error }
      );
    } finally {
      if (descriptor !== undefined) {
        try {
          fs.closeSync(descriptor);
        } catch {
          // Descriptor cleanup is best effort.
        }
      }
    }
  }

  return {
    read,
    getBytesRead() {
      return bytesRead;
    },
    isBudgetExceeded() {
      return budgetExceeded;
    }
  };
}

function inspectRequiredPath(root, relative, expectedType) {
  const absolute = resolveInsideRoot(root, relative);

  let stat;

  try {
    stat = fs.lstatSync(absolute);
  } catch (error) {
    if (error.code === 'ENOENT') {
      return {
        exists: false,
        valid: false,
        message: 'Required path is missing.'
      };
    }

    return {
      exists: false,
      valid: false,
      message: 'Required path could not be inspected.'
    };
  }

  if (stat.isSymbolicLink()) {
    return {
      exists: true,
      valid: false,
      message: 'Required path is a symbolic link and was not followed.'
    };
  }

  const valid = expectedType === 'file'
    ? stat.isFile()
    : stat.isDirectory();

  return {
    exists: true,
    valid,
    message: valid
      ? `Required ${expectedType} exists.`
      : `Required path is not a regular ${expectedType}.`
  };
}

function checkRequiredPaths(root, options, results) {
  if (!options.checkRequiredFiles) return;

  for (const relative of REQUIRED_FILES) {
    const outcome = inspectRequiredPath(root, relative, 'file');

    addResult(results, options, {
      check: 'repository.required-file',
      status: outcome.valid ? 'pass' : 'fail',
      severity: 'medium',
      path: relative,
      message: outcome.message
    });
  }

  for (const relative of REQUIRED_DIRECTORIES) {
    const outcome = inspectRequiredPath(root, relative, 'directory');

    addResult(results, options, {
      check: 'repository.required-directory',
      status: outcome.valid ? 'pass' : 'fail',
      severity: 'medium',
      path: relative,
      message: outcome.message
    });
  }
}

function checkJsonFiles(files, reader, options, results) {
  if (!options.checkJson) return;

  for (const file of files) {
    if (file.extension !== '.json') continue;

    let content;

    try {
      content = reader.read(file.path);
    } catch (error) {
      addResult(results, options, {
        check: 'syntax.json',
        status: 'skip',
        severity: 'low',
        path: file.path,
        message: 'JSON file could not be inspected within the configured safety limits.',
        details: error.code || 'FILE_READ_FAILED'
      });

      continue;
    }

    if (content === null) {
      addResult(results, options, {
        check: 'syntax.json',
        status: 'skip',
        severity: 'low',
        path: file.path,
        message: 'Binary or non-text JSON file skipped.'
      });

      continue;
    }

    try {
      JSON.parse(content);

      addResult(results, options, {
        check: 'syntax.json',
        status: 'pass',
        severity: 'low',
        path: file.path,
        message: 'Valid JSON.'
      });
    } catch {
      addResult(results, options, {
        check: 'syntax.json',
        status: 'fail',
        severity: 'high',
        path: file.path,
        message: 'Invalid JSON syntax.'
      });
    }
  }
}

function checkPackageJson(reader, files, options, results) {
  const packageFile = files.find(
    (file) => file.path === 'package.json'
  );

  if (!packageFile) return;

  let content;

  try {
    content = reader.read('package.json');
  } catch (error) {
    addResult(results, options, {
      check: 'package.json',
      status: 'skip',
      severity: 'high',
      path: 'package.json',
      message: 'package.json could not be safely inspected.',
      details: error.code || 'FILE_READ_FAILED'
    });

    return;
  }

  if (content === null) {
    addResult(results, options, {
      check: 'package.json',
      status: 'fail',
      severity: 'high',
      path: 'package.json',
      message: 'package.json is not valid text.'
    });

    return;
  }

  let packageJson;

  try {
    packageJson = JSON.parse(content);
  } catch {
    addResult(results, options, {
      check: 'package.json',
      status: 'fail',
      severity: 'high',
      path: 'package.json',
      message: 'package.json contains invalid JSON.'
    });

    return;
  }

  if (
    packageJson === null ||
    typeof packageJson !== 'object' ||
    Array.isArray(packageJson)
  ) {
    addResult(results, options, {
      check: 'package.json.structure',
      status: 'fail',
      severity: 'high',
      path: 'package.json',
      message: 'package.json must contain a JSON object.'
    });

    return;
  }

  const validName =
    typeof packageJson.name === 'string' &&
    packageJson.name.trim().length > 0;

  addResult(results, options, {
    check: 'package.name',
    status: validName ? 'pass' : 'warn',
    severity: 'low',
    path: 'package.json',
    message: validName
      ? 'Package name is declared.'
      : 'Package name is missing or invalid.'
  });

  const validScripts =
    packageJson.scripts === undefined ||
    (
      packageJson.scripts !== null &&
      typeof packageJson.scripts === 'object' &&
      !Array.isArray(packageJson.scripts)
    );

  addResult(results, options, {
    check: 'package.scripts',
    status: validScripts ? 'pass' : 'fail',
    severity: 'medium',
    path: 'package.json',
    message: validScripts
      ? 'Scripts configuration has a valid shape.'
      : 'Scripts must be an object.'
  });

  const engines = packageJson.engines;

  const validEngines =
    engines === undefined ||
    (
      engines !== null &&
      typeof engines === 'object' &&
      !Array.isArray(engines)
    );

  if (!validEngines) {
    addResult(results, options, {
      check: 'package.engines',
      status: 'fail',
      severity: 'medium',
      path: 'package.json',
      message: 'engines must be an object.'
    });
  } else {
    const nodeEngine =
      engines &&
      typeof engines.node === 'string' &&
      engines.node.trim().length > 0;

    addResult(results, options, {
      check: 'package.node-engine',
      status: nodeEngine ? 'pass' : 'warn',
      severity: 'low',
      path: 'package.json',
      message: nodeEngine
        ? `Node.js engine declared: ${engines.node.slice(0, 100)}`
        : 'Node.js engine is not declared.'
    });
  }

  for (const dependencyGroup of [
    'dependencies',
    'devDependencies',
    'optionalDependencies',
    'peerDependencies'
  ]) {
    const group = packageJson[dependencyGroup];

    if (group === undefined) continue;

    if (
      group === null ||
      typeof group !== 'object' ||
      Array.isArray(group)
    ) {
      addResult(results, options, {
        check: 'package.dependencies',
        status: 'fail',
        severity: 'medium',
        path: 'package.json',
        message: `${dependencyGroup} must be an object.`
      });

      continue;
    }

    for (const [name, version] of Object.entries(group)) {
      if (
        typeof name !== 'string' ||
        typeof version !== 'string' ||
        !version.trim()
      ) {
        addResult(results, options, {
          check: 'package.dependency-version',
          status: 'fail',
          severity: 'medium',
          path: 'package.json',
          message: `A dependency in ${dependencyGroup} has an invalid version declaration.`
        });
      }
    }
  }
}

/**
 * Run a bounded subprocess.
 *
 * No shell is used. No repository script is invoked.
 * Diagnostic output is intentionally not returned because compiler
 * output can contain source lines or accidentally expose credentials.
 */
function runSyntaxCheck(executable, args, options) {
  const result = spawnSync(executable, args, {
    encoding: 'utf8',
    timeout: options.timeoutMs,
    maxBuffer: options.maxCommandOutputBytes,
    windowsHide: true,
    shell: false,
    stdio: ['ignore', 'pipe', 'pipe']
  });

  if (result.error) {
    if (result.error.code === 'ENOENT') {
      return {
        status: 'skip',
        message: `${executable} is not installed or is not available on PATH.`
      };
    }

    if (
      result.error.code === 'ETIMEDOUT' ||
      result.error.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER'
    ) {
      return {
        status: 'fail',
        message: 'Syntax checker exceeded its timeout or output limit.'
      };
    }

    return {
      status: 'fail',
      message: 'Syntax checker could not be started.'
    };
  }

  if (result.signal || result.status === null) {
    return {
      status: 'fail',
      message: 'Syntax checker timed out or was terminated.'
    };
  }

  if (result.status === 0) {
    return {
      status: 'pass',
      message: 'Syntax check passed.'
    };
  }

  return {
    status: 'fail',
    message: 'Syntax validation failed. Diagnostic source output was suppressed.'
  };
}

function prepareSourceFile(root, file, reader, options, results, checkName) {
  try {
    const content = reader.read(file.path);

    if (content === null) {
      addResult(results, options, {
        check: checkName,
        status: 'skip',
        severity: 'low',
        path: file.path,
        message: 'Binary or non-text source file skipped.'
      });

      return null;
    }

    const absolute = resolveInsideRoot(root, file.path);
    const real = fs.realpathSync.native(absolute);

    if (!isInsideRoot(root, real)) {
      throw new CheckError(
        'Resolved source file escapes repository root.',
        'PATH_ESCAPE'
      );
    }

    return absolute;
  } catch (error) {
    addResult(results, options, {
      check: checkName,
      status: 'skip',
      severity: 'low',
      path: file.path,
      message: 'Source file could not be safely inspected.',
      details: error.code || 'FILE_READ_FAILED'
    });

    return null;
  }
}

function checkJavaScriptFiles(root, files, reader, options, results) {
  if (!options.checkJavaScript) return;

  for (const file of files) {
    if (!JAVASCRIPT_EXTENSIONS.has(file.extension)) continue;

    const absolute = prepareSourceFile(
      root,
      file,
      reader,
      options,
      results,
      'syntax.javascript'
    );

    if (!absolute) continue;

    const result = runSyntaxCheck(
      process.execPath,
      ['--check', absolute],
      options
    );

    addResult(results, options, {
      check: 'syntax.javascript',
      status: result.status,
      severity: result.status === 'fail' ? 'high' : 'low',
      path: file.path,
      message: result.message
    });
  }
}

function checkPythonFiles(root, files, reader, options, results) {
  if (!options.checkPython) return;

  const script = [
    'import ast, pathlib, sys',
    'p = pathlib.Path(sys.argv[1])',
    'ast.parse(p.read_text(encoding="utf-8"), filename=str(p))'
  ].join('; ');

  for (const file of files) {
    if (file.extension !== '.py') continue;

    const absolute = prepareSourceFile(
      root,
      file,
      reader,
      options,
      results,
      'syntax.python'
    );

    if (!absolute) continue;

    let executable =
      process.env.PYTHON ||
      process.env.PYTHON3 ||
      (process.platform === 'win32' ? 'python' : 'python3');

    let result = runSyntaxCheck(
      executable,
      ['-I', '-c', script, absolute],
      options
    );

    if (
      result.status === 'skip' &&
      process.platform === 'win32' &&
      executable !== 'python'
    ) {
      executable = 'python';

      result = runSyntaxCheck(
        executable,
        ['-I', '-c', script, absolute],
        options
      );
    }

    addResult(results, options, {
      check: 'syntax.python',
      status: result.status,
      severity: result.status === 'fail' ? 'high' : 'low',
      path: file.path,
      message: result.message
    });
  }
}

function checkSecurityIndicators(files, options, results) {
  if (!options.checkSecurityIndicators) return;

  for (const file of files) {
    if (!SENSITIVE_FILENAME_PATTERN.test(path.posix.basename(file.path))) {
      continue;
    }

    addResult(results, options, {
      check: 'security.sensitive-file',
      status: 'warn',
      severity: 'medium',
      path: file.path,
      message: 'Potentially sensitive filename detected. Contents were not inspected.',
      details: 'Verify that credentials are not committed and that access is restricted.'
    });
  }

  const envExample = files.some(
    (file) => file.path === '.env.example'
  );

  addResult(results, options, {
    check: 'security.env-example',
    status: envExample ? 'pass' : 'info',
    severity: 'low',
    path: '.env.example',
    message: envExample
      ? '.env.example is present.'
      : 'No .env.example file was inventoried; this is informational.'
  });
}

function summarize(results) {
  const summary = {
    total: results.length,
    pass: 0,
    fail: 0,
    warn: 0,
    skip: 0,
    info: 0,
    bySeverity: {
      critical: 0,
      high: 0,
      medium: 0,
      low: 0,
      info: 0
    }
  };

  for (const result of results) {
    if (Object.hasOwn(summary, result.status)) {
      summary[result.status] += 1;
    }

    if (Object.hasOwn(summary.bySeverity, result.severity)) {
      summary.bySeverity[result.severity] += 1;
    }
  }

  return summary;
}

function checkRepository(rootPath, inputOptions = {}) {
  const options = validateOptions(inputOptions);
  const root = canonicalRoot(rootPath);
  const results = [];

  checkRequiredPaths(root, options, results);

  const inventory = listFiles(
    root,
    options,
    results
  );

  const reader = createContentReader(
    root,
    options
  );

  checkPackageJson(
    reader,
    inventory.files,
    options,
    results
  );

  checkJsonFiles(
    inventory.files,
    reader,
    options,
    results
  );

  checkJavaScriptFiles(
    root,
    inventory.files,
    reader,
    options,
    results
  );

  checkPythonFiles(
    root,
    inventory.files,
    reader,
    options,
    results
  );

  checkSecurityIndicators(
    inventory.files,
    options,
    results
  );

  results.sort((a, b) =>
    a.path.localeCompare(b.path) ||
    a.check.localeCompare(b.check)
  );

  return {
    version: CHECK_VERSION,
    generatedAt: new Date().toISOString(),
    root,
    mode: 'read-only',

    checks: {
      requiredPaths: options.checkRequiredFiles,
      packageJson: true,
      jsonSyntax: options.checkJson,
      javascriptSyntax: options.checkJavaScript,
      pythonSyntax: options.checkPython,
      securityIndicators: options.checkSecurityIndicators
    },

    inventory: {
      files: inventory.files.length,
      directories: inventory.directoryCount,
      truncated: inventory.truncated,
      maxFiles: options.maxFiles,
      maxDepth: options.maxDepth
    },

    inspection: {
      bytesRead: reader.getBytesRead(),
      maxFileBytes: options.maxFileBytes,
      maxTotalBytes: options.maxTotalBytes,
      budgetExceeded: reader.isBudgetExceeded()
    },

    summary: summarize(results),
    results
  };
}

function formatReport(report) {
  if (
    !report ||
    typeof report !== 'object' ||
    !report.summary ||
    !Array.isArray(report.results)
  ) {
    throw new CheckError(
      'A valid check report is required.',
      'INVALID_REPORT'
    );
  }

  const lines = [
    `MedOrbits Repository Check v${report.version}`,
    `Root: ${report.root}`,
    `Generated: ${report.generatedAt}`,
    `Mode: ${report.mode}`,
    '',
    'Inventory',
    `  Files: ${report.inventory.files}`,
    `  Directories: ${report.inventory.directories}`,
    `  Truncated: ${report.inventory.truncated ? 'yes' : 'no'}`,
    '',
    'Inspection',
    `  Bytes read: ${report.inspection.bytesRead}`,
    `  Maximum total bytes: ${report.inspection.maxTotalBytes}`,
    `  Budget exceeded: ${report.inspection.budgetExceeded ? 'yes' : 'no'}`,
    '',
    'Summary',
    `  Checks: ${report.summary.total}`,
    `  Passed: ${report.summary.pass}`,
    `  Failed: ${report.summary.fail}`,
    `  Warnings: ${report.summary.warn}`,
    `  Skipped: ${report.summary.skip}`,
    `  Info: ${report.summary.info}`,
    '',
    'Results'
  ];

  for (const result of report.results) {
    lines.push(
      `[${result.status.toUpperCase()}] ${result.check} ${result.path}`,
      `  ${result.message}`
    );

    if (result.details) {
      lines.push(`  Details: ${result.details}`);
    }
  }

  return lines.join('\n');
}

function readArgumentValue(args, index, optionName) {
  const value = args[index + 1];

  if (
    typeof value !== 'string' ||
    !value.trim() ||
    value.startsWith('--')
  ) {
    throw new CheckError(
      `${optionName} requires a value.`,
      'INVALID_ARGUMENTS'
    );
  }

  return value;
}

function parseArguments(args = []) {
  if (
    !Array.isArray(args) ||
    args.some((arg) => typeof arg !== 'string')
  ) {
    throw new CheckError(
      'Arguments must be an array of strings.',
      'INVALID_ARGUMENTS'
    );
  }

  let root =
    process.env.MEDORBITS_REPO_ROOT ||
    process.cwd();

  const options = {};
  let output = 'text';

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];

    if (arg === '--root') {
      root = readArgumentValue(args, index++, '--root');
    } else if (arg === '--max-files') {
      options.maxFiles = Number(
        readArgumentValue(args, index++, '--max-files')
      );
    } else if (arg === '--max-depth') {
      options.maxDepth = Number(
        readArgumentValue(args, index++, '--max-depth')
      );
    } else if (arg === '--max-file-bytes') {
      options.maxFileBytes = Number(
        readArgumentValue(args, index++, '--max-file-bytes')
      );
    } else if (arg === '--max-total-bytes') {
      options.maxTotalBytes = Number(
        readArgumentValue(args, index++, '--max-total-bytes')
      );
    } else if (arg === '--timeout') {
      options.timeoutMs = Number(
        readArgumentValue(args, index++, '--timeout')
      );
    } else if (arg === '--max-results') {
      options.maxResults = Number(
        readArgumentValue(args, index++, '--max-results')
      );
    } else if (arg === '--no-js') {
      options.checkJavaScript = false;
    } else if (arg === '--no-python') {
      options.checkPython = false;
    } else if (arg === '--no-json') {
      options.checkJson = false;
    } else if (arg === '--no-required') {
      options.checkRequiredFiles = false;
    } else if (arg === '--no-security') {
      options.checkSecurityIndicators = false;
    } else if (arg === '--json') {
      output = 'json';
    } else if (arg === '--help' || arg === '-h') {
      return {
        help: true,
        root,
        options,
        output
      };
    } else {
      throw new CheckError(
        `Unknown argument: ${arg}`,
        'INVALID_ARGUMENTS'
      );
    }
  }

  validateOptions(options);

  return {
    help: false,
    root,
    options,
    output
  };
}

function printHelp() {
  return [
    'Usage: node local-agent/src/commands/check.js [options]',
    '',
    'Options:',
    '  --root <path>          Repository root',
    '  --max-files <n>        Maximum inventory file count',
    '  --max-depth <n>        Maximum directory traversal depth',
    '  --max-file-bytes <n>   Maximum individual file size',
    '  --max-total-bytes <n>  Maximum cumulative content inspection',
    '  --timeout <ms>         Per-file syntax-check timeout',
    '  --max-results <n>      Maximum number of check results',
    '  --no-js                Skip JavaScript syntax checks',
    '  --no-python            Skip Python syntax checks',
    '  --no-json              Skip JSON syntax checks',
    '  --no-required          Skip required path checks',
    '  --no-security          Skip sensitive filename checks',
    '  --json                 Print JSON report',
    '  --help, -h             Show this help',
    '',
    'The command is read-only.',
    'It does not install dependencies or run application scripts.',
    'Python syntax checks require an available Python interpreter.'
  ].join('\n');
}

function runCheckCommand(args = process.argv.slice(2), dependencies = {}) {
  const logger = dependencies.logger || console;

  if (!logger || typeof logger.log !== 'function') {
    throw new CheckError(
      'Logger must provide a log() method.',
      'INVALID_LOGGER'
    );
  }

  const parsed = parseArguments(args);

  if (parsed.help) {
    logger.log(printHelp());

    return {
      exitCode: 0,
      help: true
    };
  }

  const report = checkRepository(
    parsed.root,
    parsed.options
  );

  logger.log(
    parsed.output === 'json'
      ? JSON.stringify(report, null, 2)
      : formatReport(report)
  );

  return {
    exitCode: report.summary.fail > 0 ? 1 : 0,
    report
  };
}

if (require.main === module) {
  try {
    const result = runCheckCommand();
    process.exitCode = result.exitCode;
  } catch (error) {
    console.error(
      `[check] ${error.code || 'ERROR'}: ${error.message}`
    );

    process.exitCode = 2;
  }
}

module.exports = {
  CHECK_VERSION,
  CheckError,
  DEFAULTS,
  EXCLUDED_DIRECTORIES,
  REQUIRED_FILES,
  REQUIRED_DIRECTORIES,
  isInsideRoot,
  isProtected,
  validateOptions,
  checkRepository,
  formatReport,
  parseArguments,
  printHelp,
  runCheckCommand
};
