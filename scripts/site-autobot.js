#!/usr/bin/env node

'use strict';

// =============================================================================
// MEDORBITS GLOBAL
// File: scripts/site-autobot.js
// Version: 6.0.0
// Runtime: Node.js >= 22.19.0
// Module: ESM
// Policy: MO-AUTOBOT-001
//
// FEATURES
//   - Repository scan and inventory
//   - JSON, HTML and CSS asset validation
//   - Notification schedule reporting
//   - Operation plan validation and execution
//   - Sequential npm script execution
//   - Dry-run, retries, timeouts and failure handling
//   - JSON reports and operation audit
//   - Watch mode
//   - Controlled Git status, commit and push
//
// SAFETY
//   - Repository path containment
//   - Symlink rejection for mutation targets
//   - Protected environment and credential paths
//   - Shell execution disabled unless explicitly authorized
//   - Delete operations disabled unless explicitly authorized
//   - Plan metadata never grants execution permissions
//   - No force-push support
// =============================================================================

import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// =============================================================================
// CONFIGURATION
// =============================================================================

const VERSION = '6.0.0';

const SCRIPT_DIRECTORY = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SCRIPT_DIRECTORY, '..');

const DEFAULT_TIMEOUT_MS = 600000;
const MAX_TIMEOUT_MS = 3600000;
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_PLAN_SIZE = 2 * 1024 * 1024;
const MAX_RETRIES = 5;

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

const ALLOWED_ACTIONS = new Set([
  'mkdir',
  'write',
  'copy',
  'move',
  'delete',
  'run',
  'shell'
]);

const FILE_ACTIONS = new Set([
  'mkdir',
  'write',
  'copy',
  'move',
  'delete'
]);

// =============================================================================
// COMMAND-LINE ARGUMENTS
// =============================================================================

const args = process.argv.slice(2);

function hasOption(name) {
  return args.includes(name);
}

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

const OPTIONS = {
  json: hasOption('--json'),
  watch: hasOption('--watch'),
  scan: hasOption('--scan'),
  inventory: hasOption('--inventory'),
  gitStatus: hasOption('--git-status'),
  apply: hasOption('--apply'),
  allowDelete: hasOption('--allow-delete'),
  allowShell: hasOption('--allow-shell'),
  push: hasOption('--push'),
  dryRun: hasOption('--dry-run'),
  help: hasOption('--help'),
  plan: optionValue('--plan') || equalsOption('--plan'),
  script: optionValue('--run-script') || equalsOption('--run-script'),
  commit: optionValue('--commit') || equalsOption('--commit'),
  report: optionValue('--report') || equalsOption('--report')
};

// =============================================================================
// RUNTIME STATE
// =============================================================================

const state = {
  running: false,
  stopped: false,
  timer: null,
  latestFailed: false,
  latestResult: null,
  audit: []
};

function log(message = '') {
  if (!OPTIONS.json) console.log(message);
}

function warn(message) {
  if (!OPTIONS.json) console.warn(`[WARNING] ${message}`);
}

function error(message) {
  if (!OPTIONS.json) console.error(`[ERROR] ${message}`);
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

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function boundedInteger(value, fallback, min, max, label) {
  if (value === undefined || value === null) return fallback;

  if (
    !Number.isInteger(value) ||
    value < min ||
    value > max
  ) {
    throw new Error(
      `${label} must be an integer between ${min} and ${max}.`
    );
  }

  return value;
}

// =============================================================================
// PATH VALIDATION
// =============================================================================

function resolveRepositoryPath(input, options = {}) {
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

  if (!isInside(ROOT, target)) {
    throw new Error(`Path escapes the repository: ${input}`);
  }

  if (target === ROOT && !options.allowRoot) {
    throw new Error('Repository root cannot be used as an operation target.');
  }

  const relativePath = relative(target);
  const segments = relativePath.split('/');

  if (segments.some((segment) => segment === '..')) {
    throw new Error(`Path traversal detected: ${input}`);
  }

  if (
    !options.allowProtected &&
    segments.some((segment) => PROTECTED_MUTATION_PATHS.has(segment))
  ) {
    throw new Error(`Protected repository path: ${input}`);
  }

  if (
    !options.allowProtected &&
    PROTECTED_EXTENSIONS.has(path.extname(target).toLowerCase())
  ) {
    throw new Error(`Protected file extension: ${input}`);
  }

  return target;
}

async function assertNoSymlinkComponents(target) {
  if (!isInside(ROOT, target)) {
    throw new Error('Target escapes repository.');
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

async function exists(target) {
  try {
    await fs.lstat(target);
    return true;
  } catch (err) {
    if (err.code === 'ENOENT') return false;
    throw err;
  }
}

async function assertSafeTarget(input, options = {}) {
  const target = resolveRepositoryPath(input, options);

  await assertNoSymlinkComponents(target);

  if (!options.allowExisting && await exists(target)) {
    throw new Error(`Target already exists: ${input}`);
  }

  return target;
}

async function assertRegularFile(target) {
  const stat = await fs.lstat(target);

  if (!stat.isFile() || stat.isSymbolicLink()) {
    throw new Error(`Expected a regular file: ${relative(target)}`);
  }

  return stat;
}

async function assertDirectory(target) {
  const stat = await fs.lstat(target);

  if (!stat.isDirectory() || stat.isSymbolicLink()) {
    throw new Error(`Expected a directory: ${relative(target)}`);
  }

  return stat;
}

// =============================================================================
// FILE READING
// =============================================================================

async function readText(file) {
  const stat = await fs.stat(file);

  if (stat.size > MAX_FILE_SIZE) {
    throw new Error(
      `File exceeds inspection size limit: ${relative(file)}`
    );
  }

  return fs.readFile(file, 'utf8');
}

async function readPlanFile(file) {
  const target = resolveRepositoryPath(file);

  await assertNoSymlinkComponents(target);

  const stat = await assertRegularFile(target);

  if (stat.size > MAX_PLAN_SIZE) {
    throw new Error('Operation plan exceeds the maximum allowed size.');
  }

  return JSON.parse(await fs.readFile(target, 'utf8'));
}

// =============================================================================
// FILE DISCOVERY
// =============================================================================

async function listFiles(directory, predicate = () => true) {
  let entries;

  try {
    entries = await fs.readdir(directory, {
      withFileTypes: true
    });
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
    if (entry.isSymbolicLink()) continue;

    const target = path.join(directory, entry.name);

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

// =============================================================================
// REPOSITORY INVENTORY
// =============================================================================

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

    if (parent !== '.') directories.add(parent);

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

// =============================================================================
// PACKAGE INSPECTION
// =============================================================================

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

// =============================================================================
// JSON VALIDATION
// =============================================================================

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

// =============================================================================
// HTML AND CSS ASSET VALIDATION
// =============================================================================

function extractReferences(content, pattern) {
  pattern.lastIndex = 0;

  return [...content.matchAll(pattern)].map((match) => match[1]);
}

async function checkAssetReference(reference) {
  let decoded;

  try {
    decoded = decodeURIComponent(reference);
  } catch {
    return `Invalid URL encoding: ${reference}`;
  }

  if (
    decoded.includes('\0') ||
    decoded.includes('\\') ||
    decoded.split('/').includes('..')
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
      const problem = await checkAssetReference(reference);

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

// =============================================================================
// NOTIFICATION REPORT
// =============================================================================

function parseDate(value, field, index, errors) {
  if (value === undefined || value === null || value === '') {
    return null;
  }

  if (
    typeof value !== 'string' ||
    Number.isNaN(Date.parse(value))
  ) {
    errors.push(`notifications[${index}].${field}: invalid date.`);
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

    const startsAt = parseDate(item.startsAt, 'startsAt', index, errors);
    const endsAt = parseDate(item.endsAt, 'endsAt', index, errors);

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

    if (endsAt !== null && endsAt <= now) expired++;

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

// =============================================================================
// REPOSITORY SCAN
// =============================================================================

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
      log(`Version: ${VERSION}`);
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

      for (const warning of warnings) warn(warning);
      for (const problem of errors) error(problem);

      log(result.ok
        ? '[PASS] Repository checks passed.'
        : '[FAIL] Repository checks failed.'
      );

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

// =============================================================================
// INVENTORY OUTPUT
// =============================================================================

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

// =============================================================================
// OPERATION PLAN VALIDATION
// =============================================================================

async function loadPackageScripts() {
  const packageFile = path.join(ROOT, 'package.json');
  const pkg = JSON.parse(await readText(packageFile));

  if (!pkg.scripts || typeof pkg.scripts !== 'object') {
    throw new Error('package.json must contain a scripts object.');
  }

  return pkg.scripts;
}

function validateOperation(operation, index, knownScripts, ids) {
  if (
    !operation ||
    typeof operation !== 'object' ||
    Array.isArray(operation)
  ) {
    throw new Error(`Operation ${index} must be an object.`);
  }

  if (!ALLOWED_ACTIONS.has(operation.action)) {
    throw new Error(
      `Unsupported action at operation ${index}: ${operation.action}`
    );
  }

  if (operation.id !== undefined) {
    if (
      typeof operation.id !== 'string' ||
      operation.id.trim() === ''
    ) {
      throw new Error(`Operation ${index} has an invalid ID.`);
    }

    if (ids.has(operation.id)) {
      throw new Error(`Duplicate operation ID: ${operation.id}`);
    }

    ids.add(operation.id);
  }

  if (
    FILE_ACTIONS.has(operation.action) &&
    typeof operation.path !== 'string'
  ) {
    throw new Error(
      `Operation ${index} requires a path.`
    );
  }

  if (operation.action === 'write') {
    if (typeof operation.content !== 'string') {
      throw new Error(
        `Write operation ${index} requires string content.`
      );
    }
  }

  if (['copy', 'move'].includes(operation.action)) {
    if (typeof operation.from !== 'string') {
      throw new Error(
        `${operation.action} operation ${index} requires a from path.`
      );
    }
  }

  if (operation.action === 'run') {
    if (
      typeof operation.name !== 'string' ||
      !/^[a-zA-Z0-9:_-]+$/.test(operation.name)
    ) {
      throw new Error(
        `Run operation ${index} requires a valid npm script name.`
      );
    }

    if (!Object.hasOwn(knownScripts, operation.name)) {
      throw new Error(
        `Operation ${index} references an unknown npm script: ${operation.name}`
      );
    }
  }

  if (operation.action === 'shell') {
    if (
      typeof operation.command !== 'string' ||
      operation.command.trim() === ''
    ) {
      throw new Error(
        `Shell operation ${index} requires a command.`
      );
    }
  }

  if (operation.timeout !== undefined) {
    boundedInteger(
      operation.timeout,
      DEFAULT_TIMEOUT_MS,
      1000,
      MAX_TIMEOUT_MS,
      `Operation ${index} timeout`
    );
  }

  if (operation.retries !== undefined) {
    boundedInteger(
      operation.retries,
      0,
      0,
      MAX_RETRIES,
      `Operation ${index} retries`
    );
  }

  if (
    operation.required !== undefined &&
    typeof operation.required !== 'boolean'
  ) {
    throw new Error(
      `Operation ${index} required must be a boolean.`
    );
  }
}

function validateWorkflows(plan, operationIds) {
  if (plan.workflows === undefined) return;

  if (!Array.isArray(plan.workflows)) {
    throw new Error('Plan workflows must be an array.');
  }

  const workflowIds = new Set();

  for (const [index, workflow] of plan.workflows.entries()) {
    if (
      !workflow ||
      typeof workflow !== 'object' ||
      Array.isArray(workflow)
    ) {
      throw new Error(`Workflow ${index} must be an object.`);
    }

    if (
      typeof workflow.id !== 'string' ||
      workflow.id.trim() === ''
    ) {
      throw new Error(`Workflow ${index} requires an ID.`);
    }

    if (workflowIds.has(workflow.id)) {
      throw new Error(`Duplicate workflow ID: ${workflow.id}`);
    }

    workflowIds.add(workflow.id);

    if (
      workflow.enabled !== undefined &&
      typeof workflow.enabled !== 'boolean'
    ) {
      throw new Error(
        `Workflow ${workflow.id} enabled must be a boolean.`
      );
    }

    if (workflow.operations !== undefined) {
      if (!Array.isArray(workflow.operations)) {
        throw new Error(
          `Workflow ${workflow.id} operations must be an array.`
        );
      }

      for (const operationId of workflow.operations) {
        if (
          typeof operationId !== 'string' ||
          !operationIds.has(operationId)
        ) {
          throw new Error(
            `Workflow ${workflow.id} references an unknown operation: ${operationId}`
          );
        }
      }
    }
  }
}

async function loadPlan(file) {
  const data = await readPlanFile(file);

  if (
    !data ||
    typeof data !== 'object' ||
    Array.isArray(data)
  ) {
    throw new Error('Operation plan must be a JSON object.');
  }

  if (!Array.isArray(data.operations)) {
    throw new Error(
      'Operation plan must contain an operations array.'
    );
  }

  const execution = data.execution || {};

  if (
    !execution ||
    typeof execution !== 'object' ||
    Array.isArray(execution)
  ) {
    throw new Error('Plan execution configuration must be an object.');
  }

  if (
    execution.stopOnFailure !== undefined &&
    typeof execution.stopOnFailure !== 'boolean'
  ) {
    throw new Error('stopOnFailure must be a boolean.');
  }

  if (
    execution.dryRunByDefault !== undefined &&
    typeof execution.dryRunByDefault !== 'boolean'
  ) {
    throw new Error('dryRunByDefault must be a boolean.');
  }

  const timeout = boundedInteger(
    execution.defaultTimeoutMs,
    DEFAULT_TIMEOUT_MS,
    1000,
    MAX_TIMEOUT_MS,
    'defaultTimeoutMs'
  );

  const retries = boundedInteger(
    execution.maxRetries,
    0,
    0,
    MAX_RETRIES,
    'maxRetries'
  );

  const retryDelay = boundedInteger(
    execution.retryDelayMs,
    0,
    0,
    60000,
    'retryDelayMs'
  );

  const knownScripts = await loadPackageScripts();
  const ids = new Set();

  for (const [index, operation] of data.operations.entries()) {
    validateOperation(operation, index, knownScripts, ids);
  }

  validateWorkflows(data, ids);

  if (
    data.execution?.allowParallelExecution === true
  ) {
    throw new Error(
      'Parallel plan execution is not supported by this version.'
    );
  }

  return {
    ...data,
    runtime: {
      timeout,
      retries,
      retryDelay,
      stopOnFailure: execution.stopOnFailure !== false,
      dryRunByDefault: execution.dryRunByDefault === true
    },
    knownScripts
  };
}

// =============================================================================
// COMMAND EXECUTION
// =============================================================================

function executeCommand(command, commandArgs, options = {}) {
  return new Promise((resolve, reject) => {
    const timeout = boundedInteger(
      options.timeout,
      DEFAULT_TIMEOUT_MS,
      1000,
      MAX_TIMEOUT_MS,
      'Command timeout'
    );

    const child = spawn(command, commandArgs, {
      cwd: options.cwd || ROOT,
      shell: false,
      stdio: 'inherit',
      env: process.env,
      windowsHide: true
    });

    let settled = false;
    let timedOut = false;

    const timer = setTimeout(() => {
      if (settled) return;

      timedOut = true;
      child.kill('SIGTERM');

      const killTimer = setTimeout(() => {
        if (!settled) child.kill('SIGKILL');
      }, 5000);

      killTimer.unref();
    }, timeout);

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

      if (timedOut) {
        reject(new Error(`Command timed out after ${timeout} ms.`));
        return;
      }

      if (code === 0) {
        resolve({ code: 0, signal });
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

async function runNpmScript(name, options = {}) {
  if (
    typeof name !== 'string' ||
    !/^[a-zA-Z0-9:_-]+$/.test(name)
  ) {
    throw new Error('Invalid npm script name.');
  }

  const scripts = options.knownScripts || await loadPackageScripts();

  if (!Object.hasOwn(scripts, name)) {
    throw new Error(`npm script not found: ${name}`);
  }

  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

  log(`[NPM] Running npm run ${name}`);

  await executeCommand(npm, ['run', name], {
    timeout: options.timeout || DEFAULT_TIMEOUT_MS
  });

  audit('npm.run', { script: name });

  return `npm run ${name} completed.`;
}

// =============================================================================
// FILE OPERATIONS
// =============================================================================

async function createDirectory(input) {
  const target = await assertSafeTarget(input, {
    allowExisting: true
  });

  if (await exists(target)) {
    await assertDirectory(target);

    return `Directory already exists: ${input}`;
  }

  await fs.mkdir(target, { recursive: true });

  audit('file.mkdir', { path: relative(target) });

  return `Directory created: ${input}`;
}

async function writeFileOperation(operation, dryRun) {
  const target = await assertSafeTarget(operation.path, {
    allowExisting: true
  });

  if (typeof operation.content !== 'string') {
    throw new Error(
      `Write operation requires string content: ${operation.path}`
    );
  }

  if (await exists(target)) {
    await assertRegularFile(target);
  }

  const content = operation.content;
  const hash = sha256(content);

  if (dryRun) {
    return `[DRY-RUN] Would write ${operation.path} (${Buffer.byteLength(content)} bytes).`;
  }

  await fs.mkdir(path.dirname(target), { recursive: true });
  await assertNoSymlinkComponents(target);

  const temporary = `${target}.autobot-${crypto.randomUUID()}.tmp`;

  try {
    await fs.writeFile(temporary, content, {
      encoding: 'utf8',
      flag: 'wx'
    });

    await fs.rename(temporary, target);
  } catch (err) {
    await fs.rm(temporary, { force: true }).catch(() => {});
    throw err;
  }

  audit('file.write', {
    path: relative(target),
    sha256: hash,
    bytes: Buffer.byteLength(content)
  });

  return `File written: ${operation.path}`;
}

async function copyFileOperation(operation, dryRun) {
  if (typeof operation.from !== 'string') {
    throw new Error('Copy operation requires a from path.');
  }

  const source = await assertSafeTarget(operation.from, {
    allowExisting: true
  });

  const destination = await assertSafeTarget(operation.path, {
    allowExisting: false
  });

  await assertRegularFile(source);

  if (dryRun) {
    return `[DRY-RUN] Would copy ${operation.from} to ${operation.path}.`;
  }

  await fs.mkdir(path.dirname(destination), { recursive: true });
  await assertNoSymlinkComponents(destination);

  await fs.copyFile(source, destination, fs.constants.COPYFILE_EXCL);

  audit('file.copy', {
    from: relative(source),
    to: relative(destination)
  });

  return `Copied ${operation.from} to ${operation.path}`;
}

async function moveFileOperation(operation, dryRun) {
  if (typeof operation.from !== 'string') {
    throw new Error('Move operation requires a from path.');
  }

  const source = await assertSafeTarget(operation.from, {
    allowExisting: true
  });

  const destination = await assertSafeTarget(operation.path, {
    allowExisting: false
  });

  await assertRegularFile(source);

  if (dryRun) {
    return `[DRY-RUN] Would move ${operation.from} to ${operation.path}.`;
  }

  await fs.mkdir(path.dirname(destination), { recursive: true });
  await assertNoSymlinkComponents(destination);

  await fs.rename(source, destination);

  audit('file.move', {
    from: relative(source),
    to: relative(destination)
  });

  return `Moved ${operation.from} to ${operation.path}`;
}

async function deleteOperation(operation, dryRun) {
  if (!OPTIONS.allowDelete) {
    throw new Error(
      'Delete requires the --allow-delete command-line option.'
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

  if (dryRun) {
    return `[DRY-RUN] Would delete ${operation.path}.`;
  }

  await fs.rm(target, {
    recursive: true,
    force: false
  });

  audit('file.delete', { path: relative(target) });

  return `Deleted: ${operation.path}`;
}

async function runShellOperation(operation, dryRun) {
  if (!OPTIONS.allowShell) {
    throw new Error(
      'Shell operation requires the --allow-shell command-line option.'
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

  await assertDirectory(workingDirectory);

  if (dryRun) {
    return '[DRY-RUN] Shell operation was not executed.';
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
    timeout: operation.timeout || DEFAULT_TIMEOUT_MS
  });

  audit('shell.execute', {
    cwd: relative(workingDirectory),
    command: '[REDACTED FROM AUDIT]'
  });

  return 'Shell command completed.';
}

// =============================================================================
// OPERATION DISPATCH AND RETRIES
// =============================================================================

async function executeOperation(operation, context) {
  const { dryRun, plan } = context;

  switch (operation.action) {
    case 'mkdir':
      return createDirectory(operation.path);

    case 'write':
      return writeFileOperation(operation, dryRun);

    case 'copy':
      return copyFileOperation(operation, dryRun);

    case 'move':
      return moveFileOperation(operation, dryRun);

    case 'delete':
      return deleteOperation(operation, dryRun);

    case 'run':
      return runNpmScript(operation.name, {
        knownScripts: plan.knownScripts,
        timeout: operation.timeout || plan.runtime.timeout
      });

    case 'shell':
      return runShellOperation(operation, dryRun);

    default:
      throw new Error(`Unsupported operation: ${operation.action}`);
  }
}

async function executeWithRetry(operation, context) {
  const retries = operation.retries ?? context.plan.runtime.retries;
  const delay = context.plan.runtime.retryDelay;

  let attempt = 0;

  while (true) {
    try {
      return await executeOperation(operation, context);
    } catch (err) {
      if (attempt >= retries) throw err;

      attempt++;

      warn(
        `Operation ${operation.id || operation.action} failed. ` +
        `Retry ${attempt}/${retries}: ${err.message}`
      );

      await sleep(delay);
    }
  }
}

// =============================================================================
// PLAN EXECUTION
// =============================================================================

function enabledOperationIds(plan) {
  if (!Array.isArray(plan.workflows)) {
    return null;
  }

  const enabledWorkflows = plan.workflows.filter(
    (workflow) => workflow.enabled !== false
  );

  const referenced = enabledWorkflows.flatMap(
    (workflow) => workflow.operations || []
  );

  return referenced.length ? new Set(referenced) : null;
}

async function executePlan() {
  if (!OPTIONS.plan) {
    throw new Error('Provide a plan using --plan <file>.');
  }

  const plan = await loadPlan(OPTIONS.plan);

  const selectedIds = enabledOperationIds(plan);

  const operations = selectedIds
    ? plan.operations.filter((operation) => selectedIds.has(operation.id))
    : plan.operations;

  const disabledCount = plan.operations.length - operations.length;

  const dryRun = OPTIONS.dryRun ||
    (!OPTIONS.apply && plan.runtime.dryRunByDefault);

  if (!OPTIONS.apply && !dryRun) {
    log('[PLAN] Plan loaded. No operations executed.');
  }

  log(`[PLAN] ${plan.name || 'Unnamed plan'}`);
  log(`[PLAN] Operations selected: ${operations.length}`);
  log(`[PLAN] Operations excluded by workflow selection: ${disabledCount}`);
  log(`[PLAN] Mode: ${dryRun ? 'DRY-RUN' : 'APPLY'}`);

  if (!OPTIONS.apply || dryRun) {
    for (const [index, operation] of operations.entries()) {
      log(
        `${index + 1}. ${operation.action}: ` +
        `${operation.path || operation.name || operation.command || ''}`
      );
    }
  }

  if (!OPTIONS.apply) {
    const preview = {
      plan: OPTIONS.plan,
      version: plan.version || null,
      operations: operations.length,
      excludedOperations: disabledCount,
      applied: false,
      dryRun
    };

    if (OPTIONS.json) {
      console.log(JSON.stringify(preview, null, 2));
    }

    return preview;
  }

  const results = [];
  const failures = [];

  for (const [index, operation] of operations.entries()) {
    const startedAt = Date.now();

    try {
      const message = await executeWithRetry(operation, {
        plan,
        dryRun
      });

      const result = {
        id: operation.id || null,
        index,
        action: operation.action,
        name: operation.name || null,
        status: 'success',
        durationMs: Date.now() - startedAt,
        result: message
      };

      results.push(result);

      log(`[PLAN ${index + 1}] ${message}`);

      audit('plan.operation.success', {
        id: result.id,
        action: result.action,
        durationMs: result.durationMs
      });
    } catch (err) {
      const result = {
        id: operation.id || null,
        index,
        action: operation.action,
        name: operation.name || null,
        status: 'failed',
        durationMs: Date.now() - startedAt,
        error: err.message
      };

      results.push(result);
      failures.push(result);

      error(
        `[PLAN ${index + 1}] ${operation.id || operation.action}: ${err.message}`
      );

      audit('plan.operation.failure', {
        id: result.id,
        action: result.action,
        durationMs: result.durationMs,
        error: err.message
      });

      if (plan.runtime.stopOnFailure) {
        break;
      }
    }
  }

  const summary = {
    plan: OPTIONS.plan,
    planVersion: plan.version || null,
    timestamp: new Date().toISOString(),
    applied: true,
    dryRun,
    totalSelected: operations.length,
    executed: results.length,
    succeeded: results.filter((item) => item.status === 'success').length,
    failed: failures.length,
    skipped: operations.length - results.length,
    ok: failures.length === 0,
    results
  };

  state.latestFailed = !summary.ok;
  state.latestResult = summary;

  audit('plan.execute', {
    plan: OPTIONS.plan,
    operationCount: results.length,
    failures: failures.length
  });

  if (OPTIONS.json) {
    console.log(JSON.stringify(summary, null, 2));
  } else {
    log('\nPLAN EXECUTION SUMMARY');
    log('======================');
    log(`Selected: ${summary.totalSelected}`);
    log(`Executed: ${summary.executed}`);
    log(`Succeeded: ${summary.succeeded}`);
    log(`Failed: ${summary.failed}`);
    log(`Skipped: ${summary.skipped}`);
    log(summary.ok ? '[PASS] Plan completed.' : '[FAIL] Plan failed.');
  }

  if (!summary.ok) {
    process.exitCode = 1;
  }

  return summary;
}

// =============================================================================
// GIT OPERATIONS
// =============================================================================

async function git(argsList, description) {
  log(`[GIT] ${description}`);

  await executeCommand('git', argsList, {
    timeout: DEFAULT_TIMEOUT_MS
  });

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

  await git(['add', '-A'], 'Stage repository changes');
  await git(['commit', '-m', message], 'Create repository commit');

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

// =============================================================================
// REPORT OUTPUT
// =============================================================================

async function writeReport(input, content) {
  const target = await assertSafeTarget(input, {
    allowExisting: true
  });

  if (await exists(target)) {
    await assertRegularFile(target);
  }

  if (OPTIONS.dryRun) {
    log(`[DRY-RUN] Would write report: ${input}`);
    return;
  }

  await fs.mkdir(path.dirname(target), {
    recursive: true
  });

  await assertNoSymlinkComponents(target);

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

// =============================================================================
// WATCH MODE
// =============================================================================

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
  }, 10 * 60 * 1000);

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

// =============================================================================
// HELP
// =============================================================================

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
  --run-script <name>    Execute an existing package.json script

OPERATION PLANS
  --plan <file>          Load a JSON operation plan
  --apply                Execute the loaded plan
  --dry-run              Preview without applying changes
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
  node scripts/site-autobot.js --plan scripts/autobot-plan.json --dry-run
  node scripts/site-autobot.js --git-status
`);
}

// =============================================================================
// MAIN
// =============================================================================

async function main() {
  if (OPTIONS.help) {
    printHelp();
    return;
  }

  const gitDirectory = path.join(ROOT, '.git');

  if (!await exists(gitDirectory)) {
    throw new Error(
      'Git repository not detected. Run from the MedOrbits repository.'
    );
  }

  if (OPTIONS.plan) {
    await executePlan();
  } else if (OPTIONS.script) {
    await runNpmScript(OPTIONS.script);
  } else if (OPTIONS.gitStatus) {
    await gitStatus();
  } else if (OPTIONS.commit) {
    await gitCommit(OPTIONS.commit);

    if (OPTIONS.push) {
      await gitPush();
    }
  } else if (OPTIONS.push) {
    await gitPush();
  } else if (OPTIONS.inventory) {
    const inventory = await printInventory();

    if (OPTIONS.report) {
      await writeReport(OPTIONS.report, inventory);
    }
  } else {
    await runChecks();

    if (OPTIONS.report && state.latestResult) {
      await writeReport(OPTIONS.report, state.latestResult);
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
      version: VERSION,
      timestamp: new Date().toISOString(),
      error: err.message,
      audit: state.audit
    }, null, 2));
  } else {
    console.error(`\n[FATAL] ${err.stack || err.message}`);
  }
});
