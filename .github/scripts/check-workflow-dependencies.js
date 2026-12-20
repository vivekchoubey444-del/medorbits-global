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
//   1.0.0
//
// Policy:
//   MO-GITHUB-WORKFLOW-DEPENDENCIES-001
//
// Runtime:
//   Node.js >=20
//
// PURPOSE
//   - Recognize and validate GitHub Actions workflow dependencies.
//   - Detect unpinned and mutable action references.
//   - Inspect reusable workflows and local actions.
//   - Detect duplicate YAML mapping keys.
//   - Inspect workflow and job permissions.
//   - Generate JSON dependency reports.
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
//   node .github/scripts/check-workflow-dependencies.js --report ci-reports/workflow-dependencies.json
//
// =============================================================================

const fs = require('node:fs');
const path = require('node:path');
const process = require('node:process');

let YAML;

try {
  YAML = require('yaml');
} catch {
  process.stderr.write(
    'ERROR: Missing dependency. Run: npm install --save-dev yaml\n'
  );
  process.exit(2);
}

const VERSION = '1.0.0';
const POLICY = 'MO-GITHUB-WORKFLOW-DEPENDENCIES-001';

const ROOT = process.cwd();
const WORKFLOW_DIR = path.join(ROOT, '.github', 'workflows');

const EXCLUDED = new Set([
  '.git',
  'node_modules',
  'vendor',
  'dist',
  'build',
  'coverage',
]);

const SHA = /^[a-fA-F0-9]{40}$/;
const SEMVER = /^v?\d+\.\d+(?:\.\d+)?(?:[-+][A-Za-z0-9.-]+)?$/;

const ACTION_REF =
  /^([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)(\/[^@\s]+)?@([^@\s]+)$/;

const REUSABLE_REF =
  /^([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)\/([^@\s]+\.ya?ml)@([^@\s]+)$/i;

const PERMISSIONS = new Set([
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

const PERMISSION_VALUES = new Set([
  'read',
  'write',
  'none',
]);

const result = {
  schema_version: '1.0.0',
  tool: 'medorbits-workflow-dependency-auditor-js',
  policy: POLICY,
  version: VERSION,
  repository: ROOT,
  generated_at: new Date().toISOString(),
  summary: {
    workflows_scanned: 0,
    dependencies_scanned: 0,
    errors: 0,
    warnings: 0,
    info: 0,
    passed: true,
  },
  dependencies: [],
  findings: [],
};

function addFinding(
  severity,
  code,
  message,
  file,
  dependency = null
) {
  result.findings.push({
    severity,
    code,
    message,
    file: path.relative(ROOT, file).split(path.sep).join('/'),
    dependency,
  });
}

function addDependency(
  kind,
  name,
  reference,
  file,
  pinned = false,
  local = false
) {
  result.dependencies.push({
    kind,
    name,
    reference,
    file: path.relative(ROOT, file).split(path.sep).join('/'),
    pinned_to_sha: pinned,
    local,
  });
}

function isExpression(value) {
  return /\$\{\{[\s\S]*?\}\}/.test(value);
}

function isMutable(reference) {
  if (SHA.test(reference)) return false;

  const normalized = reference.toLowerCase();

  if (
    [
      'main',
      'master',
      'latest',
      'head',
      'develop',
      'development',
      'stable',
      'nightly',
    ].includes(normalized)
  ) {
    return true;
  }

  if (normalized.startsWith('refs/heads/')) return true;
  if (normalized.startsWith('refs/tags/')) return false;

  return !SEMVER.test(reference);
}

function inside(candidate, parent) {
  const relative = path.relative(parent, candidate);

  return (
    relative === '' ||
    (!relative.startsWith(`..${path.sep}`) &&
      relative !== '..' &&
      !path.isAbsolute(relative))
  );
}

function discoverWorkflows(directory) {
  if (!fs.existsSync(directory)) {
    throw new Error(`Workflow directory not found: ${directory}`);
  }

  if (fs.lstatSync(directory).isSymbolicLink()) {
    throw new Error('Workflow directory cannot be a symbolic link.');
  }

  const workflows = [];

  function walk(current) {
    const entries = fs.readdirSync(current, {
      withFileTypes: true,
    });

    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);

      if (entry.isSymbolicLink()) continue;

      if (entry.isDirectory()) {
        if (!EXCLUDED.has(entry.name)) walk(fullPath);
        continue;
      }

      if (
        entry.isFile() &&
        /\.(yml|yaml)$/i.test(entry.name)
      ) {
        workflows.push(fullPath);
      }
    }
  }

  walk(directory);

  return workflows.sort();
}

function loadWorkflow(file) {
  const source = fs.readFileSync(file, 'utf8');

  const document = YAML.parseDocument(source, {
    uniqueKeys: true,
    prettyErrors: true,
    version: '1.2',
  });

  if (document.errors.length > 0) {
    for (const error of document.errors) {
      addFinding(
        'error',
        'INVALID_YAML',
        error.message,
        file
      );
    }

    return null;
  }

  const data = document.toJS();

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    addFinding(
      'error',
      'INVALID_WORKFLOW_STRUCTURE',
      'Workflow must contain a YAML mapping.',
      file
    );

    return null;
  }

  return data;
}

function validateExternalAction(value, file, strict) {
  if (isExpression(value)) {
    addFinding(
      'warning',
      'DYNAMIC_ACTION_REFERENCE',
      'Action reference contains an expression and cannot be fully verified.',
      file,
      value
    );

    addDependency('dynamic-action', value, value, file);
    return;
  }

  const match = value.match(ACTION_REF);

  if (!match) {
    addFinding(
      'error',
      'INVALID_ACTION_REFERENCE',
      'Expected owner/repository@ref or owner/repository/path@ref.',
      file,
      value
    );
    return;
  }

  const repository = match[1];
  const actionPath = match[2] || '';
  const reference = match[3];

  const pinned = SHA.test(reference);

  addDependency(
    'action',
    `${repository}${actionPath}`,
    reference,
    file,
    pinned
  );

  if (pinned) return;

  addFinding(
    strict ? 'error' : 'warning',
    isMutable(reference)
      ? 'MUTABLE_ACTION_REFERENCE'
      : 'ACTION_NOT_SHA_PINNED',
    `Action reference "${reference}" is not pinned to a full commit SHA.`,
    file,
    value
  );
}

function validateLocalAction(value, file) {
  if (
    path.isAbsolute(value) ||
    value.split(/[\\/]/).includes('..')
  ) {
    addFinding(
      'error',
      'INVALID_LOCAL_ACTION_PATH',
      `Unsafe local action path: ${value}`,
      file,
      value
    );
    return;
  }

  const actionPath = path.resolve(ROOT, value);

  if (!inside(actionPath, ROOT)) {
    addFinding(
      'error',
      'LOCAL_ACTION_OUTSIDE_REPOSITORY',
      `Local action escapes repository: ${value}`,
      file,
      value
    );
    return;
  }

  if (!fs.existsSync(actionPath)) {
    addFinding(
      'error',
      'LOCAL_ACTION_DIRECTORY_MISSING',
      `Local action does not exist: ${value}`,
      file,
      value
    );
    return;
  }

  const stat = fs.lstatSync(actionPath);

  if (stat.isSymbolicLink() || !stat.isDirectory()) {
    addFinding(
      'error',
      'INVALID_LOCAL_ACTION_DIRECTORY',
      `Local action must be a real directory: ${value}`,
      file,
      value
    );
    return;
  }

  const metadata = ['action.yml', 'action.yaml'].some(
    name => {
      const candidate = path.join(actionPath, name);

      return (
        fs.existsSync(candidate) &&
        fs.lstatSync(candidate).isFile() &&
        !fs.lstatSync(candidate).isSymbolicLink()
      );
    }
  );

  if (!metadata) {
    addFinding(
      'error',
      'LOCAL_ACTION_METADATA_MISSING',
      `No action.yml or action.yaml found in ${value}.`,
      file,
      value
    );
  }

  addDependency(
    'local-action',
    value,
    'local',
    file,
    false,
    true
  );
}

function validateReusableWorkflow(value, file, strict) {
  if (value.startsWith('./')) {
    if (value.split(/[\\/]/).includes('..')) {
      addFinding(
        'error',
        'INVALID_LOCAL_WORKFLOW_PATH',
        `Local workflow contains path traversal: ${value}`,
        file,
        value
      );
      return;
    }

    const target = path.resolve(ROOT, value);
    const workflowDirectory = path.resolve(
      ROOT,
      '.github',
      'workflows'
    );

    if (!inside(target, workflowDirectory)) {
      addFinding(
        'error',
        'LOCAL_WORKFLOW_LOCATION',
        'Local reusable workflow must be inside .github/workflows.',
        file,
        value
      );
      return;
    }

    if (!fs.existsSync(target)) {
      addFinding(
        'error',
        'LOCAL_WORKFLOW_MISSING',
        `Local reusable workflow does not exist: ${value}`,
        file,
        value
      );
      return;
    }

    if (
      fs.lstatSync(target).isSymbolicLink() ||
      !fs.lstatSync(target).isFile()
    ) {
      addFinding(
        'error',
        'INVALID_LOCAL_WORKFLOW_FILE',
        `Invalid local reusable workflow file: ${value}`,
        file,
        value
      );
      return;
    }

    addDependency(
      'local-reusable-workflow',
      value,
      'local',
      file,
      false,
      true
    );

    return;
  }

  if (isExpression(value)) {
    addFinding(
      'warning',
      'DYNAMIC_REUSABLE_WORKFLOW',
      'Dynamic reusable workflow reference cannot be fully verified.',
      file,
      value
    );

    addDependency(
      'dynamic-reusable-workflow',
      value,
      value,
      file
    );

    return;
  }

  const match = value.match(REUSABLE_REF);

  if (!match) {
    addFinding(
      'error',
      'INVALID_REUSABLE_WORKFLOW_REFERENCE',
      'Expected owner/repository/path.yml@ref.',
      file,
      value
    );
    return;
  }

  const repository = match[1];
  const workflow = match[2];
  const reference = match[3];

  const pinned = SHA.test(reference);

  addDependency(
    'reusable-workflow',
    `${repository}/${workflow}`,
    reference,
    file,
    pinned
  );

  if (!pinned) {
    addFinding(
      strict ? 'error' : 'warning',
      'REUSABLE_WORKFLOW_NOT_SHA_PINNED',
      `Reusable workflow "${value}" is not pinned to a full commit SHA.`,
      file,
      value
    );
  }
}

function validateDockerAction(value, file, strict) {
  const image = value.slice('docker://'.length);

  if (!image || /\s/.test(image)) {
    addFinding(
      'error',
      'INVALID_DOCKER_ACTION_REFERENCE',
      'Invalid Docker action image reference.',
      file,
      value
    );
    return;
  }

  const pinned = /@sha256:[a-fA-F0-9]{64}$/i.test(image);

  addDependency(
    'docker-action',
    image,
    pinned ? 'sha256-digest' : 'mutable',
    file,
    pinned
  );

  if (!pinned) {
    addFinding(
      strict ? 'error' : 'warning',
      'DOCKER_ACTION_NOT_DIGEST_PINNED',
      'Docker action should use an immutable SHA-256 digest.',
      file,
      value
    );
  }
}

function inspectPermissions(permissions, file, scope) {
  if (permissions === undefined) {
    if (scope === 'workflow') {
      addFinding(
        'warning',
        'WORKFLOW_PERMISSIONS_UNSPECIFIED',
        'Workflow does not explicitly declare GITHUB_TOKEN permissions.',
        file
      );
    }
    return;
  }

  if (permissions === 'read-all') return;

  if (permissions === 'write-all') {
    addFinding(
      'error',
      'WRITE_ALL_PERMISSIONS',
      `${scope} grants write-all permissions.`,
      file
    );
    return;
  }

  if (
    !permissions ||
    typeof permissions !== 'object' ||
    Array.isArray(permissions)
  ) {
    addFinding(
      'error',
      'INVALID_PERMISSIONS_STRUCTURE',
      `${scope} permissions must be a mapping, read-all, or write-all.`,
      file
    );
    return;
  }

  for (const [name, value] of Object.entries(permissions)) {
    if (!PERMISSIONS.has(name)) {
      addFinding(
        'error',
        'UNKNOWN_PERMISSION_SCOPE',
        `Unknown permission scope: ${name}`,
        file
      );
      continue;
    }

    if (!PERMISSION_VALUES.has(value)) {
      addFinding(
        'error',
        'INVALID_PERMISSION_VALUE',
        `Invalid permission value for ${name}: ${String(value)}`,
        file
      );
      continue;
    }

    if (value === 'write') {
      addFinding(
        'info',
        'WRITE_PERMISSION_REVIEW',
        `${scope} requests write permission for ${name}.`,
        file
      );
    }
  }
}

function inspectWorkflow(document, file, strict) {
  result.summary.workflows_scanned++;

  if (
    !Object.prototype.hasOwnProperty.call(document, 'on')
  ) {
    addFinding(
      'warning',
      'WORKFLOW_TRIGGERS_UNSPECIFIED',
      'Workflow does not declare an on trigger.',
      file
    );
  }

  if (
    !document.jobs ||
    typeof document.jobs !== 'object' ||
    Array.isArray(document.jobs) ||
    Object.keys(document.jobs).length === 0
  ) {
    addFinding(
      'error',
      'INVALID_JOBS_MAPPING',
      'Workflow must define a non-empty jobs mapping.',
      file
    );

    return;
  }

  inspectPermissions(document.permissions, file, 'workflow');

  const triggers = document.on;

  const triggerNames = Array.isArray(triggers)
    ? triggers
    : typeof triggers === 'string'
      ? [triggers]
      : triggers && typeof triggers === 'object'
        ? Object.keys(triggers)
        : [];

  if (triggerNames.includes('pull_request_target')) {
    addFinding(
      'warning',
      'PULL_REQUEST_TARGET_REVIEW',
      'Review pull_request_target for untrusted code execution and token exposure.',
      file
    );
  }

  for (const [jobName, job] of Object.entries(document.jobs)) {
    if (!job || typeof job !== 'object' || Array.isArray(job)) {
      addFinding(
        'error',
        'INVALID_JOB_STRUCTURE',
        `Job ${jobName} must be a mapping.`,
        file
      );
      continue;
    }

    inspectPermissions(
      job.permissions,
      file,
      `job ${jobName}`
    );

    if (typeof job.uses === 'string') {
      validateReusableWorkflow(job.uses.trim(), file, strict);
      continue;
    }

    if (job.uses !== undefined) {
      addFinding(
        'error',
        'INVALID_REUSABLE_WORKFLOW_TYPE',
        `Job ${jobName} uses must be a string.`,
        file
      );
    }

    if (job.steps === undefined) continue;

    if (!Array.isArray(job.steps)) {
      addFinding(
        'error',
        'INVALID_STEPS_STRUCTURE',
        `Job ${jobName} steps must be an array.`,
        file
      );
      continue;
    }

    for (const step of job.steps) {
      if (!step || typeof step !== 'object' || Array.isArray(step)) {
        addFinding(
          'error',
          'INVALID_STEP_STRUCTURE',
          `Job ${jobName} contains an invalid step.`,
          file
        );
        continue;
      }

      if (step.uses === undefined) continue;

      if (typeof step.uses !== 'string' || !step.uses.trim()) {
        addFinding(
          'error',
          'INVALID_ACTION_REFERENCE_TYPE',
          `Job ${jobName} contains an invalid uses value.`,
          file
        );
        continue;
      }

      const uses = step.uses.trim();

      if (uses.startsWith('./')) {
        validateLocalAction(uses, file);
      } else if (uses.startsWith('docker://')) {
        validateDockerAction(uses, file, strict);
      } else {
        validateExternalAction(uses, file, strict);
      }
    }
  }
}

function detectDuplicates() {
  const seen = new Set();

  for (const dependency of result.dependencies) {
    const key = [
      dependency.kind,
      dependency.name,
      dependency.reference,
      dependency.file,
    ].join('|');

    if (seen.has(key)) {
      addFinding(
        'info',
        'DUPLICATE_DEPENDENCY',
        'The same dependency is referenced more than once.',
        path.join(ROOT, dependency.file),
        dependency.name
      );
    }

    seen.add(key);
  }
}

function audit(strict) {
  const workflows = discoverWorkflows(WORKFLOW_DIR);

  if (workflows.length === 0) {
    addFinding(
      'error',
      'NO_WORKFLOWS_FOUND',
      'No GitHub Actions workflows were found.',
      WORKFLOW_DIR
    );

    return;
  }

  for (const file of workflows) {
    const document = loadWorkflow(file);

    if (document) {
      inspectWorkflow(document, file, strict);
    }
  }

  result.summary.dependencies_scanned = result.dependencies.length;

  detectDuplicates();

  result.findings.sort((a, b) =>
    a.file.localeCompare(b.file) ||
    a.code.localeCompare(b.code)
  );

  result.dependencies.sort((a, b) =>
    a.file.localeCompare(b.file) ||
    a.name.localeCompare(b.name)
  );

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
}

function parseArguments(argv) {
  const options = {
    strict: false,
    json: false,
    report: null,
    quiet: false,
  };

  for (let index = 0; index < argv.length; index++) {
    const argument = argv[index];

    if (argument === '--strict') {
      options.strict = true;
    } else if (argument === '--json') {
      options.json = true;
    } else if (argument === '--quiet') {
      options.quiet = true;
    } else if (argument === '--report') {
      options.report = argv[++index];

      if (!options.report) {
        throw new Error('--report requires a file path.');
      }
    } else if (argument === '--help' || argument === '-h') {
      process.stdout.write(
        'Usage: node check-workflow-dependencies.js ' +
        '[--strict] [--json] [--report FILE] [--quiet]\n'
      );
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${argument}`);
    }
  }

  return options;
}

function writeReport(output) {
  const target = path.resolve(ROOT, output);

  if (!inside(target, ROOT)) {
    throw new Error('Report must remain inside the repository.');
  }

  if (fs.existsSync(target) && fs.lstatSync(target).isSymbolicLink()) {
    throw new Error('Report destination cannot be a symbolic link.');
  }

  const parent = path.dirname(target);

  fs.mkdirSync(parent, { recursive: true });

  const temporary = `${target}.tmp`;

  fs.writeFileSync(
    temporary,
    JSON.stringify(result, null, 2) + '\n',
    { encoding: 'utf8', flag: 'w' }
  );

  fs.renameSync(temporary, target);
}

function printTextReport() {
  process.stdout.write('\n');
  process.stdout.write('='.repeat(72) + '\n');
  process.stdout.write(' MEDORBITS - GITHUB ACTIONS DEPENDENCY AUDIT\n');
  process.stdout.write('='.repeat(72) + '\n');

  process.stdout.write(`Workflows scanned: ${result.summary.workflows_scanned}\n`);
  process.stdout.write(`Dependencies:      ${result.summary.dependencies_scanned}\n`);
  process.stdout.write(`Errors:            ${result.summary.errors}\n`);
  process.stdout.write(`Warnings:          ${result.summary.warnings}\n`);
  process.stdout.write(`Information:       ${result.summary.info}\n`);

  for (const finding of result.findings) {
    process.stdout.write(
      `\n[${finding.severity.toUpperCase()}] ` +
      `${finding.code} - ${finding.file}\n`
    );

    process.stdout.write(`  ${finding.message}\n`);
  }

  process.stdout.write('\n');
  process.stdout.write(
    result.summary.passed
      ? 'RESULT: PASSED\n'
      : 'RESULT: FAILED\n'
  );

  process.stdout.write('='.repeat(72) + '\n');
}

function main() {
  const options = parseArguments(process.argv.slice(2));

  audit(options.strict);

  if (options.report) {
    writeReport(options.report);
  }

  if (!options.quiet) {
    if (options.json) {
      process.stdout.write(JSON.stringify(result, null, 2) + '\n');
    } else {
      printTextReport();
    }
  }

  process.exitCode = result.summary.errors > 0 ? 1 : 0;
}

try {
  main();
} catch (error) {
  process.stderr.write(`ERROR: ${error.message}\n`);
  process.exitCode = 2;
}
