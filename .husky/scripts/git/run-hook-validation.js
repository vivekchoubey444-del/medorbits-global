/* =============================================================================
 * MEDORBITS GLOBAL
 * File: /.husky/scripts/git/run-hook-validation.js
 * Version: 1.0.0
 *
 * Purpose:
 *   Central validation engine for Git pre-commit and pre-push hooks.
 *
 * Runtime:
 *   Node.js >= 22
 *
 * Supported stages:
 *   - pre-commit
 *   - pre-push
 *
 * Pre-commit:
 *   - Validate staged files, not unstaged working-tree versions.
 *   - Validate staged JSON and JavaScript.
 *   - Validate Python syntax when Python is available.
 *   - Detect conflict markers and common exposed secrets.
 *   - Check staged whitespace errors.
 *
 * Pre-push:
 *   - Read Git ref updates from standard input.
 *   - Validate pushed commit references.
 *   - Run available npm lint, test and build scripts.
 *
 * Security:
 *   - No shell interpolation.
 *   - No external network requests.
 *   - No automatic Git modifications.
 *   - No credential values in diagnostic output.
 * ============================================================================= */

import {
  execFileSync,
  spawnSync
} from 'node:child_process';

import {
  existsSync,
  readFileSync
} from 'node:fs';

import path from 'node:path';


/* =============================================================================
 * 01. CONSTANTS
 * ============================================================================= */

const VERSION = '1.0.0';

const COMMAND_TIMEOUT = 120000;

const MAX_BUFFER = 10 * 1024 * 1024;

const MAX_FILE_BYTES = 5 * 1024 * 1024;

const MAX_STDIN_BYTES = 5 * 1024 * 1024;

const EXIT_CODES = Object.freeze({
  SUCCESS: 0,
  VALIDATION_ERROR: 1,
  EXECUTION_ERROR: 2
});

const STAGES = new Set([
  'pre-commit',
  'pre-push'
]);

const CONFIG_ARGUMENTS = Object.freeze([
  'hooks-config',
  'validation-config',
  'security-config'
]);

const SOURCE_EXTENSIONS = new Set([
  '.js',
  '.mjs',
  '.cjs'
]);

const PYTHON_EXTENSIONS = new Set([
  '.py'
]);

const JSON_EXTENSIONS = new Set([
  '.json',
  '.jsonc'
]);

const TEXT_EXTENSIONS = new Set([
  '.js',
  '.mjs',
  '.cjs',
  '.ts',
  '.tsx',
  '.jsx',
  '.py',
  '.json',
  '.jsonc',
  '.yml',
  '.yaml',
  '.md',
  '.html',
  '.css',
  '.scss',
  '.sh',
  '.sql',
  '.env',
  '.txt',
  '.xml',
  '.toml',
  '.ini',
  '.conf',
  '.config'
]);

const SECRET_PATTERNS = [
  {
    name: 'Private key block',
    pattern: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/
  },
  {
    name: 'AWS access key identifier',
    pattern: /\bAKIA[0-9A-Z]{16}\b/
  },
  {
    name: 'Generic credential assignment',
    pattern: /^\s*(?:API_KEY|SECRET_KEY|ACCESS_TOKEN|AUTH_TOKEN|CLIENT_SECRET|DATABASE_PASSWORD)\s*=\s*["']?[^"'#\s]{8,}/im
  },
  {
    name: 'Credential URL',
    pattern: /\b(?:postgres|postgresql|mysql|mongodb(?:\+srv)?):\/\/[^:\s/]+:[^@\s/]+@/i
  }
];

const CONFLICT_MARKER_PATTERN =
  /^(?:<{7}|={7}|>{7})(?:\s|$)/m;


/* =============================================================================
 * 02. OUTPUT HELPERS
 * ============================================================================= */

function log(message) {
  process.stdout.write(`[MEDORBITS] ${message}\n`);
}

function warn(message) {
  process.stderr.write(`[MEDORBITS WARNING] ${message}\n`);
}

function error(message) {
  process.stderr.write(`[MEDORBITS ERROR] ${message}\n`);
}

function fail(message, code = EXIT_CODES.VALIDATION_ERROR) {
  error(message);
  process.exitCode = code;
}


/* =============================================================================
 * 03. ARGUMENT PARSER
 * ============================================================================= */

function parseArguments(argv) {
  const args = {};

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];

    if (!argument.startsWith('--')) {
      continue;
    }

    const key = argument.slice(2);
    const value = argv[index + 1];

    if (!value || value.startsWith('--')) {
      throw new Error(`Missing value for argument: ${argument}`);
    }

    args[key] = value;
    index += 1;
  }

  return args;
}


/* =============================================================================
 * 04. SAFE PROCESS EXECUTION
 * ============================================================================= */

function runCommand(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: options.cwd,
    encoding: 'utf8',
    input: options.input,
    timeout: options.timeout ?? COMMAND_TIMEOUT,
    maxBuffer: options.maxBuffer ?? MAX_BUFFER,
    windowsHide: true,
    shell: false,
    env: options.env ?? process.env
  });

  if (result.error) {
    throw new Error(
      `${command} execution failed: ${result.error.message}`
    );
  }

  return {
    status: result.status,
    stdout: result.stdout || '',
    stderr: result.stderr || ''
  };
}

function runGit(repositoryRoot, args, options = {}) {
  const result = runCommand('git', args, {
    cwd: repositoryRoot,
    input: options.input,
    timeout: options.timeout
  });

  if (result.status !== 0) {
    throw new Error(`Git command failed: ${args[0]}`);
  }

  return result.stdout.trim();
}


/* =============================================================================
 * 05. REPOSITORY DISCOVERY
 * ============================================================================= */

function resolveRepositoryRoot() {
  const result = runCommand('git', [
    'rev-parse',
    '--show-toplevel'
  ]);

  if (result.status !== 0 || !result.stdout.trim()) {
    throw new Error('Unable to locate the Git repository root.');
  }

  return result.stdout.trim();
}


/* =============================================================================
 * 06. CONFIGURATION VALIDATION
 * ============================================================================= */

function resolveConfigPath(repositoryRoot, configuredPath) {
  if (!configuredPath) {
    return null;
  }

  const absolutePath = path.resolve(repositoryRoot, configuredPath);
  const relativePath = path.relative(repositoryRoot, absolutePath);

  if (
    relativePath === '..' ||
    relativePath.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relativePath)
  ) {
    throw new Error('Configuration path must remain inside the repository.');
  }

  return absolutePath;
}

function validateJsonFile(filePath, label) {
  if (!filePath) {
    return;
  }

  if (!existsSync(filePath)) {
    throw new Error(`${label} configuration file is missing.`);
  }

  try {
    JSON.parse(readFileSync(filePath, 'utf8'));
  } catch {
    throw new Error(`${label} configuration contains invalid JSON.`);
  }

  log(`${label} configuration: valid`);
}

function validateConfigurations(repositoryRoot, args) {
  for (const key of CONFIG_ARGUMENTS) {
    const filePath = resolveConfigPath(repositoryRoot, args[key]);

    if (filePath) {
      validateJsonFile(
        filePath,
        key.replace(/-config$/, '')
      );
    }
  }
}


/* =============================================================================
 * 07. STAGED FILE DISCOVERY
 * ============================================================================= */

function getStagedFileNames(repositoryRoot) {
  const output = runGit(repositoryRoot, [
    'diff',
    '--cached',
    '--name-only',
    '--diff-filter=ACMR',
    '-z'
  ]);

  return output
    .split('\0')
    .filter(Boolean);
}

function getStagedFileContent(repositoryRoot, filePath) {
  const output = runCommand('git', [
    'show',
    `:${filePath}`
  ], {
    cwd: repositoryRoot,
    timeout: COMMAND_TIMEOUT
  });

  if (output.status !== 0) {
    throw new Error(`Unable to read staged file: ${filePath}`);
  }

  const content = output.stdout;

  if (Buffer.byteLength(content, 'utf8') > MAX_FILE_BYTES) {
    throw new Error(`Staged file exceeds size limit: ${filePath}`);
  }

  return content;
}


/* =============================================================================
 * 08. FILE TYPE HELPERS
 * ============================================================================= */

function getExtension(filePath) {
  return path.extname(filePath).toLowerCase();
}

function isTextFile(filePath) {
  const extension = getExtension(filePath);

  return (
    TEXT_EXTENSIONS.has(extension) ||
    path.basename(filePath).startsWith('.env')
  );
}

function isJsonFile(filePath) {
  return JSON_EXTENSIONS.has(getExtension(filePath));
}

function isJavaScriptFile(filePath) {
  return SOURCE_EXTENSIONS.has(getExtension(filePath));
}

function isPythonFile(filePath) {
  return PYTHON_EXTENSIONS.has(getExtension(filePath));
}


/* =============================================================================
 * 09. JSON VALIDATION
 * ============================================================================= */

function validateJsonContent(filePath, content) {
  if (!isJsonFile(filePath)) {
    return;
  }

  if (getExtension(filePath) === '.jsonc') {
    warn(`JSONC syntax validation skipped: ${filePath}`);
    return;
  }

  try {
    JSON.parse(content);
    log(`JSON valid: ${filePath}`);
  } catch {
    throw new Error(`Invalid JSON in staged file: ${filePath}`);
  }
}


/* =============================================================================
 * 10. JAVASCRIPT VALIDATION
 * ============================================================================= */

function validateJavaScriptContent(filePath, content) {
  if (!isJavaScriptFile(filePath)) {
    return;
  }

  const extension = getExtension(filePath);

  const inputType = extension === '.cjs'
    ? 'commonjs'
    : 'module';

  const result = runCommand('node', [
    '--check',
    '--input-type',
    inputType
  ], {
    input: content,
    cwd: process.cwd(),
    timeout: COMMAND_TIMEOUT
  });

  if (result.status !== 0) {
    throw new Error(
      `JavaScript syntax validation failed: ${filePath}\n` +
      (result.stderr.trim() || result.stdout.trim())
    );
  }

  log(`JavaScript syntax valid: ${filePath}`);
}


/* =============================================================================
 * 11. PYTHON VALIDATION
 * ============================================================================= */

function validatePythonContent(filePath, content) {
  if (!isPythonFile(filePath)) {
    return;
  }

  const pythonCommand = process.env.PYTHON || 'python3';

  const pythonCode = [
    'import ast, sys',
    'source = sys.stdin.read()',
    'ast.parse(source, filename=sys.argv[1])'
  ].join('\n');

  const result = runCommand(pythonCommand, [
    '-c',
    pythonCode,
    filePath
  ], {
    input: content,
    cwd: process.cwd(),
    timeout: COMMAND_TIMEOUT
  });

  if (result.status !== 0) {
    throw new Error(
      `Python syntax validation failed: ${filePath}\n` +
      (result.stderr.trim() || result.stdout.trim())
    );
  }

  log(`Python syntax valid: ${filePath}`);
}


/* =============================================================================
 * 12. CONFLICT MARKER VALIDATION
 * ============================================================================= */

function validateConflictMarkers(filePath, content) {
  if (!isTextFile(filePath)) {
    return;
  }

  if (CONFLICT_MARKER_PATTERN.test(content)) {
    throw new Error(
      `Possible unresolved conflict markers in staged file: ${filePath}`
    );
  }
}


/* =============================================================================
 * 13. SECRET DETECTION
 * ============================================================================= */

function validateSecrets(filePath, content) {
  if (!isTextFile(filePath)) {
    return;
  }

  for (const secret of SECRET_PATTERNS) {
    if (secret.pattern.test(content)) {
      throw new Error(
        `Potential secret detected in ${filePath}: ${secret.name}. ` +
        'The matching value has been suppressed.'
      );
    }
  }

  const baseName = path.basename(filePath).toLowerCase();

  const sensitiveNames = new Set([
    '.env',
    '.env.local',
    '.env.production',
    'id_rsa',
    'id_ed25519',
    'credentials.json',
    'service-account.json'
  ]);

  if (sensitiveNames.has(baseName)) {
    throw new Error(
      `Sensitive file must not be committed: ${filePath}`
    );
  }
}


/* =============================================================================
 * 14. STAGED FILE VALIDATION
 * ============================================================================= */

function validateStagedFiles(repositoryRoot) {
  const files = getStagedFileNames(repositoryRoot);

  if (files.length === 0) {
    warn('No staged files were found.');
    return;
  }

  log(`Staged files detected: ${files.length}`);

  let validatedCount = 0;

  for (const filePath of files) {
    const content = getStagedFileContent(
      repositoryRoot,
      filePath
    );

    validateJsonContent(filePath, content);
    validateJavaScriptContent(filePath, content);
    validatePythonContent(filePath, content);
    validateConflictMarkers(filePath, content);
    validateSecrets(filePath, content);

    validatedCount += 1;
  }

  log(`Staged file validation completed: ${validatedCount}`);
}


/* =============================================================================
 * 15. STAGED WHITESPACE VALIDATION
 * ============================================================================= */

function validateStagedWhitespace(repositoryRoot) {
  const result = runCommand('git', [
    'diff',
    '--cached',
    '--check'
  ], {
    cwd: repositoryRoot
  });

  if (result.status !== 0) {
    throw new Error(
      'Staged whitespace validation failed.\n' +
      (result.stderr.trim() || result.stdout.trim())
    );
  }

  log('Staged whitespace validation: passed');
}


/* =============================================================================
 * 16. PRE-PUSH STANDARD INPUT
 * ============================================================================= */

function readPrePushInput() {
  const chunks = [];
  let totalBytes = 0;

  while (true) {
    const chunk = process.stdin.read();

    if (chunk === null) {
      break;
    }

    const buffer = Buffer.isBuffer(chunk)
      ? chunk
      : Buffer.from(chunk);

    totalBytes += buffer.length;

    if (totalBytes > MAX_STDIN_BYTES) {
      throw new Error('Pre-push input exceeds the allowed size.');
    }

    chunks.push(buffer);
  }

  return Buffer.concat(chunks).toString('utf8');
}

function parsePrePushReferences(input) {
  const lines = input
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const references = [];

  for (const [index, line] of lines.entries()) {
    const parts = line.split(/\s+/);

    if (parts.length !== 4) {
      throw new Error(
        `Malformed pre-push reference at line ${index + 1}.`
      );
    }

    const [
      localRef,
      localSha,
      remoteRef,
      remoteSha
    ] = parts;

    if (
      !/^[a-f0-9]{40,64}$/i.test(localSha) ||
      !/^[a-f0-9]{40,64}$/i.test(remoteSha)
    ) {
      throw new Error(
        `Invalid commit SHA in pre-push reference line ${index + 1}.`
      );
    }

    references.push({
      localRef,
      localSha: localSha.toLowerCase(),
      remoteRef,
      remoteSha: remoteSha.toLowerCase()
    });
  }

  return references;
}


/* =============================================================================
 * 17. PRE-PUSH REFERENCE VALIDATION
 * ============================================================================= */

function validatePrePushReferences(repositoryRoot, references) {
  if (references.length === 0) {
    warn('No reference updates supplied by Git.');
    return;
  }

  for (const reference of references) {
    if (/^0+$/.test(reference.localSha)) {
      warn(`Remote reference deletion requested: ${reference.remoteRef}`);
      continue;
    }

    const result = runCommand('git', [
      'cat-file',
      '-e',
      `${reference.localSha}^{commit}`
    ], {
      cwd: repositoryRoot
    });

    if (result.status !== 0) {
      throw new Error(
        `Local pushed commit does not exist: ${reference.localRef}`
      );
    }
  }

  log(`Pre-push references validated: ${references.length}`);
}


/* =============================================================================
 * 18. NPM SCRIPT DISCOVERY
 * ============================================================================= */

function loadPackageScripts(repositoryRoot) {
  const packagePath = path.join(repositoryRoot, 'package.json');

  if (!existsSync(packagePath)) {
    warn('Root package.json not found. npm checks will be skipped.');
    return {};
  }

  let packageJson;

  try {
    packageJson = JSON.parse(
      readFileSync(packagePath, 'utf8')
    );
  } catch {
    throw new Error('Root package.json contains invalid JSON.');
  }

  return packageJson.scripts || {};
}


/* =============================================================================
 * 19. NPM QUALITY CHECKS
 * ============================================================================= */

function runNpmScript(repositoryRoot, scriptName) {
  const npmCommand = process.platform === 'win32'
    ? 'npm.cmd'
    : 'npm';

  log(`Running npm script: ${scriptName}`);

  const result = runCommand(npmCommand, [
    'run',
    scriptName,
    '--if-present'
  ], {
    cwd: repositoryRoot,
    timeout: COMMAND_TIMEOUT,
    maxBuffer: MAX_BUFFER
  });

  if (result.stdout.trim()) {
    process.stdout.write(result.stdout);
  }

  if (result.status !== 0) {
    if (result.stderr.trim()) {
      process.stderr.write(result.stderr);
    }

    throw new Error(`npm ${scriptName} failed.`);
  }

  log(`npm ${scriptName}: passed`);
}

function runAvailableQualityChecks(repositoryRoot) {
  const scripts = loadPackageScripts(repositoryRoot);

  const checks = [
    'lint',
    'test',
    'build'
  ];

  let executed = 0;

  for (const scriptName of checks) {
    if (!scripts[scriptName]) {
      warn(`npm script not configured; skipped: ${scriptName}`);
      continue;
    }

    runNpmScript(repositoryRoot, scriptName);
    executed += 1;
  }

  if (executed === 0) {
    warn('No lint, test, or build scripts were configured.');
  }
}


/* =============================================================================
 * 20. REMOTE CONTEXT VALIDATION
 * ============================================================================= */

function validateRemoteContext(args) {
  if (args.remote) {
    if (
      args.remote.length > 255 ||
      /[\r\n\0]/.test(args.remote)
    ) {
      throw new Error('Invalid remote name.');
    }

    log(`Push remote: ${args.remote}`);
  }

  if (args['remote-url']) {
    if (
      args['remote-url'].length > 2048 ||
      /[\r\n\0]/.test(args['remote-url'])
    ) {
      throw new Error('Invalid remote URL.');
    }

    // Do not print the remote URL because it may contain credentials.
    log('Push remote URL: supplied');
  }
}


/* =============================================================================
 * 21. PRE-COMMIT PIPELINE
 * ============================================================================= */

function runPreCommit(repositoryRoot) {
  log('Starting pre-commit validation.');

  validateStagedFiles(repositoryRoot);

  validateStagedWhitespace(repositoryRoot);

  log('Pre-commit validation passed.');
}


/* =============================================================================
 * 22. PRE-PUSH PIPELINE
 * ============================================================================= */

function runPrePush(repositoryRoot, args) {
  log('Starting pre-push validation.');

  validateRemoteContext(args);

  if (args['pre-push-stdin'] === 'true') {
    const input = readPrePushInput();

    const references = parsePrePushReferences(input);

    validatePrePushReferences(
      repositoryRoot,
      references
    );
  }

  runAvailableQualityChecks(repositoryRoot);

  log('Pre-push validation passed.');
}


/* =============================================================================
 * 23. MAIN EXECUTION
 * ============================================================================= */

function main() {
  try {
    const args = parseArguments(process.argv.slice(2));

    const stage = args.stage;

    if (!STAGES.has(stage)) {
      throw new Error(
        'Invalid stage. Supported stages: pre-commit, pre-push.'
      );
    }

    const repositoryRoot = resolveRepositoryRoot();

    log('============================================================');
    log('MEDORBITS GIT VALIDATION ENGINE');
    log('============================================================');

    log(`Version: ${VERSION}`);
    log(`Stage: ${stage}`);
    log(`Repository: ${path.basename(repositoryRoot)}`);

    validateConfigurations(repositoryRoot, args);

    if (stage === 'pre-commit') {
      runPreCommit(repositoryRoot);
    }

    if (stage === 'pre-push') {
      runPrePush(repositoryRoot, args);
    }

    log('============================================================');
    log('VALIDATION COMPLETED SUCCESSFULLY');
    log('============================================================');

    process.exitCode = EXIT_CODES.SUCCESS;

  } catch (exception) {
    fail(
      exception.message || 'Git validation failed.',
      EXIT_CODES.VALIDATION_ERROR
    );
  }
}


/* =============================================================================
 * 24. ENTRY POINT
 * ============================================================================= */

main();

/* =============================================================================
 * END OF MEDORBITS GIT VALIDATION ENGINE
 * ============================================================================= */
