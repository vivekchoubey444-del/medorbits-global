
'use strict';

/**
 * MedOrbits Local Agent
 * File: /local-agent/scripts/check-javascript.js
 * Version: 1.2.0
 *
 * Purpose:
 *   Recursively discover JavaScript files and validate their syntax
 *   using the current Node.js executable.
 *
 * Runtime: Node.js 20+
 *
 * Usage:
 *   node local-agent/scripts/check-javascript.js
 *
 * Optional:
 *   node local-agent/scripts/check-javascript.js --root .
 *   node local-agent/scripts/check-javascript.js --max-files 5000
 *   node local-agent/scripts/check-javascript.js --timeout 20000
 *   node local-agent/scripts/check-javascript.js --json
 */

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const VERSION = '1.2.0';

const DEFAULTS = Object.freeze({
  root: path.resolve(__dirname, '..'),
  maxFiles: 10000,
  maxDepth: 30,
  timeoutMs: 15000,
  maxOutputBytes: 1024 * 1024,
  maxBufferBytes: 2 * 1024 * 1024
});

const EXCLUDED_DIRECTORIES = new Set([
  '.git',
  '.svn',
  '.hg',
  'node_modules',
  'coverage',
  'dist',
  'build',
  '.next',
  '.nuxt',
  '.cache',
  '.turbo',
  '.venv',
  'venv',
  '__pycache__'
]);

const EXTENSIONS = new Set([
  '.js',
  '.cjs',
  '.mjs'
]);

class SyntaxCheckError extends Error {
  constructor(message, code = 'SYNTAX_CHECK_ERROR', options = {}) {
    super(message, options);
    this.name = 'SyntaxCheckError';
    this.code = code;
  }
}

function isInsideRoot(root, candidate) {
  const relative = path.relative(root, candidate);

  return (
    relative === '' ||
    (
      relative !== '..' &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative)
    )
  );
}

function parseArguments(argv) {
  const options = {
    ...DEFAULTS,
    json: false
  };

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];

    if (argument === '--help' || argument === '-h') {
      options.help = true;
      continue;
    }

    if (argument === '--json') {
      options.json = true;
      continue;
    }

    const optionMap = {
      '--root': 'root',
      '--max-files': 'maxFiles',
      '--max-depth': 'maxDepth',
      '--timeout': 'timeoutMs'
    };

    const key = optionMap[argument];

    if (!key) {
      throw new SyntaxCheckError(
        `Unknown argument: ${argument}`,
        'INVALID_ARGUMENT'
      );
    }

    const value = argv[index + 1];

    if (!value || value.startsWith('--')) {
      throw new SyntaxCheckError(
        `Missing value for ${argument}.`,
        'INVALID_ARGUMENT'
      );
    }

    index += 1;

    if (key === 'root') {
      options.root = path.resolve(value);
    } else {
      const number = Number(value);

      if (!Number.isSafeInteger(number) || number <= 0) {
        throw new SyntaxCheckError(
          `Invalid numeric value for ${argument}.`,
          'INVALID_ARGUMENT'
        );
      }

      options[key] = number;
    }
  }

  if (options.maxFiles > 100000) {
    throw new SyntaxCheckError(
      '--max-files cannot exceed 100000.',
      'INVALID_ARGUMENT'
    );
  }

  if (options.maxDepth > 100) {
    throw new SyntaxCheckError(
      '--max-depth cannot exceed 100.',
      'INVALID_ARGUMENT'
    );
  }

  if (options.timeoutMs > 300000) {
    throw new SyntaxCheckError(
      '--timeout cannot exceed 300000 milliseconds.',
      'INVALID_ARGUMENT'
    );
  }

  return options;
}

function validateRoot(requestedRoot) {
  let realRoot;

  try {
    realRoot = fs.realpathSync(requestedRoot);
  } catch (error) {
    throw new SyntaxCheckError(
      'Repository root does not exist or cannot be accessed.',
      'INVALID_ROOT',
      { cause: error }
    );
  }

  let stat;

  try {
    stat = fs.statSync(realRoot);
  } catch (error) {
    throw new SyntaxCheckError(
      'Unable to inspect repository root.',
      'INVALID_ROOT',
      { cause: error }
    );
  }

  if (!stat.isDirectory()) {
    throw new SyntaxCheckError(
      'Repository root must be a directory.',
      'INVALID_ROOT'
    );
  }

  return realRoot;
}

function isExcluded(entryName, includeHidden = false) {
  if (EXCLUDED_DIRECTORIES.has(entryName)) {
    return true;
  }

  if (!includeHidden && entryName.startsWith('.')) {
    return true;
  }

  return false;
}

function discoverJavaScriptFiles(options = {}) {
  const root = validateRoot(options.root || DEFAULTS.root);
  const maxFiles = options.maxFiles || DEFAULTS.maxFiles;
  const maxDepth = options.maxDepth || DEFAULTS.maxDepth;
  const includeHidden = options.includeHidden === true;

  const files = [];
  const errors = [];

  const pending = [{
    directory: root,
    depth: 0
  }];

  while (pending.length > 0) {
    const current = pending.pop();

    let entries;

    try {
      entries = fs.readdirSync(current.directory, {
        withFileTypes: true
      });
    } catch (error) {
      errors.push({
        path: path.relative(root, current.directory),
        code: error.code || 'DIRECTORY_READ_ERROR',
        message: 'Unable to read directory.'
      });

      continue;
    }

    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      const absolutePath = path.join(
        current.directory,
        entry.name
      );

      if (entry.isSymbolicLink()) {
        continue;
      }

      if (entry.isDirectory()) {
        if (isExcluded(entry.name, includeHidden)) {
          continue;
        }

        if (current.depth >= maxDepth) {
          errors.push({
            path: path.relative(root, absolutePath),
            code: 'MAX_DEPTH_REACHED',
            message: 'Directory depth limit reached.'
          });

          continue;
        }

        pending.push({
          directory: absolutePath,
          depth: current.depth + 1
        });

        continue;
      }

      if (!entry.isFile()) {
        continue;
      }

      if (!EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
        continue;
      }

      if (!isInsideRoot(root, absolutePath)) {
        errors.push({
          path: entry.name,
          code: 'PATH_OUTSIDE_ROOT',
          message: 'Discovered path is outside the repository root.'
        });

        continue;
      }

      if (files.length >= maxFiles) {
        errors.push({
          path: path.relative(root, absolutePath),
          code: 'MAX_FILES_REACHED',
          message: 'Maximum JavaScript file count reached.'
        });

        return {
          root,
          files,
          errors,
          truncated: true
        };
      }

      files.push(absolutePath);
    }
  }

  files.sort((a, b) => {
    return path.relative(root, a).localeCompare(
      path.relative(root, b)
    );
  });

  return {
    root,
    files,
    errors,
    truncated: false
  };
}

function checkFileSyntax(filePath, options = {}) {
  const timeoutMs = options.timeoutMs || DEFAULTS.timeoutMs;

  const result = spawnSync(
    process.execPath,
    ['--check', filePath],
    {
      cwd: options.root,
      encoding: 'utf8',
      timeout: timeoutMs,
      maxBuffer: DEFAULTS.maxBufferBytes,
      windowsHide: true,
      shell: false,
      env: {
        PATH: process.env.PATH || '',
        SYSTEMROOT: process.env.SYSTEMROOT || '',
        WINDIR: process.env.WINDIR || ''
      }
    }
  );

  if (result.error) {
    const timedOut = result.error.code === 'ETIMEDOUT';

    return {
      valid: false,
      code: timedOut ? 'SYNTAX_CHECK_TIMEOUT' : 'SYNTAX_CHECK_ERROR',
      message: timedOut
        ? `Syntax check exceeded ${timeoutMs} milliseconds.`
        : result.error.message
    };
  }

  if (result.status !== 0) {
    const output = [
      result.stderr,
      result.stdout
    ]
      .filter(Boolean)
      .join('\n')
      .trim();

    return {
      valid: false,
      code: 'SYNTAX_ERROR',
      message: output || `Node.js exited with status ${result.status}.`
    };
  }

  return {
    valid: true,
    code: null,
    message: null
  };
}

function runSyntaxCheck(options = {}) {
  const discovery = discoverJavaScriptFiles(options);
  const failures = [];
  const checked = [];

  for (const file of discovery.files) {
    const result = checkFileSyntax(file, {
      root: discovery.root,
      timeoutMs: options.timeoutMs
    });

    const relativePath = path.relative(discovery.root, file);

    const record = {
      file: relativePath,
      valid: result.valid,
      code: result.code
    };

    checked.push(record);

    if (!result.valid) {
      failures.push({
        ...record,
        message: result.message
      });
    }
  }

  return {
    version: VERSION,
    status:
      failures.length === 0 &&
      discovery.errors.length === 0
        ? 'passed'
        : 'failed',
    root: discovery.root,
    totalFiles: discovery.files.length,
    checkedFiles: checked.length,
    passedFiles: checked.length - failures.length,
    failedFiles: failures.length,
    discoveryErrors: discovery.errors,
    failures,
    truncated: discovery.truncated
  };
}

function printHelp() {
  process.stdout.write([
    'MedOrbits JavaScript Syntax Checker',
    '',
    'Usage:',
    '  node local-agent/scripts/check-javascript.js [options]',
    '',
    'Options:',
    '  --root PATH       Repository root',
    '  --max-files N     Maximum files to inspect',
    '  --max-depth N     Maximum directory depth',
    '  --timeout N       Per-file timeout in milliseconds',
    '  --json            Print machine-readable JSON',
    '  --help            Display this help',
    ''
  ].join('\n'));
}

function main(argv = process.argv.slice(2)) {
  let options;

  try {
    options = parseArguments(argv);

    if (options.help) {
      printHelp();
      return 0;
    }

    const report = runSyntaxCheck(options);

    if (options.json) {
      process.stdout.write(
        `${JSON.stringify(report, null, 2)}\n`
      );
    } else {
      if (report.failures.length > 0) {
        console.error(
          `JavaScript syntax failures (${report.failedFiles}/${report.totalFiles} files):`
        );

        for (const failure of report.failures) {
          console.error(
            `\n${failure.file}\n${failure.message}`
          );
        }
      }

      for (const error of report.discoveryErrors) {
        console.error(
          `\nDiscovery issue: ${error.path || '.'}\n${error.message}`
        );
      }

      if (report.status === 'passed') {
        console.log(
          `JavaScript syntax passed: ${report.checkedFiles} files checked.`
        );
      } else {
        console.error(
          `JavaScript syntax check failed: ${report.failedFiles} syntax failures, ${report.discoveryErrors.length} discovery issues.`
        );
      }
    }

    return report.status === 'passed' ? 0 : 1;
  } catch (error) {
    const output = {
      status: 'failed',
      error: {
        code: error.code || 'CHECKER_ERROR',
        message: error.message
      }
    };

    if (options?.json) {
      process.stderr.write(`${JSON.stringify(output, null, 2)}\n`);
    } else {
      console.error(`JavaScript checker failed: ${error.message}`);
    }

    return 2;
  }
}

if (require.main === module) {
  process.exitCode = main();
}

module.exports = {
  VERSION,
  DEFAULTS,
  EXCLUDED_DIRECTORIES,
  EXTENSIONS,
  SyntaxCheckError,
  isInsideRoot,
  parseArguments,
  validateRoot,
  isExcluded,
  discoverJavaScriptFiles,
  checkFileSyntax,
  runSyntaxCheck,
  printHelp,
  main
};
