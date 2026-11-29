
'use strict';

/**
 * MedOrbits Local Agent -- Repository Audit
 * ------------------------------------------------------------
 * File: src/commands/audit.js
 * Version: 1.1.0
 *
 * Performs bounded, read-only repository auditing.
 *
 * Checks:
 * - Repository inventory and directory structure.
 * - Protected filenames and paths.
 * - Symbolic links and paths outside the repository.
 * - Potentially exposed secrets.
 * - JSON syntax.
 * - Basic relative file references.
 * - package.json configuration.
 * - Optional SHA-256 file hashes.
 *
 * Security:
 * - Does not execute repository code.
 * - Does not write, delete, or modify repository files.
 * - Does not inspect protected file contents.
 * - Skips symbolic links.
 * - Uses bounded file reads.
 * - Does not include matched secret values in findings.
 *
 * Runtime: Node.js 20+
 * Dependencies: Node.js built-ins only.
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const AUDIT_VERSION = '1.1.0';

const DEFAULTS = Object.freeze({
  maxFiles: 5000,
  maxDepth: 12,
  maxFileBytes: 2 * 1024 * 1024,
  maxTotalBytes: 50 * 1024 * 1024,
  maxFindings: 1000,
  includeHidden: false,
  hashFiles: false,
  checkReferences: true,
  checkSecrets: true,
  checkSyntax: true
});

const EXCLUDED_DIRECTORIES = new Set([
  '.git',
  'node_modules',
  '.next',
  '.nuxt',
  'dist',
  'build',
  'coverage',
  '.venv',
  'venv',
  '__pycache__',
  '.pytest_cache',
  '.cache'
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

const SECRET_FILENAME_PATTERN =
  /(^|[._-])(?:\.env(?:\..*)?|id_rsa|id_ed25519|credentials?|secrets?|private[-_.]?key|service[-_.]?account)(?:$|[._-])/i;

const SECRET_CONTENT_PATTERNS = [
  {
    id: 'private-key',
    severity: 'critical',
    pattern: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/
  },
  {
    id: 'generic-api-key-assignment',
    severity: 'high',
    pattern: /\b(?:api[_-]?key|access[_-]?token|client[_-]?secret)\s*[:=]\s*["']?[A-Za-z0-9_\-./+=]{20,}/i
  },
  {
    id: 'jwt-like-token',
    severity: 'medium',
    pattern: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/
  },
  {
    id: 'database-url-with-credentials',
    severity: 'high',
    pattern: /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?):\/\/[^/\s:@]+:[^@\s/]+@/i
  },
  {
    id: 'cloud-access-key',
    severity: 'high',
    pattern: /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/
  }
];

const TEXT_EXTENSIONS = new Set([
  '.html',
  '.htm',
  '.css',
  '.js',
  '.cjs',
  '.mjs',
  '.json',
  '.py',
  '.yml',
  '.yaml',
  '.md',
  '.xml',
  '.svg',
  '.txt',
  '.ts',
  '.tsx',
  '.jsx',
  '.vue',
  '.sql',
  '.sh',
  '.toml',
  '.ini',
  '.conf',
  '.properties'
]);

const REFERENCE_EXTENSIONS = new Set([
  '.html',
  '.htm',
  '.css',
  '.js',
  '.cjs',
  '.mjs',
  '.json',
  '.py',
  '.yml',
  '.yaml',
  '.md',
  '.xml',
  '.svg',
  '.ts',
  '.tsx',
  '.jsx',
  '.vue'
]);

const JSON_EXTENSION = '.json';

const MAX_PATH_LENGTH = 4096;

const O_NOFOLLOW = fs.constants.O_NOFOLLOW || 0;

class AuditError extends Error {
  constructor(message, code = 'AUDIT_ERROR', options = {}) {
    super(
      message,
      options.cause ? { cause: options.cause } : undefined
    );

    this.name = 'AuditError';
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
    throw new AuditError(
      'Options must be a plain object.',
      'INVALID_OPTIONS'
    );
  }

  const result = {
    ...DEFAULTS,
    ...options
  };

  const limits = {
    maxFiles: 50_000,
    maxDepth: 100,
    maxFileBytes: 50 * 1024 * 1024,
    maxTotalBytes: 500 * 1024 * 1024,
    maxFindings: 10_000
  };

  for (const [key, maximum] of Object.entries(limits)) {
    if (
      !Number.isSafeInteger(result[key]) ||
      result[key] < 1 ||
      result[key] > maximum
    ) {
      throw new AuditError(
        `${key} must be between 1 and ${maximum}.`,
        'INVALID_OPTIONS'
      );
    }
  }

  if (result.maxFileBytes > result.maxTotalBytes) {
    throw new AuditError(
      'maxFileBytes cannot exceed maxTotalBytes.',
      'INVALID_OPTIONS'
    );
  }

  for (const key of [
    'includeHidden',
    'hashFiles',
    'checkReferences',
    'checkSecrets',
    'checkSyntax'
  ]) {
    if (typeof result[key] !== 'boolean') {
      throw new AuditError(
        `${key} must be a boolean.`,
        'INVALID_OPTIONS'
      );
    }
  }

  return Object.freeze(result);
}

function canonicalRoot(root) {
  if (typeof root !== 'string' || !root.trim()) {
    throw new AuditError(
      'A repository root is required.',
      'INVALID_ROOT'
    );
  }

  let resolved;

  try {
    resolved = fs.realpathSync.native(path.resolve(root));
  } catch (error) {
    throw new AuditError(
      'Repository root does not exist or cannot be accessed.',
      'INVALID_ROOT',
      { cause: error }
    );
  }

  let stat;

  try {
    stat = fs.statSync(resolved);
  } catch (error) {
    throw new AuditError(
      'Repository root cannot be inspected.',
      'INVALID_ROOT',
      { cause: error }
    );
  }

  if (!stat.isDirectory()) {
    throw new AuditError(
      'Repository root must be a directory.',
      'INVALID_ROOT'
    );
  }

  return resolved;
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

function safeRelativePath(root, target) {
  const relative = path.relative(root, target);

  if (!isInsideRoot(root, target)) {
    throw new AuditError(
      'Path escapes the repository root.',
      'PATH_ESCAPE'
    );
  }

  return relative.split(path.sep).join('/');
}

function normalizeRelativePath(relativePath) {
  if (
    typeof relativePath !== 'string' ||
    relativePath.length > MAX_PATH_LENGTH ||
    relativePath.includes('\0')
  ) {
    throw new AuditError(
      'Invalid repository-relative path.',
      'INVALID_PATH'
    );
  }

  const normalized = relativePath.replace(/\\/g, '/');

  if (
    normalized.startsWith('/') ||
    /^[A-Za-z]:/.test(normalized) ||
    normalized.split('/').some(
      (part) => part === '..' || part === '.'
    )
  ) {
    throw new AuditError(
      'Unsafe repository-relative path.',
      'PATH_ESCAPE'
    );
  }

  return normalized;
}

function isProtectedPath(relativePath) {
  const normalizedPath = normalizeRelativePath(relativePath);

  const segments = normalizedPath
    .split('/')
    .filter(Boolean);

  return segments.some((segment) => {
    const name = segment.toLowerCase();

    return (
      PROTECTED_SEGMENTS.has(name) ||
      name === '.env' ||
      name.startsWith('.env.') ||
      SECRET_FILENAME_PATTERN.test(segment)
    );
  });
}

function isExcludedDirectory(name) {
  return EXCLUDED_DIRECTORIES.has(name.toLowerCase());
}

function shouldSkipHidden(name, options) {
  return !options.includeHidden && name.startsWith('.');
}

function addFinding(findings, options, finding) {
  if (findings.length >= options.maxFindings) {
    return false;
  }

  const allowedSeverities = new Set([
    'critical',
    'high',
    'medium',
    'low',
    'info'
  ]);

  const severity = allowedSeverities.has(finding.severity)
    ? finding.severity
    : 'low';

  findings.push({
    id: String(finding.id || 'AUDIT_FINDING').slice(0, 120),
    severity,
    path: String(finding.path || '').slice(0, MAX_PATH_LENGTH),
    message: String(finding.message || 'Audit finding.').slice(0, 1000),
    ...(Number.isSafeInteger(finding.line) && finding.line > 0
      ? { line: finding.line }
      : {}),
    ...(finding.recommendation
      ? {
          recommendation: String(finding.recommendation).slice(0, 1000)
        }
      : {})
  });

  return true;
}

/**
 * Inventory only.
 *
 * Does not follow symbolic links.
 * Excludes protected paths and configured build/dependency directories.
 */
function walkRepository(root, options, findings) {
  const files = [];
  const visitedDirectories = new Set();

  let truncated = false;
  let directoryCount = 0;

  function walk(directory, depth) {
    if (truncated) return;

    if (depth > options.maxDepth) {
      addFinding(findings, options, {
        id: 'MAX_DEPTH_REACHED',
        severity: 'low',
        path: safeRelativePath(root, directory),
        message: 'Directory traversal stopped at the configured depth limit.'
      });

      return;
    }

    let realDirectory;

    try {
      realDirectory = fs.realpathSync.native(directory);
    } catch {
      addFinding(findings, options, {
        id: 'DIRECTORY_UNREADABLE',
        severity: 'low',
        path: safeRelativePath(root, directory),
        message: 'Directory could not be resolved or accessed.'
      });

      return;
    }

    if (!isInsideRoot(root, realDirectory)) {
      addFinding(findings, options, {
        id: 'DIRECTORY_SYMLINK_ESCAPE',
        severity: 'high',
        path: safeRelativePath(root, directory),
        message: 'Directory resolves outside the repository and was skipped.'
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
      addFinding(findings, options, {
        id: 'DIRECTORY_UNREADABLE',
        severity: 'low',
        path: safeRelativePath(root, directory),
        message: 'Directory could not be listed.'
      });

      return;
    }

    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      if (truncated) return;

      if (shouldSkipHidden(entry.name, options)) continue;

      const absolutePath = path.join(directory, entry.name);
      const relativePath = safeRelativePath(root, absolutePath);

      if (isProtectedPath(relativePath)) {
        if (SECRET_FILENAME_PATTERN.test(entry.name)) {
          addFinding(findings, options, {
            id: 'SENSITIVE_FILENAME',
            severity: 'medium',
            path: relativePath,
            message: 'A potentially sensitive filename exists; its contents were not inspected.',
            recommendation: 'Review access controls and ensure the file is excluded from version control.'
          });
        }

        continue;
      }

      let stat;

      try {
        stat = fs.lstatSync(absolutePath);
      } catch {
        addFinding(findings, options, {
          id: 'FILE_STAT_FAILED',
          severity: 'low',
          path: relativePath,
          message: 'File metadata could not be inspected.'
        });

        continue;
      }

      if (stat.isSymbolicLink()) {
        let realTarget;

        try {
          realTarget = fs.realpathSync.native(absolutePath);
        } catch {
          addFinding(findings, options, {
            id: 'BROKEN_SYMLINK',
            severity: 'low',
            path: relativePath,
            message: 'Symbolic link is broken or inaccessible.'
          });

          continue;
        }

        if (!isInsideRoot(root, realTarget)) {
          addFinding(findings, options, {
            id: 'SYMLINK_ESCAPE',
            severity: 'high',
            path: relativePath,
            message: 'Symbolic link points outside the repository and was not followed.',
            recommendation: 'Remove the link or point it to an approved repository location.'
          });
        } else {
          addFinding(findings, options, {
            id: 'SYMLINK_SKIPPED',
            severity: 'info',
            path: relativePath,
            message: 'Symbolic link was not followed during this audit.'
          });
        }

        continue;
      }

      if (stat.isDirectory()) {
        if (isExcludedDirectory(entry.name)) continue;

        walk(absolutePath, depth + 1);
        continue;
      }

      if (!stat.isFile()) continue;

      if (files.length >= options.maxFiles) {
        truncated = true;

        addFinding(findings, options, {
          id: 'MAX_FILES_REACHED',
          severity: 'medium',
          path: relativePath,
          message: 'Inventory stopped at the configured file limit.'
        });

        return;
      }

      files.push({
        path: relativePath,
        extension: path.extname(entry.name).toLowerCase(),
        size: stat.size,
        modifiedAt: stat.mtime.toISOString(),
        bytesRead: 0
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
 * Bounded content reader.
 *
 * Each file is read at most once and cached for the remaining audit passes.
 * The total byte budget counts actual file reads, not repeated inspections.
 */
function createContentReader(root, options, findings) {
  const cache = new Map();

  let totalBytesRead = 0;
  let budgetExceeded = false;

  function read(relativePath) {
    const safePath = normalizeRelativePath(relativePath);

    if (cache.has(safePath)) {
      return cache.get(safePath);
    }

    if (isProtectedPath(safePath)) {
      throw new AuditError(
        'Protected paths cannot be read.',
        'PROTECTED_PATH'
      );
    }

    const absolutePath = path.resolve(
      root,
      ...safePath.split('/')
    );

    if (!isInsideRoot(root, absolutePath)) {
      throw new AuditError(
        'File path escapes repository root.',
        'PATH_ESCAPE'
      );
    }

    let realPath;

    try {
      realPath = fs.realpathSync.native(absolutePath);
    } catch (error) {
      throw new AuditError(
        'File could not be resolved.',
        'FILE_UNAVAILABLE',
        { cause: error }
      );
    }

    if (!isInsideRoot(root, realPath)) {
      throw new AuditError(
        'Resolved file escapes repository root.',
        'PATH_ESCAPE'
      );
    }

    let descriptor;

    try {
      descriptor = fs.openSync(
        absolutePath,
        fs.constants.O_RDONLY | O_NOFOLLOW
      );

      const stat = fs.fstatSync(descriptor);

      if (!stat.isFile()) {
        throw new AuditError(
          'Target is not a regular file.',
          'INVALID_FILE_TYPE'
        );
      }

      if (stat.size > options.maxFileBytes) {
        throw new AuditError(
          'File exceeds the configured size limit.',
          'FILE_TOO_LARGE'
        );
      }

      if (stat.size > options.maxTotalBytes - totalBytesRead) {
        budgetExceeded = true;

        addFinding(findings, options, {
          id: 'MAX_TOTAL_BYTES_REACHED',
          severity: 'medium',
          path: safePath,
          message: 'Content inspection stopped at the configured total-byte limit.'
        });

        throw new AuditError(
          'Total content inspection limit reached.',
          'TOTAL_BYTES_LIMIT'
        );
      }

      const chunks = [];
      let position = 0;
      let bytesRead = 0;

      const chunk = Buffer.allocUnsafe(
        Math.min(64 * 1024, Math.max(1, stat.size))
      );

      while (true) {
        const count = fs.readSync(
          descriptor,
          chunk,
          0,
          chunk.length,
          position
        );

        if (count === 0) break;

        bytesRead += count;
        position += count;

        if (
          bytesRead > options.maxFileBytes ||
          bytesRead > options.maxTotalBytes - totalBytesRead
        ) {
          budgetExceeded = true;

          throw new AuditError(
            'Content inspection limit reached while reading.',
            'TOTAL_BYTES_LIMIT'
          );
        }

        chunks.push(Buffer.from(chunk.subarray(0, count)));
      }

      const buffer = Buffer.concat(chunks);

      totalBytesRead += buffer.length;

      const result = buffer.includes(0)
        ? null
        : buffer.toString('utf8');

      cache.set(safePath, result);

      const record = filesByPath.get(safePath);

      if (record) {
        record.bytesRead = buffer.length;
      }

      return result;
    } catch (error) {
      if (
        error instanceof AuditError
      ) {
        throw error;
      }

      throw new AuditError(
        'File content could not be safely read.',
        'FILE_READ_FAILED',
        { cause: error }
      );
    } finally {
      if (descriptor !== undefined) {
        try {
          fs.closeSync(descriptor);
        } catch {
          // Nothing else to do during descriptor cleanup.
        }
      }
    }
  }

  // File metadata lookup is internal to this reader.
  const filesByPath = new Map();

  return {
    read,
    registerFiles(files) {
      for (const file of files) {
        filesByPath.set(file.path, file);
      }
    },
    getBytesRead() {
      return totalBytesRead;
    },
    isBudgetExceeded() {
      return budgetExceeded;
    }
  };
}

function inspectConfiguration(root, files, reader, options, findings) {
  const names = new Set(
    files.map((file) => file.path)
  );

  for (const name of ['package.json', 'README.md']) {
    if (!names.has(name)) {
      addFinding(findings, options, {
        id: 'EXPECTED_FILE_MISSING',
        severity: 'low',
        path: name,
        message: `Expected repository file "${name}" was not found at the root.`,
        recommendation: 'Add the file if it is required by the project.'
      });
    }
  }

  if (!names.has('package.json')) return;

  let content;

  try {
    content = reader.read('package.json');
  } catch {
    return;
  }

  if (content === null) return;

  let packageJson;

  try {
    packageJson = JSON.parse(content);
  } catch {
    addFinding(findings, options, {
      id: 'PACKAGE_JSON_INVALID',
      severity: 'high',
      path: 'package.json',
      message: 'package.json could not be parsed as valid JSON.'
    });

    return;
  }

  if (
    !packageJson.scripts ||
    !isPlainObject(packageJson.scripts)
  ) {
    addFinding(findings, options, {
      id: 'PACKAGE_SCRIPTS_MISSING',
      severity: 'info',
      path: 'package.json',
      message: 'No scripts object was found in package.json.'
    });
  }

  if (
    !packageJson.engines ||
    typeof packageJson.engines.node !== 'string'
  ) {
    addFinding(findings, options, {
      id: 'NODE_ENGINE_UNDECLARED',
      severity: 'low',
      path: 'package.json',
      message: 'Node.js engine compatibility is not declared.',
      recommendation: 'Declare the supported Node.js version in package.json.'
    });
  }
}

function inspectSyntax(files, reader, options, findings) {
  if (!options.checkSyntax) return;

  for (const file of files) {
    if (findings.length >= options.maxFindings) return;

    if (file.extension !== JSON_EXTENSION) continue;

    let content;

    try {
      content = reader.read(file.path);
    } catch {
      continue;
    }

    if (content === null) continue;

    try {
      JSON.parse(content);
    } catch {
      addFinding(findings, options, {
        id: 'INVALID_JSON',
        severity: 'high',
        path: file.path,
        message: 'JSON syntax validation failed.',
        recommendation: 'Correct the JSON syntax and validate against the relevant schema.'
      });
    }
  }
}

function inspectSecrets(files, reader, options, findings) {
  if (!options.checkSecrets) return;

  for (const file of files) {
    if (findings.length >= options.maxFindings) return;

    if (isProtectedPath(file.path)) continue;

    const baseName = path.posix.basename(file.path);

    if (SECRET_FILENAME_PATTERN.test(baseName)) {
      addFinding(findings, options, {
        id: 'SENSITIVE_FILENAME',
        severity: 'medium',
        path: file.path,
        message: 'Potentially sensitive filename detected; contents were not inspected.',
        recommendation: 'Review its access permissions and version-control exclusions.'
      });

      continue;
    }

    if (!TEXT_EXTENSIONS.has(file.extension)) continue;

    let content;

    try {
      content = reader.read(file.path);
    } catch {
      continue;
    }

    if (content === null) continue;

    const lines = content.split(/\r?\n/);

    for (let index = 0; index < lines.length; index += 1) {
      for (const rule of SECRET_CONTENT_PATTERNS) {
        if (!rule.pattern.test(lines[index])) continue;

        addFinding(findings, options, {
          id: `POSSIBLE_SECRET_${rule.id.toUpperCase().replace(/-/g, '_')}`,
          severity: rule.severity,
          path: file.path,
          line: index + 1,
          message: `Potential secret pattern detected (${rule.id}); matched content was not recorded.`,
          recommendation: 'Verify the finding, remove exposed credentials, rotate real credentials, and use environment variables or a secret manager.'
        });
      }
    }
  }
}

/**
 * Basic static relative-reference checks.
 *
 * This is intentionally heuristic. It does not parse every language or
 * resolve package aliases, bundler aliases, dynamic imports, or URL routing.
 */
function inspectReferences(files, reader, options, findings) {
  if (!options.checkReferences) return;

  const knownPaths = new Set(
    files.map((file) => file.path)
  );

  const referencePattern =
    /(?:require\s*\(\s*|from\s+|import\s*\(\s*|src\s*=\s*["']|href\s*=\s*["'])(\.{1,2}\/[^"'()\s]+|\/assets\/[^"'()\s]+)/g;

  for (const file of files) {
    if (findings.length >= options.maxFindings) return;

    if (!REFERENCE_EXTENSIONS.has(file.extension)) continue;

    let content;

    try {
      content = reader.read(file.path);
    } catch {
      continue;
    }

    if (content === null) continue;

    referencePattern.lastIndex = 0;

    for (const match of content.matchAll(referencePattern)) {
      const reference = match[1].split(/[?#]/, 1)[0];

      if (!reference) continue;

      if (reference.startsWith('/assets/')) {
        if (!knownPaths.has(reference.slice(1))) {
          addFinding(findings, options, {
            id: 'POSSIBLE_MISSING_ASSET',
            severity: 'low',
            path: file.path,
            message: 'An absolute /assets reference could not be matched to an inventoried file.',
            recommendation: 'Verify the asset path and deployment base URL.'
          });
        }

        continue;
      }

      const base = path.posix.dirname(file.path);

      const resolved = path.posix.normalize(
        path.posix.join(base, reference)
      );

      if (
        resolved === '..' ||
        resolved.startsWith('../') ||
        path.posix.isAbsolute(resolved)
      ) {
        addFinding(findings, options, {
          id: 'REFERENCE_OUTSIDE_ROOT',
          severity: 'medium',
          path: file.path,
          message: 'A relative reference appears to escape the repository root.',
          recommendation: 'Verify the reference and keep repository dependencies within the approved root.'
        });

        continue;
      }

      const candidates = [
        resolved,
        `${resolved}.js`,
        `${resolved}.cjs`,
        `${resolved}.mjs`,
        `${resolved}.json`,
        `${resolved}.css`,
        `${resolved}.html`,
        `${resolved}.py`,
        path.posix.join(resolved, 'index.js'),
        path.posix.join(resolved, 'index.json')
      ];

      if (!candidates.some((candidate) => knownPaths.has(candidate))) {
        addFinding(findings, options, {
          id: 'POSSIBLE_MISSING_REFERENCE',
          severity: 'low',
          path: file.path,
          message: 'A relative file reference could not be matched to the repository inventory.',
          recommendation: 'Verify that the referenced file exists and is included in the repository.'
        });
      }
    }
  }
}

function calculateFileHash(content) {
  return crypto
    .createHash('sha256')
    .update(content)
    .digest('hex');
}

function addFileHashes(files, reader, options, findings) {
  if (!options.hashFiles) return;

  for (const file of files) {
    if (findings.length >= options.maxFindings) return;

    let content;

    try {
      content = reader.read(file.path);
    } catch {
      continue;
    }

    if (content === null) continue;

    file.sha256 = calculateFileHash(
      Buffer.from(content, 'utf8')
    );
  }
}

function severityCounts(findings) {
  const counts = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
    info: 0
  };

  for (const finding of findings) {
    if (Object.hasOwn(counts, finding.severity)) {
      counts[finding.severity] += 1;
    }
  }

  return counts;
}

function auditRepository(rootPath, inputOptions = {}) {
  const options = validateOptions(inputOptions);
  const root = canonicalRoot(rootPath);
  const findings = [];

  const inventory = walkRepository(
    root,
    options,
    findings
  );

  const reader = createContentReader(
    root,
    options,
    findings
  );

  reader.registerFiles(inventory.files);

  inspectConfiguration(
    root,
    inventory.files,
    reader,
    options,
    findings
  );

  inspectSyntax(
    inventory.files,
    reader,
    options,
    findings
  );

  inspectSecrets(
    inventory.files,
    reader,
    options,
    findings
  );

  inspectReferences(
    inventory.files,
    reader,
    options,
    findings
  );

  addFileHashes(
    inventory.files,
    reader,
    options,
    findings
  );

  findings.sort((a, b) => {
    const severityOrder = {
      critical: 0,
      high: 1,
      medium: 2,
      low: 3,
      info: 4
    };

    return (
      (severityOrder[a.severity] ?? 5) -
        (severityOrder[b.severity] ?? 5) ||
      a.path.localeCompare(b.path) ||
      a.id.localeCompare(b.id)
    );
  });

  const bytesRead = reader.getBytesRead();

  return {
    version: AUDIT_VERSION,
    generatedAt: new Date().toISOString(),
    root,
    mode: 'read-only',

    checks: {
      inventory: true,
      protectedPaths: true,
      symbolicLinks: true,
      secrets: options.checkSecrets,
      references: options.checkReferences,
      jsonSyntax: options.checkSyntax,
      javascriptSyntax: false,
      pythonSyntax: false,
      hashes: options.hashFiles
    },

    summary: {
      filesInventoried: inventory.files.length,
      directoriesVisited: inventory.directoryCount,
      contentBytesRead: bytesRead,
      contentBudget: options.maxTotalBytes,
      inventoryTruncated: inventory.truncated,
      contentBudgetExceeded: reader.isBudgetExceeded(),
      findings: findings.length,
      findingsTruncated: findings.length >= options.maxFindings,
      bySeverity: severityCounts(findings)
    },

    findings,
    files: inventory.files
  };
}

function formatAuditReport(report) {
  if (
    !report ||
    typeof report !== 'object' ||
    !report.summary ||
    !Array.isArray(report.findings)
  ) {
    throw new AuditError(
      'A valid audit report is required.',
      'INVALID_REPORT'
    );
  }

  const severity = report.summary.bySeverity;

  const lines = [
    `MedOrbits Repository Audit v${report.version}`,
    `Generated: ${report.generatedAt}`,
    `Root: ${report.root}`,
    `Mode: ${report.mode}`,
    '',
    'Summary',
    `  Files inventoried: ${report.summary.filesInventoried}`,
    `  Directories visited: ${report.summary.directoriesVisited}`,
    `  Content bytes read: ${report.summary.contentBytesRead}`,
    `  Findings: ${report.summary.findings}`,
    `  Critical: ${severity.critical}`,
    `  High: ${severity.high}`,
    `  Medium: ${severity.medium}`,
    `  Low: ${severity.low}`,
    `  Info: ${severity.info}`,
    '',
    'Validation coverage',
    `  JSON syntax: ${report.checks.jsonSyntax ? 'enabled' : 'disabled'}`,
    `  JavaScript syntax: ${report.checks.javascriptSyntax ? 'enabled' : 'not implemented'}`,
    `  Python syntax: ${report.checks.pythonSyntax ? 'enabled' : 'not implemented'}`,
    '',
    'Findings'
  ];

  if (report.findings.length === 0) {
    lines.push('  No findings detected by the enabled checks.');
  } else {
    for (const finding of report.findings) {
      const location = finding.line
        ? `${finding.path}:${finding.line}`
        : finding.path;

      lines.push(
        `  [${finding.severity.toUpperCase()}] ${finding.id} ${location}`,
        `    ${finding.message}`
      );

      if (finding.recommendation) {
        lines.push(
          `    Recommendation: ${finding.recommendation}`
        );
      }
    }
  }

  return lines.join('\n');
}

function readOptionValue(args, index, optionName) {
  const value = args[index + 1];

  if (
    typeof value !== 'string' ||
    !value.trim() ||
    value.startsWith('--')
  ) {
    throw new AuditError(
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
    throw new AuditError(
      'Arguments must be an array of strings.',
      'INVALID_ARGUMENTS'
    );
  }

  const options = {};
  let root =
    process.env.MEDORBITS_REPO_ROOT ||
    process.cwd();

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];

    if (arg === '--root') {
      root = readOptionValue(args, index++, '--root');
    } else if (arg === '--max-files') {
      options.maxFiles = Number(
        readOptionValue(args, index++, '--max-files')
      );
    } else if (arg === '--max-depth') {
      options.maxDepth = Number(
        readOptionValue(args, index++, '--max-depth')
      );
    } else if (arg === '--max-file-bytes') {
      options.maxFileBytes = Number(
        readOptionValue(args, index++, '--max-file-bytes')
      );
    } else if (arg === '--max-total-bytes') {
      options.maxTotalBytes = Number(
        readOptionValue(args, index++, '--max-total-bytes')
      );
    } else if (arg === '--max-findings') {
      options.maxFindings = Number(
        readOptionValue(args, index++, '--max-findings')
      );
    } else if (arg === '--hash') {
      options.hashFiles = true;
    } else if (arg === '--include-hidden') {
      options.includeHidden = true;
    } else if (arg === '--no-secrets') {
      options.checkSecrets = false;
    } else if (arg === '--no-references') {
      options.checkReferences = false;
    } else if (arg === '--no-syntax') {
      options.checkSyntax = false;
    } else if (arg === '--json') {
      options.output = 'json';
    } else if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else {
      throw new AuditError(
        `Unknown argument: ${arg}`,
        'INVALID_ARGUMENTS'
      );
    }
  }

  // Validate numeric and boolean settings before returning.
  const validationOptions = { ...options };
  delete validationOptions.output;
  delete validationOptions.help;

  validateOptions(validationOptions);

  return {
    root,
    options
  };
}

function printHelp() {
  return [
    'Usage: node local-agent/src/commands/audit.js [options]',
    '',
    'Options:',
    '  --root <path>            Repository root',
    '  --max-files <n>          Maximum inventory files',
    '  --max-depth <n>          Maximum directory depth',
    '  --max-file-bytes <n>     Maximum individual file size',
    '  --max-total-bytes <n>    Maximum cumulative content read',
    '  --max-findings <n>       Maximum findings',
    '  --hash                   Include SHA-256 hashes',
    '  --include-hidden         Include hidden paths except protected paths',
    '  --no-secrets             Disable content-based secret checks',
    '  --no-references          Disable reference checks',
    '  --no-syntax              Disable JSON syntax checks',
    '  --json                   Print machine-readable JSON',
    '  --help, -h               Show this help',
    '',
    'Default root: MEDORBITS_REPO_ROOT or current working directory',
    '',
    'The audit is read-only and does not execute repository code.',
    'JavaScript and Python syntax checks are not implemented in this version.'
  ].join('\n');
}

function runAuditCommand(args = [], dependencies = {}) {
  const logger = dependencies.logger || console;

  if (
    !logger ||
    typeof logger.log !== 'function'
  ) {
    throw new AuditError(
      'A logger with a log() method is required.',
      'INVALID_LOGGER'
    );
  }

  const parsed = parseArguments(args);

  if (parsed.options.help) {
    logger.log(printHelp());

    return {
      exitCode: 0,
      help: true
    };
  }

  const auditOptions = { ...parsed.options };

  delete auditOptions.output;
  delete auditOptions.help;

  const report = auditRepository(
    parsed.root,
    auditOptions
  );

  if (parsed.options.output === 'json') {
    logger.log(JSON.stringify(report, null, 2));
  } else {
    logger.log(formatAuditReport(report));
  }

  const severity = report.summary.bySeverity;

  return {
    exitCode:
      severity.critical > 0 ||
      severity.high > 0
        ? 1
        : 0,
    report
  };
}

if (require.main === module) {
  try {
    const result = runAuditCommand(
      process.argv.slice(2)
    );

    process.exitCode = result.exitCode;
  } catch (error) {
    console.error(
      `[audit] ${error.code || 'ERROR'}: ${error.message}`
    );

    process.exitCode = 2;
  }
}

module.exports = {
  AUDIT_VERSION,
  AuditError,
  DEFAULTS,
  EXCLUDED_DIRECTORIES,
  PROTECTED_SEGMENTS,
  SECRET_CONTENT_PATTERNS,

  auditRepository,
  formatAuditReport,
  isInsideRoot,
  isProtectedPath,
  normalizeRelativePath,
  parseArguments,
  printHelp,
  runAuditCommand,
  validateOptions
};
