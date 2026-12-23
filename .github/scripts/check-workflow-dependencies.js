#!/usr/bin/env node
'use strict';

// =============================================================================
// MEDORBITS GLOBAL
// GITHUB ACTIONS WORKFLOW DEPENDENCY AUDITOR
// =============================================================================
//
// File:
//   .github/scripts/check-workflow-dependencies.js
//
// Version:
//   2.0.0
//
// Policy:
//   MO-GITHUB-WORKFLOW-DEPENDENCIES-001
//
// Runtime:
//   Node.js >=20
//
// PURPOSE
//   - Audit external GitHub Actions and reusable workflow dependencies.
//   - Detect mutable and non-SHA-pinned references.
//   - Validate local actions and reusable workflow paths.
//   - Detect duplicate YAML mapping keys.
//   - Inspect workflow and job permissions.
//   - Inspect risky workflow triggers.
//   - Generate machine-readable JSON dependency reports.
//
// POLICY
//   - First-party and third-party actions are allowed.
//   - Local actions and reusable workflows are allowed.
//   - Version tags are allowed with warnings.
//   - Full commit SHA references are preferred.
//   - Strict mode treats non-SHA references as errors.
//   - No workflow files are modified.
//   - No dependencies are installed.
//   - No workflows are executed.
//
// EXIT CODES
//   0 = Audit passed.
//   1 = Audit findings or policy violations.
//   2 = Configuration or execution error.
//   130 = Interrupted.
//
// DEPENDENCIES
//   yaml
//
// INSTALL
//   npm install --save-dev yaml
//
// USAGE
//   node .github/scripts/check-workflow-dependencies.js
//   node .github/scripts/check-workflow-dependencies.js --strict
//   node .github/scripts/check-workflow-dependencies.js --json
//   node .github/scripts/check-workflow-dependencies.js --root . --workflow-dir .github/workflows
//   node .github/scripts/check-workflow-dependencies.js --report .github/reports/workflow-dependencies.json
//   node .github/scripts/check-workflow-dependencies.js --strict --report .github/reports/workflow-dependencies.json
//
// =============================================================================

const fs = require('node:fs');
const path = require('node:path');
const process = require('node:process');
const crypto = require('node:crypto');

let YAML;

try {
  YAML = require('yaml');
} catch {
  process.stderr.write(
    'ERROR: Missing dependency. Run: npm install --save-dev yaml\n'
  );
  process.exit(2);
}

// =============================================================================
// CONSTANTS
// =============================================================================

const VERSION = '2.0.0';
const POLICY = 'MO-GITHUB-WORKFLOW-DEPENDENCIES-001';

const DEFAULT_WORKFLOW_DIR = '.github/workflows';

const EXCLUDED_DIRECTORIES = new Set([
  '.git',
  'node_modules',
  'vendor',
  'dist',
  'build',
  'coverage',
  '.venv',
  'venv',
  '__pycache__',
  '.next',
  '.nuxt',
  '.turbo',
  '.cache',
  '.pytest_cache',
  '.mypy_cache',
]);

const LOCAL_ACTION_METADATA = [
  'action.yml',
  'action.yaml',
];

const WORKFLOW_EXTENSIONS = new Set([
  '.yml',
  '.yaml',
]);

const MAX_WORKFLOW_SIZE = 5 * 1024 * 1024;
const MAX_WORKFLOWS = 5000;
const MAX_DEPENDENCIES = 50000;
const MAX_FINDINGS = 50000;
const MAX_REPORT_SIZE = 25 * 1024 * 1024;

const SHA_PATTERN = /^[a-fA-F0-9]{40}$/;

const SEMVER_PATTERN =
  /^v?\d+\.\d+(?:\.\d+)?(?:[-+][A-Za-z0-9.-]+)?$/;

const ACTION_REFERENCE_PATTERN =
  /^([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)(\/[^@\s]+)?@([^@\s]+)$/;

const REUSABLE_WORKFLOW_PATTERN =
  /^([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)\/([^@\s]+\.ya?ml)@([^@\s]+)$/i;

const DOCKER_DIGEST_PATTERN =
  /@sha256:[a-fA-F0-9]{64}$/i;

const EXPRESSION_PATTERN =
  /\$\{\{[\s\S]*?\}\}/;

const SECRET_REFERENCE_PATTERN =
  /\bsecrets\.[A-Za-z0-9_]+/;

const MUTABLE_REFERENCES = new Set([
  'main',
  'master',
  'latest',
  'head',
  'develop',
  'development',
  'stable',
  'nightly',
]);

const VALID_PERMISSIONS = new Set([
  'actions',
  'attestations',
  'checks',
  'contents',
  'deployments',
  'discussions',
  'id-token',
  'issues',
  'models',
  'packages',
  'pages',
  'pull-requests',
  'repository-projects',
  'security-events',
  'statuses',
]);

const VALID_PERMISSION_VALUES = new Set([
  'read',
  'write',
  'none',
]);

// =============================================================================
// STATE
// =============================================================================

function createResult(root) {
  return {
    schema_version: '2.0.0',
    tool: 'medorbits-workflow-dependency-auditor-js',
    policy: POLICY,
    version: VERSION,
    repository: root,
    generated_at: new Date().toISOString(),

    summary: {
      workflows_discovered: 0,
      workflows_scanned: 0,
      dependencies_scanned: 0,
      errors: 0,
      warnings: 0,
      info: 0,
      passed: true,
    },

    dependency_types: {},
    dependencies: [],
    findings: [],
    skipped_files: [],
  };
}

let result;
let options;

// =============================================================================
// GENERAL UTILITIES
// =============================================================================

function isObject(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value)
  );
}

function isExpression(value) {
  return typeof value === 'string' &&
    EXPRESSION_PATTERN.test(value);
}

function isCommitSha(reference) {
  return SHA_PATTERN.test(reference);
}

function isMutableReference(reference) {
  if (isCommitSha(reference)) {
    return false;
  }

  const normalized = reference.trim().toLowerCase();

  if (MUTABLE_REFERENCES.has(normalized)) {
    return true;
  }

  if (normalized.startsWith('refs/heads/')) {
    return true;
  }

  if (normalized.startsWith('refs/tags/')) {
    return false;
  }

  return !SEMVER_PATTERN.test(reference);
}

function toRelative(file, root = options.root) {
  const relative = path.relative(root, file);

  if (!relative || relative === '.') {
    return '.';
  }

  return relative.split(path.sep).join('/');
}

function isInside(candidate, parent) {
  const relative = path.relative(parent, candidate);

  return (
    relative === '' ||
    (
      relative !== '..' &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative)
    )
  );
}

function addFinding(
  severity,
  code,
  message,
  file,
  dependency = null,
  line = null
) {
  if (result.findings.length >= MAX_FINDINGS) {
    if (!result.findings.some(
      item => item.code === 'FINDING_LIMIT_REACHED'
    )) {
      result.findings.push({
        severity: 'error',
        code: 'FINDING_LIMIT_REACHED',
        message: `Finding limit of ${MAX_FINDINGS} reached. Additional findings were omitted.`,
        file: '<repository>',
        line: null,
        dependency: null,
      });
    }

    return;
  }

  result.findings.push({
    severity,
    code,
    message,
    file: toRelative(file),
    line: Number.isInteger(line) ? line : null,
    dependency,
  });
}

function addDependency(
  kind,
  name,
  reference,
  file,
  pinned = false,
  local = false,
  line = null
) {
  if (result.dependencies.length >= MAX_DEPENDENCIES) {
    addFinding(
      'error',
      'DEPENDENCY_LIMIT_REACHED',
      `Dependency inventory limit of ${MAX_DEPENDENCIES} reached.`,
      file
    );

    return;
  }

  result.dependencies.push({
    kind,
    name,
    reference,
    file: toRelative(file),
    line: Number.isInteger(line) ? line : null,
    pinned_to_sha: pinned,
    local,
  });
}

function findLine(source, value) {
  if (!value) {
    return null;
  }

  const lines = source.split(/\r?\n/);

  for (let index = 0; index < lines.length; index++) {
    if (lines[index].includes(value)) {
      return index + 1;
    }
  }

  return null;
}

function summarizeDependencies() {
  const counts = Object.create(null);

  for (const dependency of result.dependencies) {
    counts[dependency.kind] = (counts[dependency.kind] || 0) + 1;
  }

  return Object.fromEntries(
    Object.entries(counts).sort(([a], [b]) => a.localeCompare(b))
  );
}

function finalizeResult() {
  result.dependencies.sort((a, b) =>
    a.file.localeCompare(b.file) ||
    a.kind.localeCompare(b.kind) ||
    a.name.localeCompare(b.name) ||
    a.reference.localeCompare(b.reference) ||
    (a.line || 0) - (b.line || 0)
  );

  result.findings.sort((a, b) =>
    a.file.localeCompare(b.file) ||
    (a.line || 0) - (b.line || 0) ||
    a.severity.localeCompare(b.severity) ||
    a.code.localeCompare(b.code)
  );

  result.summary.dependencies_scanned = result.dependencies.length;

  result.summary.errors = result.findings.filter(
    item => item.severity === 'error'
  ).length;

  result.summary.warnings = result.findings.filter(
    item => item.severity === 'warning'
  ).length;

  result.summary.info = result.findings.filter(
    item => item.severity === 'info'
  ).length;

  result.summary.passed = result.summary.errors === 0;

  result.dependency_types = summarizeDependencies();

  result.skipped_files = [...new Set(result.skipped_files)].sort();
}

// =============================================================================
// PATH SAFETY
// =============================================================================

function hasSymlinkComponent(candidate, root) {
  const absolute = path.resolve(candidate);
  const relative = path.relative(root, absolute);

  if (
    relative === '..' ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative)
  ) {
    return true;
  }

  let current = root;

  for (const segment of relative.split(path.sep).filter(Boolean)) {
    current = path.join(current, segment);

    try {
      const stat = fs.lstatSync(current);

      if (stat.isSymbolicLink()) {
        return true;
      }
    } catch (error) {
      if (error.code === 'ENOENT') {
        return false;
      }

      throw error;
    }
  }

  return false;
}

function resolveInsideRoot(value, root, label = 'Path') {
  const candidate = path.resolve(root, value);

  if (!isInside(candidate, root)) {
    throw new Error(`${label} escapes the repository: ${value}`);
  }

  if (hasSymlinkComponent(candidate, root)) {
    throw new Error(`${label} contains a symbolic-link component: ${value}`);
  }

  const resolved = fs.realpathSync.native
    ? (
      fs.existsSync(candidate)
        ? fs.realpathSync.native(candidate)
        : candidate
    )
    : (
      fs.existsSync(candidate)
        ? fs.realpathSync(candidate)
        : candidate
    );

  if (!isInside(resolved, root)) {
    throw new Error(`${label} resolves outside the repository: ${value}`);
  }

  return resolved;
}

function validateRelativeDependencyPath(value) {
  if (
    typeof value !== 'string' ||
    value.length === 0 ||
    value.includes('\0')
  ) {
    return false;
  }

  const normalized = value.replace(/\\/g, '/');

  if (
    normalized.startsWith('/') ||
    /^[A-Za-z]:/.test(normalized) ||
    normalized.split('/').includes('..')
  ) {
    return false;
  }

  return true;
}

// =============================================================================
// WORKFLOW DISCOVERY
// =============================================================================

function discoverWorkflows(directory, root) {
  if (!fs.existsSync(directory)) {
    throw new Error(`Workflow directory not found: ${directory}`);
  }

  const directoryStat = fs.lstatSync(directory);

  if (directoryStat.isSymbolicLink()) {
    throw new Error('Workflow directory cannot be a symbolic link.');
  }

  if (!directoryStat.isDirectory()) {
    throw new Error(`Workflow path is not a directory: ${directory}`);
  }

  const workflows = [];

  function walk(current) {
    const entries = fs.readdirSync(current, {
      withFileTypes: true,
    });

    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);

      if (entry.isSymbolicLink()) {
        result.skipped_files.push(toRelative(fullPath));
        continue;
      }

      if (entry.isDirectory()) {
        if (!EXCLUDED_DIRECTORIES.has(entry.name)) {
          walk(fullPath);
        }

        continue;
      }

      if (!entry.isFile()) {
        continue;
      }

      const extension = path.extname(entry.name).toLowerCase();

      if (!WORKFLOW_EXTENSIONS.has(extension)) {
        continue;
      }

      if (hasSymlinkComponent(fullPath, root)) {
        result.skipped_files.push(toRelative(fullPath));
        continue;
      }

      workflows.push(fullPath);

      if (workflows.length > MAX_WORKFLOWS) {
        throw new Error(
          `Workflow discovery exceeded the limit of ${MAX_WORKFLOWS}.`
        );
      }
    }
  }

  walk(directory);

  return workflows.sort();
}

// =============================================================================
// YAML LOADING
// =============================================================================

function loadWorkflow(file) {
  let source;

  try {
    const stat = fs.statSync(file);

    if (stat.size > MAX_WORKFLOW_SIZE) {
      addFinding(
        'error',
        'WORKFLOW_SIZE_LIMIT',
        `Workflow exceeds the ${MAX_WORKFLOW_SIZE}-byte size limit.`,
        file
      );

      return null;
    }

    source = fs.readFileSync(file, 'utf8');
  } catch (error) {
    addFinding(
      'error',
      'WORKFLOW_READ_ERROR',
      `Unable to read workflow: ${error.message}`,
      file
    );

    return null;
  }

  let document;

  try {
    document = YAML.parseDocument(source, {
      version: '1.2',
      uniqueKeys: true,
      prettyErrors: true,
      strict: true,
      logLevel: 'error',
    });
  } catch (error) {
    addFinding(
      'error',
      'YAML_PARSER_ERROR',
      error.message,
      file
    );

    return null;
  }

  if (document.errors.length > 0) {
    for (const error of document.errors) {
      const line = Number.isInteger(error.linePos?.[0]?.line)
        ? error.linePos[0].line
        : null;

      addFinding(
        'error',
        'INVALID_YAML',
        error.message,
        file,
        null,
        line
      );
    }

    return null;
  }

  const documentValue = document.toJS({
    mapAsMap: false,
  });

  if (!isObject(documentValue)) {
    addFinding(
      'error',
      'INVALID_WORKFLOW_STRUCTURE',
      'Workflow document must contain a YAML mapping.',
      file
    );

    return null;
  }

  return {
    data: documentValue,
    source,
    document,
  };
}

// =============================================================================
// EXTERNAL ACTION VALIDATION
// =============================================================================

function validateExternalAction(value, file, strict, source) {
  const line = findLine(source, value);

  if (isExpression(value)) {
    addFinding(
      'warning',
      'DYNAMIC_ACTION_REFERENCE',
      'Action reference contains an expression and cannot be fully verified statically.',
      file,
      value,
      line
    );

    addDependency(
      'dynamic-action',
      value,
      value,
      file,
      false,
      false,
      line
    );

    return;
  }

  const match = ACTION_REFERENCE_PATTERN.exec(value);

  if (!match) {
    addFinding(
      'error',
      'INVALID_ACTION_REFERENCE',
      'Expected owner/repository@ref or owner/repository/path@ref.',
      file,
      value,
      line
    );

    return;
  }

  const repository = match[1];
  const actionPath = match[2] || '';
  const reference = match[3];
  const pinned = isCommitSha(reference);

  addDependency(
    'action',
    `${repository}${actionPath}`,
    reference,
    file,
    pinned,
    false,
    line
  );

  if (pinned) {
    return;
  }

  addFinding(
    strict ? 'error' : 'warning',
    isMutableReference(reference)
      ? 'MUTABLE_ACTION_REFERENCE'
      : 'ACTION_NOT_SHA_PINNED',
    `Action reference "${reference}" is not pinned to a full commit SHA.`,
    file,
    value,
    line
  );
}

// =============================================================================
// LOCAL ACTION VALIDATION
// =============================================================================

function validateLocalAction(value, file, source) {
  const line = findLine(source, value);

  if (!validateRelativeDependencyPath(value)) {
    addFinding(
      'error',
      'INVALID_LOCAL_ACTION_PATH',
      `Unsafe local action path: ${value}`,
      file,
      value,
      line
    );

    return;
  }

  let actionPath;

  try {
    actionPath = resolveInsideRoot(
      value,
      options.root,
      'Local action path'
    );
  } catch (error) {
    addFinding(
      'error',
      'LOCAL_ACTION_UNSAFE_PATH',
      error.message,
      file,
      value,
      line
    );

    return;
  }

  let stat;

  try {
    stat = fs.lstatSync(actionPath);
  } catch (error) {
    if (error.code === 'ENOENT') {
      addFinding(
        'error',
        'LOCAL_ACTION_DIRECTORY_MISSING',
        `Local action directory does not exist: ${value}`,
        file,
        value,
        line
      );

      return;
    }

    addFinding(
      'error',
      'LOCAL_ACTION_ACCESS_ERROR',
      `Unable to inspect local action: ${error.message}`,
      file,
      value,
      line
    );

    return;
  }

  if (stat.isSymbolicLink() || !stat.isDirectory()) {
    addFinding(
      'error',
      'INVALID_LOCAL_ACTION_DIRECTORY',
      `Local action must be a real directory: ${value}`,
      file,
      value,
      line
    );

    return;
  }

  let metadataFound = false;

  for (const name of LOCAL_ACTION_METADATA) {
    const candidate = path.join(actionPath, name);

    try {
      if (hasSymlinkComponent(candidate, options.root)) {
        continue;
      }

      const metadataStat = fs.lstatSync(candidate);

      if (metadataStat.isFile() && !metadataStat.isSymbolicLink()) {
        metadataFound = true;
        break;
      }
    } catch (error) {
      if (error.code !== 'ENOENT') {
        addFinding(
          'error',
          'LOCAL_ACTION_METADATA_ACCESS_ERROR',
          `Unable to inspect ${name}: ${error.message}`,
          file,
          value,
          line
        );

        return;
      }
    }
  }

  if (!metadataFound) {
    addFinding(
      'error',
      'LOCAL_ACTION_METADATA_MISSING',
      `No safe action.yml or action.yaml found in ${value}.`,
      file,
      value,
      line
    );
  }

  addDependency(
    'local-action',
    value,
    'local',
    file,
    false,
    true,
    line
  );
}

// =============================================================================
// LOCAL AND EXTERNAL REUSABLE WORKFLOW VALIDATION
// =============================================================================

function validateLocalReusableWorkflow(value, file, source) {
  const line = findLine(source, value);

  if (!validateRelativeDependencyPath(value)) {
    addFinding(
      'error',
      'INVALID_LOCAL_WORKFLOW_PATH',
      `Unsafe local reusable workflow path: ${value}`,
      file,
      value,
      line
    );

    return;
  }

  const expectedDirectory = path.resolve(
    options.root,
    '.github',
    'workflows'
  );

  let target;

  try {
    target = resolveInsideRoot(
      value,
      options.root,
      'Local reusable workflow path'
    );
  } catch (error) {
    addFinding(
      'error',
      'LOCAL_WORKFLOW_UNSAFE_PATH',
      error.message,
      file,
      value,
      line
    );

    return;
  }

  if (path.dirname(target) !== expectedDirectory) {
    addFinding(
      'error',
      'LOCAL_WORKFLOW_LOCATION',
      'Local reusable workflows must be stored directly inside .github/workflows.',
      file,
      value,
      line
    );

    return;
  }

  if (!WORKFLOW_EXTENSIONS.has(path.extname(target).toLowerCase())) {
    addFinding(
      'error',
      'LOCAL_WORKFLOW_EXTENSION',
      'Local reusable workflow must use .yml or .yaml.',
      file,
      value,
      line
    );

    return;
  }

  try {
    const stat = fs.lstatSync(target);

    if (stat.isSymbolicLink() || !stat.isFile()) {
      addFinding(
        'error',
        'INVALID_LOCAL_WORKFLOW_FILE',
        `Local reusable workflow must be a regular file: ${value}`,
        file,
        value,
        line
      );

      return;
    }
  } catch (error) {
    if (error.code === 'ENOENT') {
      addFinding(
        'error',
        'LOCAL_WORKFLOW_MISSING',
        `Local reusable workflow does not exist: ${value}`,
        file,
        value,
        line
      );

      return;
    }

    throw error;
  }

  addDependency(
    'local-reusable-workflow',
    value,
    'local',
    file,
    false,
    true,
    line
  );
}

function validateReusableWorkflow(value, file, strict, source) {
  if (value.startsWith('./')) {
    validateLocalReusableWorkflow(value, file, source);
    return;
  }

  const line = findLine(source, value);

  if (isExpression(value)) {
    addFinding(
      'warning',
      'DYNAMIC_REUSABLE_WORKFLOW',
      'Dynamic reusable workflow reference cannot be fully verified statically.',
      file,
      value,
      line
    );

    addDependency(
      'dynamic-reusable-workflow',
      value,
      value,
      file,
      false,
      false,
      line
    );

    return;
  }

  const match = REUSABLE_WORKFLOW_PATTERN.exec(value);

  if (!match) {
    addFinding(
      'error',
      'INVALID_REUSABLE_WORKFLOW_REFERENCE',
      'Expected owner/repository/path.yml@ref.',
      file,
      value,
      line
    );

    return;
  }

  const repository = match[1];
  const workflow = match[2];
  const reference = match[3];
  const pinned = isCommitSha(reference);

  addDependency(
    'reusable-workflow',
    `${repository}/${workflow}`,
    reference,
    file,
    pinned,
    false,
    line
  );

  if (!pinned) {
    addFinding(
      strict ? 'error' : 'warning',
      'REUSABLE_WORKFLOW_NOT_SHA_PINNED',
      `Reusable workflow "${value}" is not pinned to a full commit SHA.`,
      file,
      value,
      line
    );
  }
}

// =============================================================================
// DOCKER ACTION VALIDATION
// =============================================================================

function validateDockerAction(value, file, strict, source) {
  const line = findLine(source, value);
  const image = value.slice('docker://'.length);

  if (!image || /\s/.test(image)) {
    addFinding(
      'error',
      'INVALID_DOCKER_ACTION_REFERENCE',
      'Docker action must specify a non-empty image reference without whitespace.',
      file,
      value,
      line
    );

    return;
  }

  const pinned = DOCKER_DIGEST_PATTERN.test(image);

  addDependency(
    'docker-action',
    image,
    pinned ? 'sha256-digest' : 'mutable',
    file,
    pinned,
    false,
    line
  );

  if (!pinned) {
    addFinding(
      strict ? 'error' : 'warning',
      'DOCKER_ACTION_NOT_DIGEST_PINNED',
      'Docker action should use an immutable SHA-256 image digest.',
      file,
      value,
      line
    );
  }
}

// =============================================================================
// STEP INSPECTION
// =============================================================================

function inspectStep(step, jobName, file, strict, source) {
  if (!isObject(step)) {
    addFinding(
      'error',
      'INVALID_STEP_STRUCTURE',
      `Job "${jobName}" contains a step that is not a mapping.`,
      file
    );

    return;
  }

  if (!Object.prototype.hasOwnProperty.call(step, 'uses')) {
    return;
  }

  if (typeof step.uses !== 'string' || !step.uses.trim()) {
    addFinding(
      'error',
      'INVALID_ACTION_REFERENCE_TYPE',
      `Job "${jobName}" contains an invalid uses value.`,
      file
    );

    return;
  }

  const uses = step.uses.trim();

  if (uses.startsWith('./')) {
    validateLocalAction(uses, file, source);
  } else if (uses.startsWith('docker://')) {
    validateDockerAction(uses, file, strict, source);
  } else {
    validateExternalAction(uses, file, strict, source);
  }
}

// =============================================================================
// PERMISSION INSPECTION
// =============================================================================

function inspectPermissions(permissions, file, scope) {
  if (permissions === undefined) {
    if (scope === 'workflow') {
      addFinding(
        'warning',
        'WORKFLOW_PERMISSIONS_UNSPECIFIED',
        'Workflow does not explicitly declare GITHUB_TOKEN permissions. Consider least privilege.',
        file
      );
    }

    return;
  }

  if (permissions === 'read-all') {
    addFinding(
      'warning',
      'READ_ALL_PERMISSIONS',
      `${scope} grants read-all permissions. Consider explicit scopes.`,
      file
    );

    return;
  }

  if (permissions === 'write-all') {
    addFinding(
      'error',
      'WRITE_ALL_PERMISSIONS',
      `${scope} grants write-all permissions.`,
      file
    );

    return;
  }

  if (!isObject(permissions)) {
    addFinding(
      'error',
      'INVALID_PERMISSIONS_STRUCTURE',
      `${scope} permissions must be a mapping, read-all, or write-all.`,
      file
    );

    return;
  }

  for (const [name, value] of Object.entries(permissions)) {
    if (!VALID_PERMISSIONS.has(name)) {
      addFinding(
        'error',
        'UNKNOWN_PERMISSION_SCOPE',
        `Unknown GitHub Actions permission scope: ${name}.`,
        file
      );

      continue;
    }

    if (
      typeof value !== 'string' ||
      !VALID_PERMISSION_VALUES.has(value)
    ) {
      addFinding(
        'error',
        'INVALID_PERMISSION_VALUE',
        `Invalid permission value for "${name}": ${String(value)}.`,
        file
      );

      continue;
    }

    if (value === 'write') {
      addFinding(
        'info',
        'WRITE_PERMISSION_REVIEW',
        `${scope} requests write permission for "${name}". Verify that it is required.`,
        file
      );
    }
  }
}

// =============================================================================
// WORKFLOW TRIGGER INSPECTION
// =============================================================================

function getTriggerNames(triggers) {
  if (typeof triggers === 'string') {
    return [triggers];
  }

  if (Array.isArray(triggers)) {
    return triggers.filter(item => typeof item === 'string');
  }

  if (isObject(triggers)) {
    return Object.keys(triggers);
  }

  return [];
}

function inspectTriggers(document, file) {
  if (!Object.prototype.hasOwnProperty.call(document, 'on')) {
    addFinding(
      'warning',
      'WORKFLOW_TRIGGERS_UNSPECIFIED',
      'Workflow does not declare an "on" trigger.',
      file
    );

    return;
  }

  const triggers = document.on;

  if (
    triggers === null ||
    triggers === '' ||
    (Array.isArray(triggers) && triggers.length === 0) ||
    (isObject(triggers) && Object.keys(triggers).length === 0)
  ) {
    addFinding(
      'error',
      'EMPTY_WORKFLOW_TRIGGERS',
      'Workflow trigger declaration must not be empty.',
      file
    );

    return;
  }

  if (
    typeof triggers !== 'string' &&
    !Array.isArray(triggers) &&
    !isObject(triggers)
  ) {
    addFinding(
      'error',
      'INVALID_WORKFLOW_TRIGGERS',
      'Workflow triggers must be a string, list, or mapping.',
      file
    );

    return;
  }

  const names = getTriggerNames(triggers);

  if (names.includes('pull_request_target')) {
    addFinding(
      'warning',
      'PULL_REQUEST_TARGET_REVIEW',
      'Review pull_request_target for untrusted code execution and token exposure.',
      file
    );
  }

  if (names.includes('workflow_run')) {
    addFinding(
      'warning',
      'WORKFLOW_RUN_TRIGGER_REVIEW',
      'Review workflow_run artifact trust boundaries and privileged follow-up execution.',
      file
    );
  }
}

// =============================================================================
// JOB INSPECTION
// =============================================================================

function inspectJob(jobName, job, file, strict, source) {
  if (!isObject(job)) {
    addFinding(
      'error',
      'INVALID_JOB_STRUCTURE',
      `Job "${jobName}" must be a mapping.`,
      file
    );

    return;
  }

  if (Object.prototype.hasOwnProperty.call(job, 'permissions')) {
    inspectPermissions(
      job.permissions,
      file,
      `Job "${jobName}"`
    );
  }

  if (Object.prototype.hasOwnProperty.call(job, 'uses')) {
    if (typeof job.uses !== 'string' || !job.uses.trim()) {
      addFinding(
        'error',
        'INVALID_REUSABLE_WORKFLOW_TYPE',
        `Reusable workflow reference in job "${jobName}" must be a non-empty string.`,
        file
      );
    } else {
      validateReusableWorkflow(
        job.uses.trim(),
        file,
        strict,
        source
      );
    }

    return;
  }

  if (job.steps === undefined) {
    return;
  }

  if (!Array.isArray(job.steps)) {
    addFinding(
      'error',
      'INVALID_STEPS_STRUCTURE',
      `Job "${jobName}" steps must be an array.`,
      file
    );

    return;
  }

  for (const step of job.steps) {
    inspectStep(step, jobName, file, strict, source);
  }
}

// =============================================================================
// WORKFLOW INSPECTION
// =============================================================================

function inspectWorkflow(document, file, strict, source) {
  result.summary.workflows_scanned++;

  inspectTriggers(document, file);

  inspectPermissions(
    document.permissions,
    file,
    'workflow'
  );

  if (SECRET_REFERENCE_PATTERN.test(source)) {
    addFinding(
      'info',
      'SECRET_USAGE_DETECTED',
      'Workflow references secrets. Verify secret scoping and ensure secrets are never printed.',
      file
    );
  }

  const jobs = document.jobs;

  if (!isObject(jobs) || Object.keys(jobs).length === 0) {
    addFinding(
      'error',
      'INVALID_JOBS_MAPPING',
      'Workflow must define a non-empty jobs mapping.',
      file
    );

    return;
  }

  for (const [jobName, job] of Object.entries(jobs)) {
    inspectJob(
      jobName,
      job,
      file,
      strict,
      source
    );
  }
}

// =============================================================================
// DUPLICATE DEPENDENCY DETECTION
// =============================================================================

function detectDuplicateDependencies() {
  const seen = new Set();

  for (const dependency of result.dependencies) {
    const key = JSON.stringify([
      dependency.kind,
      dependency.name,
      dependency.reference,
      dependency.file,
    ]);

    if (seen.has(key)) {
      addFinding(
        'info',
        'DUPLICATE_DEPENDENCY',
        'The same dependency is referenced more than once in this workflow.',
        path.join(options.root, dependency.file),
        dependency.name,
        dependency.line
      );
    } else {
      seen.add(key);
    }
  }
}

// =============================================================================
// AUDIT ORCHESTRATION
// =============================================================================

function audit() {
  const workflows = discoverWorkflows(
    options.workflowDirectory,
    options.root
  );

  result.summary.workflows_discovered = workflows.length;

  if (workflows.length === 0) {
    addFinding(
      'error',
      'NO_WORKFLOWS_FOUND',
      `No GitHub Actions workflows found in ${toRelative(options.workflowDirectory)}.`,
      options.workflowDirectory
    );

    finalizeResult();
    return;
  }

  for (const file of workflows) {
    const loaded = loadWorkflow(file);

    if (!loaded) {
      continue;
    }

    inspectWorkflow(
      loaded.data,
      file,
      options.strict,
      loaded.source
    );
  }

  detectDuplicateDependencies();
  finalizeResult();
}

// =============================================================================
// REPORT DESTINATION VALIDATION
// =============================================================================

function validateReportDestination(outputPath) {
  const target = path.resolve(options.root, outputPath);

  if (!isInside(target, options.root) || target === options.root) {
    throw new Error('Report output must be a file inside the repository.');
  }

  if (hasSymlinkComponent(target, options.root)) {
    throw new Error('Report destination path contains a symbolic link.');
  }

  if (fs.existsSync(target)) {
    const stat = fs.lstatSync(target);

    if (stat.isSymbolicLink() || !stat.isFile()) {
      throw new Error('Report destination must be a regular non-symlink file.');
    }
  }

  return target;
}

function writeReport(outputPath) {
  const target = validateReportDestination(outputPath);
  const parent = path.dirname(target);

  fs.mkdirSync(parent, {
    recursive: true,
  });

  if (hasSymlinkComponent(target, options.root)) {
    throw new Error('Report path became unsafe after directory creation.');
  }

  const content = JSON.stringify(result, null, 2) + '\n';
  const bytes = Buffer.byteLength(content, 'utf8');

  if (bytes > MAX_REPORT_SIZE) {
    throw new Error(
      `Report exceeds the ${MAX_REPORT_SIZE}-byte size limit.`
    );
  }

  const descriptor = fs.mkdtempSync(
    path.join(parent, '.workflow-dependencies-')
  );

  const temporary = path.join(
    descriptor,
    `report-${crypto.randomUUID()}.tmp`
  );

  try {
    fs.writeFileSync(temporary, content, {
      encoding: 'utf8',
      flag: 'wx',
      mode: 0o600,
    });

    if (hasSymlinkComponent(target, options.root)) {
      throw new Error('Report destination path changed during writing.');
    }

    fs.renameSync(temporary, target);
  } finally {
    try {
      fs.rmSync(descriptor, {
        recursive: true,
        force: true,
      });
    } catch {
      // Preserve the original report error if cleanup fails.
    }
  }

  process.stderr.write(
    `JSON report written: ${toRelative(target)}\n`
  );
}

// =============================================================================
// TEXT REPORT
// =============================================================================

function printTextReport() {
  process.stdout.write('\n');
  process.stdout.write('='.repeat(72) + '\n');
  process.stdout.write(' MEDORBITS GLOBAL - GITHUB ACTIONS DEPENDENCY AUDIT\n');
  process.stdout.write('='.repeat(72) + '\n');

  process.stdout.write(`Repository:          ${result.repository}\n`);
  process.stdout.write(`Generated:           ${result.generated_at}\n`);
  process.stdout.write(`Version:             ${result.version}\n`);
  process.stdout.write(`Workflows discovered:${String(result.summary.workflows_discovered).padStart(7)}\n`);
  process.stdout.write(`Workflows scanned:   ${String(result.summary.workflows_scanned).padStart(7)}\n`);
  process.stdout.write(`Dependencies:        ${String(result.summary.dependencies_scanned).padStart(7)}\n`);

  process.stdout.write('-'.repeat(72) + '\n');
  process.stdout.write(`Errors:              ${String(result.summary.errors).padStart(7)}\n`);
  process.stdout.write(`Warnings:            ${String(result.summary.warnings).padStart(7)}\n`);
  process.stdout.write(`Informational:       ${String(result.summary.info).padStart(7)}\n`);

  if (Object.keys(result.dependency_types).length > 0) {
    process.stdout.write('\nDEPENDENCY INVENTORY\n');

    for (const [kind, count] of Object.entries(result.dependency_types)) {
      process.stdout.write(`  ${kind.padEnd(32)} ${count}\n`);
    }
  }

  if (result.findings.length > 0) {
    process.stdout.write('\nFINDINGS\n');

    for (const finding of result.findings) {
      const location = finding.line
        ? `${finding.file}:${finding.line}`
        : finding.file;

      process.stdout.write(
        `\n[${finding.severity.toUpperCase()}] ` +
        `${finding.code} - ${location}\n`
      );

      process.stdout.write(`  ${finding.message}\n`);

      if (finding.dependency) {
        process.stdout.write(`  Dependency: ${finding.dependency}\n`);
      }
    }
  }

  if (result.skipped_files.length > 0) {
    process.stdout.write('\nSKIPPED FILES\n');

    for (const file of result.skipped_files) {
      process.stdout.write(`  ${file}\n`);
    }
  }

  process.stdout.write('\n');
  process.stdout.write('='.repeat(72) + '\n');
  process.stdout.write(
    `RESULT: ${result.summary.passed ? 'PASSED' : 'FAILED'}\n`
  );
  process.stdout.write('='.repeat(72) + '\n');
}

// =============================================================================
// CLI
// =============================================================================

function printHelp() {
  process.stdout.write(`
MedOrbits GitHub Actions Workflow Dependency Auditor

Usage:
  node .github/scripts/check-workflow-dependencies.js [options]

Options:
  --root PATH             Repository root (default: current directory)
  --workflow-dir PATH     Workflow directory relative to repository root
  --strict                Treat non-SHA references as errors
  --json                  Print machine-readable JSON
  --report PATH           Write JSON report inside repository
  --quiet                 Suppress standard output
  --version               Print version
  --help, -h              Show this help

Examples:
  node .github/scripts/check-workflow-dependencies.js
  node .github/scripts/check-workflow-dependencies.js --strict
  node .github/scripts/check-workflow-dependencies.js --json
  node .github/scripts/check-workflow-dependencies.js --root . --workflow-dir .github/workflows
  node .github/scripts/check-workflow-dependencies.js --report .github/reports/workflow-dependencies.json
`);
}

function parseArguments(argv) {
  const parsed = {
    root: process.cwd(),
    workflowDirectory: null,
    strict: false,
    json: false,
    report: null,
    quiet: false,
  };

  for (let index = 0; index < argv.length; index++) {
    const argument = argv[index];

    if (argument === '--strict') {
      parsed.strict = true;
      continue;
    }

    if (argument === '--json') {
      parsed.json = true;
      continue;
    }

    if (argument === '--quiet') {
      parsed.quiet = true;
      continue;
    }

    if (argument === '--help' || argument === '-h') {
      printHelp();
      process.exit(0);
    }

    if (argument === '--version') {
      process.stdout.write(`${VERSION}\n`);
      process.exit(0);
    }

    if (
      argument === '--root' ||
      argument === '--workflow-dir' ||
      argument === '--report'
    ) {
      const value = argv[index + 1];

      if (!value || value.startsWith('--')) {
        throw new Error(`${argument} requires a value.`);
      }

      index++;

      if (argument === '--root') {
        parsed.root = value;
      } else if (argument === '--workflow-dir') {
        parsed.workflowDirectory = value;
      } else {
        parsed.report = value;
      }

      continue;
    }

    throw new Error(`Unknown argument: ${argument}`);
  }

  parsed.root = path.resolve(parsed.root);

  if (!fs.existsSync(parsed.root)) {
    throw new Error(`Repository root does not exist: ${parsed.root}`);
  }

  const rootStat = fs.lstatSync(parsed.root);

  if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) {
    throw new Error('Repository root must be a real directory.');
  }

  parsed.root = fs.realpathSync(parsed.root);

  const workflowValue =
    parsed.workflowDirectory || DEFAULT_WORKFLOW_DIR;

  parsed.workflowDirectory = path.resolve(
    parsed.root,
    workflowValue
  );

  if (!isInside(parsed.workflowDirectory, parsed.root)) {
    throw new Error('Workflow directory must remain inside repository root.');
  }

  return parsed;
}

// =============================================================================
// MAIN
// =============================================================================

function main() {
  options = parseArguments(process.argv.slice(2));

  result = createResult(options.root);

  audit();

  if (options.report) {
    writeReport(options.report);
  }

  if (!options.quiet) {
    if (options.json) {
      process.stdout.write(
        JSON.stringify(result, null, 2) + '\n'
      );
    } else {
      printTextReport();
    }
  }

  process.exitCode = result.summary.errors > 0 ? 1 : 0;
}

try {
  main();
} catch (error) {
  if (error && error.name === 'AbortError') {
    process.stderr.write('Operation interrupted.\n');
    process.exitCode = 130;
  } else {
    process.stderr.write(
      `[workflow-dependency-auditor] ERROR: ${
        error instanceof Error ? error.message : String(error)
      }\n`
    );

    process.exitCode = 2;
  }
}
