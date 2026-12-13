#!/usr/bin/env node

/**
 * ============================================================================
 * MEDORBITS -- REPOSITORY AUTOBOT
 * ============================================================================
 *
 * File: scripts/site-autobot.js
 * Version: 5.0.0
 * Runtime: Node.js >= 22
 * Module: ESM
 *
 * CAPABILITIES
 *
 * 01. Repository discovery and inventory
 * 02. Project architecture inspection
 * 03. JSON validation
 * 04. HTML asset validation
 * 05. CSS asset validation
 * 06. Notification schedule reporting
 * 07. Package and dependency inspection
 * 08. Repository health reporting
 * 09. Continuous watch mode
 * 10. File creation
 * 11. File rewriting
 * 12. File copying and moving
 * 13. File and directory deletion
 * 14. Directory creation
 * 15. Named npm script execution
 * 16. Explicit shell command execution
 * 17. Git status and staging
 * 18. Git commit and push
 * 19. JSON reports
 * 20. Operation audit log
 *
 * USAGE
 *
 *   node scripts/site-autobot.js
 *   node scripts/site-autobot.js --scan
 *   node scripts/site-autobot.js --inventory
 *   node scripts/site-autobot.js --json
 *   node scripts/site-autobot.js --watch
 *
 *   node scripts/site-autobot.js --run-script lint
 *   node scripts/site-autobot.js --run-script test
 *   node scripts/site-autobot.js --run-script build
 *
 *   node scripts/site-autobot.js --plan scripts/autobot-plan.json
 *   node scripts/site-autobot.js --plan scripts/autobot-plan.json --apply
 *
 *   node scripts/site-autobot.js --plan scripts/autobot-plan.json \
 *     --apply --allow-delete
 *
 *   node scripts/site-autobot.js --plan scripts/autobot-plan.json \
 *     --apply --allow-shell
 *
 *   node scripts/site-autobot.js --git-status
 *   node scripts/site-autobot.js --commit "chore: repository maintenance"
 *   node scripts/site-autobot.js --push
 *
 *   node scripts/site-autobot.js --commit "chore: maintenance" --push
 *
 * SAFETY MODEL
 *
 * - Repository file operations cannot intentionally target paths outside ROOT.
 * - Symlinks are rejected for mutation targets.
 * - Destructive operations require --allow-delete.
 * - Shell operations require --allow-shell.
 * - Git commits require an explicit commit message.
 * - Git pushes require --push.
 * - Force push is not supported.
 * - Secrets and environment files are excluded from inventory.
 * - Operation plans are validated before execution.
 *
 * ============================================================================
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/* ============================================================================
   CONFIGURATION
============================================================================ */

const VERSION = '5.0.0';

const SCRIPT_DIRECTORY = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SCRIPT_DIRECTORY, '..');

const WATCH_INTERVAL_MS = 10 * 60 * 1000;
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const COMMAND_TIMEOUT_MS = 10 * 60 * 1000;

const IGNORED_DIRECTORIES = new Set([
  '.git',
  'node_modules',
  'coverage',
  '.nyc_output',
  'dist',
  'build',
  '.next',
  '.turbo',
  '.cache',
  '.pytest_cache',
  '.mypy_cache',
  '.ruff_cache',
  '__pycache__',
  '.venv',
  'venv',
  'vendor',
  'playwright-report',
  'test-results',
  'htmlcov'
]);

const SENSITIVE_NAMES = new Set([
  '.env',
  '.env.local',
  '.env.production',
  '.env.development',
  '.npmrc',
  'id_rsa',
  'id_ed25519',
  'credentials.json',
  'secrets.json'
]);

const PROTECTED_MUTATION_PATHS = new Set([
  '.git',
  'node_modules',
  '.env',
  '.env.local',
  '.env.production',
  '.npmrc'
]);

const PROTECTED_EXTENSIONS = new Set([
  '.pem',
  '.key',
  '.p12',
  '.pfx',
  '.keystore'
]);

const HTML_ASSET_REFERENCE =
  /(?:src|href|poster)\s*=\s*["'](\/assets\/[^"'?#]+)["']/gi;

const CSS_ASSET_REFERENCE =
  /url\(\s*["']?(\/assets\/[^"')]+)["']?\s*\)/gi;

const args = process.argv.slice(2);

const OPTIONS = {
  json: args.includes('--json'),
  watch: args.includes('--watch'),
  scan: args.includes('--scan'),
  inventory: args.includes('--inventory'),
  gitStatus: args.includes('--git-status'),
  apply: args.includes('--apply'),
  allowDelete: args.includes('--allow-delete'),
  allowShell: args.includes('--allow-shell'),
  push: args.includes('--push'),
  dryRun: args.includes('--dry-run'),
  help: args.includes('--help')
};

function optionValue(name) {
  const index = args.indexOf(name);

  if (index < 0) return null;

  const value = args[index + 1];

  if (!value || value.startsWith('--')) {
    return null;
  }

  return value;
}

function equalsOption(name) {
  const prefix = `${name}=`;
  const found = args.find((item) => item.startsWith(prefix));

  return found ? found.slice(prefix.length) : null;
}

const PLAN_FILE =
  optionValue('--plan') || equalsOption('--plan');

const SCRIPT_NAME =
  optionValue('--run-script') || equalsOption('--run-script');

const COMMIT_MESSAGE =
  optionValue('--commit') || equalsOption('--commit');

const REPORT_FILE =
  optionValue('--report') || equalsOption('--report');

/* ============================================================================
   RUNTIME STATE
============================================================================ */

const state = {
  running: false,
  stopped: false,
  timer: null,
  latestFailed: false,
  latestResult: null,
  audit: []
};

function log(message = '') {
  if (!OPTIONS.json) {
    console.log(message);
  }
}

function warn(message) {
  if (!OPTIONS.json) {
    console.warn(`[WARNING] ${message}`);
  }
}

function error(message) {
  if (!OPTIONS.json) {
    console.error(`[ERROR] ${message}`);
  }
}

function audit(action, details = {}) {
  state.audit.push({
    timestamp: new Date().toISOString(),
    action,
    ...details
  });
}

function relative(file) {
  return path.relative(ROOT, file).split(path.sep).join('/');
}

function isInside(parent, target) {
  const rel = path.relative(parent, target);

  return (
    rel === '' ||
    (
      rel !== '..' &&
      !rel.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(rel)
    )
  );
}

function sha256(content) {
  return crypto
    .createHash('sha256')
    .update(content)
    .digest('hex');
}

/* ============================================================================
   PATH VALIDATION
============================================================================ */

function resolveRepositoryPath(input) {
  if (typeof input !== 'string' || input.trim() === '') {
    throw new Error('A non-empty repository path is required.');
  }

  if (input.includes('\0')) {
    throw new Error('Null bytes are not permitted in paths.');
  }

  const normalized = input.replaceAll('\\', '/');

  if (path.posix.isAbsolute(normalized)) {
    throw new Error(`Absolute paths are not permitted: ${input}`);
  }

  const target = path.resolve(ROOT, normalized);

  if (!isInside(ROOT, target) || target === ROOT) {
    throw new Error(`Path is outside the repository or targets its root: ${input}`);
  }

  const relativePath = relative(target);
  const segments = relativePath.split('/');

  if (segments.some((segment) => segment === '..')) {
    throw new Error(`Path traversal detected: ${input}`);
  }

  if (
    segments.some((segment) => PROTECTED_MUTATION_PATHS.has(segment))
  ) {
    throw new Error(`Protected repository path: ${input}`);
  }

  if (
    PROTECTED_EXTENSIONS.has(path.extname(target).toLowerCase())
  ) {
    throw new Error(`Protected file extension: ${input}`);
  }

  return target;
}

async function assertNoSymlinkComponents(target) {
  if (!isInside(ROOT, target)) {
    throw new Error(`Target escapes repository: ${target}`);
  }

  let current = ROOT;
  const relativePath = path.relative(ROOT, target);

  for (const segment of relativePath.split(path.sep)) {
    if (!segment || segment === '.') continue;

    current = path.join(current, segment);

    try {
      const stat = await fs.lstat(current);

      if (stat.isSymbolicLink()) {
        throw new Error(
          `Symlink operation rejected: ${relative(current)}`
        );
      }
    } catch (err) {
      if (err.code === 'ENOENT') continue;
      throw err;
    }
  }
}

async function assertSafeTarget(input, options = {}) {
  const target = resolveRepositoryPath(input);

  await assertNoSymlinkComponents(target);

  if (!options.allowExisting && await exists(target)) {
    throw new Error(`Target already exists: ${input}`);
  }

  return target;
}

async function exists(target) {
  try {
    await fs.lstat(target);
    return true;
  } catch (err) {
    if (err.code === 'ENOENT') return false;
    throw err;
  }
}

/* ============================================================================
   FILE DISCOVERY
============================================================================ */

async function listFiles(directory, predicate = () => true) {
  let entries;

  try {
    entries = await fs.readdir(directory, { withFileTypes: true });
  } catch (err) {
    if (err.code === 'ENOENT') return [];

    throw new Error(
      `Cannot read ${relative(directory)}: ${err.message}`
    );
  }

  const results = [];

  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;

    if (IGNORED_DIRECTORIES.has(entry.name)) continue;

    const target = path.join(directory, entry.name);

    if (entry.isSymbolicLink()) continue;

    if (entry.isDirectory()) {
      results.push(...await listFiles(target, predicate));
      continue;
    }

    if (entry.isFile() && predicate(target)) {
      results.push(target);
    }
  }

  return results;
}

async function readText(file) {
  const stat = await fs.stat(file);

  if (stat.size > MAX_FILE_SIZE) {
    throw new Error(
      `File exceeds inspection size limit: ${relative(file)}`
    );
  }

  return fs.readFile(file, 'utf8');
}

/* ============================================================================
   REPOSITORY INVENTORY
============================================================================ */

async function buildInventory() {
  const files = await listFiles(ROOT);

  const extensions = {};
  const directories = new Set();
  const fileRecords = [];

  for (const file of files) {
    const rel = relative(file);
    const extension = path.extname(file).toLowerCase() || '[no extension]';
    const name = path.basename(file);

    if (
      SENSITIVE_NAMES.has(name) ||
      name.startsWith('.env.')
    ) {
      continue;
    }

    extensions[extension] = (extensions[extension] || 0) + 1;

    const parent = path.posix.dirname(rel);

    if (parent !== '.') {
      directories.add(parent);
    }

    const stat = await fs.stat(file);

    fileRecords.push({
      path: rel,
      extension,
      bytes: stat.size
    });
  }

  return {
    totalFiles: fileRecords.length,
    totalDirectories: directories.size,
    extensions,
    directories: [...directories].sort(),
    files: fileRecords
  };
}

/* ============================================================================
   PROJECT CONFIGURATION
============================================================================ */

async function inspectPackage() {
  const packageFile = path.join(ROOT, 'package.json');

  if (!await exists(packageFile)) {
    return {
      found: false,
      errors: ['Root package.json not found.']
    };
  }

  try {
    const pkg = JSON.parse(await readText(packageFile));

    return {
      found: true,
      name: pkg.name || null,
      version: pkg.version || null,
      type: pkg.type || null,
      engines: pkg.engines || {},
      dependencies: Object.keys(pkg.dependencies || {}),
      devDependencies: Object.keys(pkg.devDependencies || {}),
      scripts: pkg.scripts || {}
    };
  } catch (err) {
    return {
      found: true,
      errors: [err.message]
    };
  }
}

/* ============================================================================
   JSON VALIDATION
============================================================================ */

async function checkJson() {
  const files = await listFiles(
    ROOT,
    (file) => file.toLowerCase().endsWith('.json')
  );

  const errors = [];
  const warnings = [];

  for (const file of files) {
    const name = path.basename(file);

    if (
      SENSITIVE_NAMES.has(name) ||
      name.startsWith('.env.')
    ) {
      continue;
    }

    try {
      const content = await readText(file);

      if (content.charCodeAt(0) === 0xfeff) {
        errors.push(`${relative(file)}: UTF-8 BOM detected.`);
        continue;
      }

      JSON.parse(content);
    } catch (err) {
      errors.push(`${relative(file)}: ${err.message}`);
    }
  }

  if (files.length === 0) {
    warnings.push('No JSON files found.');
  }

  return {
    checked: files.length,
    errors,
    warnings
  };
}

/* ============================================================================
   HTML AND CSS ASSET VALIDATION
============================================================================ */

function extractReferences(content, pattern) {
  pattern.lastIndex = 0;

  return [...content.matchAll(pattern)].map((match) => match[1]);
}

async function checkAssetReference(sourceFile, reference) {
  let decoded;

  try {
    decoded = decodeURIComponent(reference);
  } catch {
    return `Invalid URL encoding: ${reference}`;
  }

  if (
    decoded.includes('\0') ||
    decoded.includes('\\') ||
    decoded.includes('..')
  ) {
    return `Unsafe asset reference: ${reference}`;
  }

  const target = path.resolve(ROOT, `.${decoded}`);

  if (!isInside(ROOT, target)) {
    return `Asset escapes repository: ${reference}`;
  }

  try {
    const realTarget = await fs.realpath(target);
    const realRoot = await fs.realpath(ROOT);

    if (!isInside(realRoot, realTarget)) {
      return `Asset resolves outside repository: ${reference}`;
    }

    const stat = await fs.stat(realTarget);

    if (!stat.isFile()) {
      return `Asset is not a file: ${reference}`;
    }

    return null;
  } catch (err) {
    if (err.code === 'ENOENT' || err.code === 'ENOTDIR') {
      return `Missing asset: ${reference}`;
    }

    return `Cannot access asset ${reference}: ${err.message}`;
  }
}

async function checkLocalAssets() {
  const htmlFiles = await listFiles(
    ROOT,
    (file) => file.toLowerCase().endsWith('.html')
  );

  const cssFiles = await listFiles(
    ROOT,
    (file) => file.toLowerCase().endsWith('.css')
  );

  const errors = [];
  const warnings = [];

  const sources = [
    ...htmlFiles.map((file) => ({
      file,
      pattern: HTML_ASSET_REFERENCE
    })),
    ...cssFiles.map((file) => ({
      file,
      pattern: CSS_ASSET_REFERENCE
    }))
  ];

  for (const { file, pattern } of sources) {
    let content;

    try {
      content = await readText(file);
    } catch (err) {
      errors.push(`${relative(file)}: ${err.message}`);
      continue;
    }

    for (const reference of extractReferences(content, pattern)) {
      const problem = await checkAssetReference(file, reference);

      if (problem) {
        errors.push(`${relative(file)}: ${problem}`);
      }
    }
  }

  return {
    pages: htmlFiles.length,
    stylesheets: cssFiles.length,
    errors,
    warnings
  };
}

/* ============================================================================
   NOTIFICATION REPORT
============================================================================ */

function parseDate(value, field, index, errors) {
  if (value === undefined || value === null || value === '') {
    return null;
  }

  if (
    typeof value !== 'string' ||
    Number.isNaN(Date.parse(value))
  ) {
    errors.push(
      `notifications[${index}].${field}: invalid date.`
    );

    return null;
  }

  return Date.parse(value);
}

async function reportNotifications() {
  const file = path.join(ROOT, 'assets/data/notifications.json');

  if (!await exists(file)) {
    return {
      records: 0,
      live: 0,
      scheduled: 0,
      expired: 0,
      errors: [],
      warnings: ['Notification data file was not found.']
    };
  }

  let data;

  try {
    data = JSON.parse(await readText(file));
  } catch (err) {
    return {
      records: 0,
      live: 0,
      scheduled: 0,
      expired: 0,
      errors: [err.message],
      warnings: []
    };
  }

  if (
    !data ||
    typeof data !== 'object' ||
    Array.isArray(data) ||
    !Array.isArray(data.notifications)
  ) {
    return {
      records: 0,
      live: 0,
      scheduled: 0,
      expired: 0,
      errors: [
        'notifications.json must contain a notifications array.'
      ],
      warnings: []
    };
  }

  const errors = [];
  const warnings = [];
  const now = Date.now();

  let live = 0;
  let scheduled = 0;
  let expired = 0;

  data.notifications.forEach((item, index) => {
    if (
      !item ||
      typeof item !== 'object' ||
      Array.isArray(item)
    ) {
      errors.push(`notifications[${index}] must be an object.`);
      return;
    }

    const startsAt = parseDate(
      item.startsAt,
      'startsAt',
      index,
      errors
    );

    const endsAt = parseDate(
      item.endsAt,
      'endsAt',
      index,
      errors
    );

    if (
      startsAt !== null &&
      endsAt !== null &&
      endsAt <= startsAt
    ) {
      errors.push(
        `notifications[${index}].endsAt must be after startsAt.`
      );
    }

    if (
      item.active === true &&
      item.publicationStatus === 'live' &&
      (startsAt === null || startsAt <= now) &&
      (endsAt === null || endsAt > now)
    ) {
      live++;
    }

    if (
      item.active === true &&
      item.publicationStatus === 'scheduled' &&
      startsAt !== null &&
      startsAt > now
    ) {
      scheduled++;
    }

    if (endsAt !== null && endsAt <= now) {
      expired++;
    }

    if (
      item.active === true &&
      !['live', 'scheduled', 'draft', 'archived'].includes(
        item.publicationStatus
      )
    ) {
      warnings.push(
        `notifications[${index}] has an unknown publicationStatus.`
      );
    }
  });

  return {
    records: data.notifications.length,
    live,
    scheduled,
    expired,
    errors,
    warnings
  };
}

/* ============================================================================
   REPOSITORY SCAN
============================================================================ */

async function runChecks() {
  if (state.running) return null;

  state.running = true;

  try {
    const [
      json,
      assets,
      notifications,
      inventory,
      packageInfo
    ] = await Promise.all([
      checkJson(),
      checkLocalAssets(),
      reportNotifications(),
      buildInventory(),
      inspectPackage()
    ]);

    const errors = [
      ...json.errors,
      ...assets.errors,
      ...notifications.errors,
      ...(packageInfo.errors || [])
    ];

    const warnings = [
      ...json.warnings,
      ...assets.warnings,
      ...notifications.warnings
    ];

    const result = {
      application: 'MedOrbits Repository Autobot',
      version: VERSION,
      timestamp: new Date().toISOString(),
      repository: ROOT,
      ok: errors.length === 0,
      package: packageInfo,
      inventory: {
        totalFiles: inventory.totalFiles,
        totalDirectories: inventory.totalDirectories,
        extensions: inventory.extensions
      },
      json: {
        checked: json.checked,
        errors: json.errors
      },
      assets: {
        pages: assets.pages,
        stylesheets: assets.stylesheets,
        errors: assets.errors
      },
      notifications: {
        records: notifications.records,
        live: notifications.live,
        scheduled: notifications.scheduled,
        expired: notifications.expired,
        errors: notifications.errors
      },
      errorCount: errors.length,
      warningCount: warnings.length,
      errors,
      warnings
    };

    state.latestFailed = !result.ok;
    state.latestResult = result;

    if (OPTIONS.json) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      log('\n============================================================');
      log('MEDORBITS -- REPOSITORY AUTOBOT');
      log('============================================================');

      log(`Repository: ${ROOT}`);
      log(`Files discovered: ${inventory.totalFiles}`);
      log(`Directories discovered: ${inventory.totalDirectories}`);
      log(`JSON files checked: ${json.checked}`);

      log(
        `HTML pages: ${assets.pages} | CSS stylesheets: ${assets.stylesheets}`
      );

      log(
        `Notifications: ${notifications.live} live, ` +
        `${notifications.scheduled} scheduled, ` +
        `${notifications.expired} expired`
      );

      log(`Errors: ${errors.length}`);
      log(`Warnings: ${warnings.length}`);

      for (const warning of warnings) {
        warn(warning);
      }

      for (const problem of errors) {
        error(problem);
      }

      log(result.ok ? '[PASS] Repository checks passed.' :
        '[FAIL] Repository checks failed.');

      log('============================================================');
    }

    audit('repository.scan', {
      errors: errors.length,
      warnings: warnings.length
    });

    process.exitCode = result.ok ? 0 : 1;

    return result;
  } finally {
    state.running = false;
  }
}

/* ============================================================================
   INVENTORY REPORT
============================================================================ */

async function printInventory() {
  const inventory = await buildInventory();

  if (OPTIONS.json) {
    console.log(JSON.stringify(inventory, null, 2));
    return inventory;
  }

  log('\nMEDORBITS REPOSITORY INVENTORY');
  log('==============================');
  log(`Files: ${inventory.totalFiles}`);
  log(`Directories: ${inventory.totalDirectories}`);

  log('\nFile extensions:');

  for (const [extension, count] of Object.entries(inventory.extensions)) {
    log(`  ${extension}: ${count}`);
  }

  log('\nDirectories:');

  for (const directory of inventory.directories) {
    log(`  ${directory}`);
  }

  return inventory;
}

/* ============================================================================
   OPERATION PLAN VALIDATION
============================================================================ */

const ALLOWED_ACTIONS = new Set([
  'mkdir',
  'write',
  'copy',
  'move',
  'delete',
  'run',
  'shell'
]);

async function loadPlan(file) {
  const planPath = resolveRepositoryPath(file);

  if (!await exists(planPath)) {
    throw new Error(`Operation plan not found: ${file}`);
  }

  const data = JSON.parse(await readText(planPath));

  if (
    !data ||
    typeof data !== 'object' ||
    Array.isArray(data)
  ) {
    throw new Error('Operation plan must be a JSON object.');
  }

  if (!Array.isArray(data.operations)) {
    throw new Error('Operation plan must contain an operations array.');
  }

  for (const [index, operation] of data.operations.entries()) {
    if (
      !operation ||
      typeof operation !== 'object' ||
      !ALLOWED_ACTIONS.has(operation.action)
    ) {
      throw new Error(
        `Invalid operation at index ${index}.`
      );
    }

    if (
      ['mkdir', 'write', 'copy', 'move', 'delete'].includes(
        operation.action
      ) &&
      typeof operation.path !== 'string'
    ) {
      throw new Error(
        `Operation ${index} requires a path.`
      );
    }
  }

  return data;
}

/* ============================================================================
   FILE OPERATIONS
============================================================================ */

async function createDirectory(input) {
  const target = await assertSafeTarget(input, {
    allowExisting: true
  });

  await fs.mkdir(target, {
    recursive: true
  });

  audit('file.mkdir', {
    path: relative(target)
  });

  return `Directory created or confirmed: ${input}`;
}

async function writeFileOperation(operation) {
  const target = await assertSafeTarget(operation.path, {
    allowExisting: true
  });

  if (typeof operation.content !== 'string') {
    throw new Error(
      `Write operation requires string content: ${operation.path}`
    );
  }

  const content = operation.content;
  const hash = sha256(content);

  if (OPTIONS.dryRun) {
    return `[DRY-RUN] Would write ${operation.path} (${content.length} characters).`;
  }

  await fs.mkdir(path.dirname(target), {
    recursive: true
  });

  await assertNoSymlinkComponents(target);

  await fs.writeFile(target, content, {
    encoding: 'utf8',
    flag: 'w'
  });

  audit('file.write', {
    path: relative(target),
    sha256: hash,
    bytes: Buffer.byteLength(content)
  });

  return `File written: ${operation.path}`;
}

async function copyFileOperation(operation) {
  if (typeof operation.from !== 'string') {
    throw new Error('Copy operation requires a from path.');
  }

  const source = await assertSafeTarget(operation.from, {
    allowExisting: true
  });

  const destination = await assertSafeTarget(operation.path, {
    allowExisting: false
  });

  const stat = await fs.stat(source);

  if (!stat.isFile()) {
    throw new Error('Copy source must be a regular file.');
  }

  if (OPTIONS.dryRun) {
    return `[DRY-RUN] Would copy ${operation.from} to ${operation.path}.`;
  }

  await fs.mkdir(path.dirname(destination), {
    recursive: true
  });

  await fs.copyFile(source, destination);

  audit('file.copy', {
    from: relative(source),
    to: relative(destination)
  });

  return `Copied ${operation.from} to ${operation.path}`;
}

async function moveFileOperation(operation) {
  if (typeof operation.from !== 'string') {
    throw new Error('Move operation requires a from path.');
  }

  const source = await assertSafeTarget(operation.from, {
    allowExisting: true
  });

  const destination = await assertSafeTarget(operation.path, {
    allowExisting: false
  });

  const stat = await fs.stat(source);

  if (!stat.isFile()) {
    throw new Error('Move source must be a regular file.');
  }

  if (OPTIONS.dryRun) {
    return `[DRY-RUN] Would move ${operation.from} to ${operation.path}.`;
  }

  await fs.mkdir(path.dirname(destination), {
    recursive: true
  });

  await fs.rename(source, destination);

  audit('file.move', {
    from: relative(source),
    to: relative(destination)
  });

  return `Moved ${operation.from} to ${operation.path}`;
}

async function deleteOperation(operation) {
  if (!OPTIONS.allowDelete) {
    throw new Error(
      'Delete requires the --allow-delete option.'
    );
  }

  const target = await assertSafeTarget(operation.path, {
    allowExisting: true
  });

  if (!await exists(target)) {
    return `Already absent: ${operation.path}`;
  }

  const stat = await fs.lstat(target);

  if (stat.isSymbolicLink()) {
    throw new Error('Refusing to delete a symbolic link.');
  }

  if (OPTIONS.dryRun) {
    return `[DRY-RUN] Would delete ${operation.path}.`;
  }

  await fs.rm(target, {
    recursive: true,
    force: false
  });

  audit('file.delete', {
    path: relative(target)
  });

  return `Deleted: ${operation.path}`;
}

/* ============================================================================
   COMMAND EXECUTION
============================================================================ */

function executeCommand(command, commandArgs, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, commandArgs, {
      cwd: options.cwd || ROOT,
      shell: options.shell === true,
      stdio: 'inherit',
      env: process.env,
      windowsHide: true
    });

    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;

      child.kill('SIGTERM');

      setTimeout(() => {
        if (!settled) child.kill('SIGKILL');
      }, 5000).unref();
    }, options.timeout || COMMAND_TIMEOUT_MS);

    child.once('error', (err) => {
      if (settled) return;

      settled = true;
      clearTimeout(timer);
      reject(err);
    });

    child.once('close', (code, signal) => {
      if (settled) return;

      settled = true;
      clearTimeout(timer);

      if (code === 0) {
        resolve({
          code: 0,
          signal
        });
      } else {
        reject(
          new Error(
            `Command failed: ${command}; exit=${code}; signal=${signal || 'none'}`
          )
        );
      }
    });
  });
}

async function runNpmScript(name) {
  if (
    typeof name !== 'string' ||
    !/^[a-zA-Z0-9:_-]+$/.test(name)
  ) {
    throw new Error('Invalid npm script name.');
  }

  const packageFile = path.join(ROOT, 'package.json');
  const pkg = JSON.parse(await readText(packageFile));

  if (!pkg.scripts || !Object.hasOwn(pkg.scripts, name)) {
    throw new Error(`npm script not found: ${name}`);
  }

  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

  log(`[NPM] Running npm run ${name}`);

  await executeCommand(npm, ['run', name]);

  audit('npm.run', {
    script: name
  });

  return `npm run ${name} completed.`;
}

async function runShellOperation(operation) {
  if (!OPTIONS.allowShell) {
    throw new Error(
      'Shell operation requires --allow-shell.'
    );
  }

  if (
    typeof operation.command !== 'string' ||
    operation.command.trim() === ''
  ) {
    throw new Error('Shell operation requires a command.');
  }

  const workingDirectory = operation.cwd
    ? await assertSafeTarget(operation.cwd, {
        allowExisting: true
      })
    : ROOT;

  const stat = await fs.stat(workingDirectory);

  if (!stat.isDirectory()) {
    throw new Error('Shell working directory must be a directory.');
  }

  if (OPTIONS.dryRun) {
    return `[DRY-RUN] Would execute shell command in ${relative(workingDirectory)}.`;
  }

  const shellCommand = process.platform === 'win32'
    ? 'cmd.exe'
    : '/bin/sh';

  const shellArgs = process.platform === 'win32'
    ? ['/d', '/s', '/c', operation.command]
    : ['-c', operation.command];

  log(`[SHELL] Working directory: ${relative(workingDirectory)}`);

  await executeCommand(shellCommand, shellArgs, {
    cwd: workingDirectory,
    shell: false,
    timeout: operation.timeout || COMMAND_TIMEOUT_MS
  });

  audit('shell.execute', {
    cwd: relative(workingDirectory),
    command: operation.command
  });

  return 'Shell command completed.';
}

/* ============================================================================
   PLAN EXECUTION
============================================================================ */

async function executePlan() {
  if (!PLAN_FILE) {
    throw new Error('Provide a plan using --plan <file>.');
  }

  const plan = await loadPlan(PLAN_FILE);

  if (!OPTIONS.apply) {
    log('[PLAN] Plan loaded successfully.');
    log('[PLAN] Use --apply to execute its operations.');

    if (OPTIONS.json) {
      console.log(JSON.stringify({
        plan: PLAN_FILE,
        operations: plan.operations.length,
        applied: false
      }, null, 2));
    } else {
      for (const [index, operation] of plan.operations.entries()) {
        log(
          `${index + 1}. ${operation.action}: ` +
          `${operation.path || operation.command || operation.name || ''}`
        );
      }
    }

    return;
  }

  const results = [];

  for (const [index, operation] of plan.operations.entries()) {
    let message;

    switch (operation.action) {
      case 'mkdir':
        message = await createDirectory(operation.path);
        break;

      case 'write':
        message = await writeFileOperation(operation);
        break;

      case 'copy':
        message = await copyFileOperation(operation);
        break;

      case 'move':
        message = await moveFileOperation(operation);
        break;

      case 'delete':
        message = await deleteOperation(operation);
        break;

      case 'run':
        message = await runNpmScript(operation.name);
        break;

      case 'shell':
        message = await runShellOperation(operation);
        break;

      default:
        throw new Error(`Unsupported operation: ${operation.action}`);
    }

    results.push({
      index,
      action: operation.action,
      result: message
    });

    log(`[PLAN ${index + 1}] ${message}`);
  }

  audit('plan.execute', {
    plan: PLAN_FILE,
    operationCount: results.length
  });

  if (OPTIONS.json) {
    console.log(JSON.stringify({
      plan: PLAN_FILE,
      applied: true,
      results
    }, null, 2));
  }
}

/* ============================================================================
   GIT OPERATIONS
============================================================================ */

async function git(argsList, description) {
  const gitExecutable = 'git';

  log(`[GIT] ${description}`);

  await executeCommand(gitExecutable, argsList);

  audit('git.command', {
    arguments: argsList
  });
}

async function gitStatus() {
  await git(
    ['status', '--short', '--branch'],
    'Repository status'
  );
}

async function gitCommit(message) {
  if (!message || !message.trim()) {
    throw new Error('A non-empty commit message is required.');
  }

  await git(
    ['add', '-A'],
    'Stage repository changes'
  );

  await git(
    ['commit', '-m', message],
    'Create repository commit'
  );

  audit('git.commit', {
    message
  });
}

async function gitPush() {
  if (!OPTIONS.push) {
    throw new Error('Git push requires the --push option.');
  }

  await git(
    ['push'],
    'Push current branch to configured remote'
  );

  audit('git.push', {});
}

/* ============================================================================
   REPORT OUTPUT
============================================================================ */

async function writeReport(input, content) {
  const target = await assertSafeTarget(input, {
    allowExisting: true
  });

  if (OPTIONS.dryRun) {
    log(`[DRY-RUN] Would write report: ${input}`);
    return;
  }

  await fs.mkdir(path.dirname(target), {
    recursive: true
  });

  await fs.writeFile(
    target,
    JSON.stringify(content, null, 2) + '\n',
    'utf8'
  );

  audit('report.write', {
    path: relative(target)
  });

  log(`[REPORT] ${relative(target)}`);
}

/* ============================================================================
   WATCH MODE
============================================================================ */

function shutdown() {
  state.stopped = true;

  if (state.timer) {
    clearInterval(state.timer);
    state.timer = null;
  }

  if (!state.running) {
    process.exitCode = state.latestFailed ? 1 : 0;
  }
}

async function startWatch() {
  if (!OPTIONS.json) {
    log(
      '[WATCH] Repository checks repeat every 10 minutes. Press Ctrl+C to stop.'
    );
  }

  state.timer = setInterval(async () => {
    if (state.stopped || state.running) return;

    try {
      await runChecks();
    } catch (err) {
      state.latestFailed = true;
      process.exitCode = 1;
      error(err.message);
    }
  }, WATCH_INTERVAL_MS);

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

/* ============================================================================
   HELP
============================================================================ */

function printHelp() {
  console.log(`
MEDORBITS REPOSITORY AUTOBOT v${VERSION}

CHECKS
  --scan                 Run repository checks
  --inventory            Inspect repository files and directories
  --json                 Output machine-readable JSON
  --watch                Repeat checks every 10 minutes
  --report <file>        Save a JSON report

NPM
  --run-script <name>    Execute a named package.json script

OPERATION PLANS
  --plan <file>          Load a JSON operation plan
  --apply                Execute the loaded operation plan
  --dry-run              Preview operations without applying changes
  --allow-delete         Authorize delete operations
  --allow-shell          Authorize shell operations in a plan

GIT
  --git-status           Show Git status
  --commit <message>     Stage and commit repository changes
  --push                 Push the current branch

GENERAL
  --help                 Display this help

EXAMPLES
  node scripts/site-autobot.js --scan
  node scripts/site-autobot.js --inventory
  node scripts/site-autobot.js --run-script lint
  node scripts/site-autobot.js --plan scripts/autobot-plan.json
  node scripts/site-autobot.js --plan scripts/autobot-plan.json --apply
  node scripts/site-autobot.js --git-status
  node scripts/site-autobot.js --commit "chore: maintenance" --push
`);
}

/* ============================================================================
   MAIN
============================================================================ */

async function main() {
  if (OPTIONS.help) {
    printHelp();
    return;
  }

  if (!await exists(path.join(ROOT, '.git'))) {
    throw new Error(
      'Git repository not detected. Run from the MedOrbits repository.'
    );
  }

  if (PLAN_FILE) {
    await executePlan();
  } else if (SCRIPT_NAME) {
    await runNpmScript(SCRIPT_NAME);
  } else if (OPTIONS.gitStatus) {
    await gitStatus();
  } else if (COMMIT_MESSAGE) {
    await gitCommit(COMMIT_MESSAGE);

    if (OPTIONS.push) {
      await gitPush();
    }
  } else if (OPTIONS.push) {
    await gitPush();
  } else if (OPTIONS.inventory) {
    const inventory = await printInventory();

    if (REPORT_FILE) {
      await writeReport(REPORT_FILE, inventory);
    }
  } else {
    await runChecks();

    if (REPORT_FILE && state.latestResult) {
      await writeReport(REPORT_FILE, state.latestResult);
    }
  }

  if (OPTIONS.watch) {
    await startWatch();
  }

  if (!OPTIONS.json) {
    log('\n[MEDORBITS AUTOBOT] Operation completed.');
  }
}

main().catch((err) => {
  process.exitCode = 1;

  if (OPTIONS.json) {
    console.log(JSON.stringify({
      ok: false,
      timestamp: new Date().toISOString(),
      error: err.message,
      audit: state.audit
    }, null, 2));
  } else {
    console.error(`\n[FATAL] ${err.stack || err.message}`);
  }
});
