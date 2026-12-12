#!/usr/bin/env node

/**
 * MedOrbits -- Enterprise JSON & JSON Schema Validator
 * File: tools/validate-json.js
 *
 * Requirements:
 *   Node.js >= 22
 *   Git
 *   ajv >= 8
 *   ajv-formats >= 3
 *
 * Features:
 *   - JSON syntax validation
 *   - JSON Schema Draft 2020-12 validation
 *   - Local $ref resolution
 *   - Schema discovery and registration
 *   - Detailed validation diagnostics
 *   - Git-aware file selection
 *   - Symbolic-link protection
 *   - Repository path protection
 *   - CI-compatible exit codes
 *
 * Usage:
 *   node tools/validate-json.js
 *   node tools/validate-json.js --all
 *   node tools/validate-json.js --staged
 *   node tools/validate-json.js --changed
 *   node tools/validate-json.js --strict
 *   node tools/validate-json.js --help
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SCRIPT_DIR, '..');

const MAX_BUFFER = 50 * 1024 * 1024;
const SCHEMA_DIR = path.join(ROOT, 'api', 'schemas');

const EXIT = Object.freeze({
  SUCCESS: 0,
  VALIDATION_FAILED: 1,
  EXECUTION_ERROR: 2
});

const SCHEMA_PATTERN = /(?:^|[/\\])schemas[/\\].+\.schema\.json$/i;

const ajv = new Ajv2020({
  allErrors: true,
  strict: true,
  validateSchema: true,
  verbose: true,
  messages: true,
  strictSchema: true,
  allowUnionTypes: false
});

addFormats(ajv);

const schemaRegistry = new Map();
const validationCache = new Map();

function printHelp() {
  console.log(`
MedOrbits Enterprise JSON Validator

Usage:
  node tools/validate-json.js [options]

Options:
  --all       Validate tracked and untracked JSON files.
  --staged    Validate staged JSON files.
  --changed   Validate changed tracked JSON files.
  --strict    Reject empty JSON files.
  --help      Display help.

Validation:
  1. JSON syntax
  2. Draft 2020-12 schema validation
  3. Local schema references
  4. Data structure validation
  5. Required properties and types

Default:
  Validate all Git-tracked JSON files.

Examples:
  node tools/validate-json.js
  node tools/validate-json.js --all
  node tools/validate-json.js --staged
  node tools/validate-json.js --changed
`);
}

function runGit(args) {
  const result = spawnSync('git', args, {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: MAX_BUFFER,
    windowsHide: true,
    shell: false
  });

  if (result.error) {
    throw new Error(`Git execution failed: ${result.error.message}`);
  }

  if (result.signal) {
    throw new Error(`Git terminated: ${result.signal}`);
  }

  return result;
}

function assertGitRepository() {
  const result = runGit(['rev-parse', '--show-toplevel']);

  if (result.status !== 0) {
    throw new Error(
      result.stderr.trim() || 'Not inside a Git repository.'
    );
  }

  const gitRoot = path.resolve(result.stdout.trim());

  if (gitRoot !== ROOT) {
    throw new Error(
      `Repository root mismatch.\nExpected: ${ROOT}\nActual: ${gitRoot}`
    );
  }
}

function parseGitPaths(output) {
  return [...new Set(
    output
      .split('\0')
      .filter(Boolean)
      .filter(file => file.toLowerCase().endsWith('.json'))
  )].sort();
}

function getGitFiles(args, message) {
  const result = runGit(args);

  if (result.status !== 0) {
    throw new Error(result.stderr.trim() || message);
  }

  return parseGitPaths(result.stdout);
}

function getTrackedJsonFiles() {
  return getGitFiles(
    ['ls-files', '-z'],
    'Unable to list tracked files.'
  );
}

function getAllJsonFiles() {
  return getGitFiles(
    [
      'ls-files',
      '--cached',
      '--others',
      '--exclude-standard',
      '-z'
    ],
    'Unable to list repository files.'
  );
}

function getStagedJsonFiles() {
  return getGitFiles(
    [
      'diff',
      '--cached',
      '--name-only',
      '--diff-filter=ACMR',
      '-z'
    ],
    'Unable to list staged files.'
  );
}

function getChangedJsonFiles() {
  return getGitFiles(
    [
      'diff',
      'HEAD',
      '--name-only',
      '--diff-filter=ACMR',
      '-z'
    ],
    'Unable to list changed files.'
  );
}

function resolveSafePath(relativePath) {
  if (
    typeof relativePath !== 'string' ||
    !relativePath ||
    path.isAbsolute(relativePath)
  ) {
    throw new Error('Invalid relative path.');
  }

  const absolutePath = path.resolve(ROOT, relativePath);
  const relative = path.relative(ROOT, absolutePath);

  if (
    relative === '' ||
    relative === '..' ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative)
  ) {
    throw new Error('Path outside repository.');
  }

  return absolutePath;
}

function readSafeFile(relativePath) {
  const absolutePath = resolveSafePath(relativePath);

  const stat = fs.lstatSync(absolutePath);

  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw new Error('Not a regular, non-symbolic-link file.');
  }

  return fs.readFileSync(absolutePath, 'utf8').replace(/^\uFEFF/, '');
}

function getLocation(error) {
  const params = error?.instancePath || '';

  return params ? ` [${params}]` : '';
}

function formatSchemaErrors(errors = []) {
  return errors.map(error => {
    const location = getLocation(error);

    return `    ${error.keyword}${location}: ${error.message}`;
  });
}

function loadSchemaFiles(files) {
  let failures = 0;

  for (const relativePath of files) {
    if (!SCHEMA_PATTERN.test(relativePath)) {
      continue;
    }

    try {
      const contents = readSafeFile(relativePath);
      const schema = JSON.parse(contents);

      if (!schema || typeof schema !== 'object' || Array.isArray(schema)) {
        throw new Error('Schema must be a JSON object.');
      }

      if (
        schema.$schema !==
        'https://json-schema.org/draft/2020-12/schema'
      ) {
        throw new Error(
          'Schema must explicitly declare Draft 2020-12.'
        );
      }

      if (typeof schema.$id === 'string') {
        const previous = schemaRegistry.get(schema.$id);

        if (previous) {
          throw new Error(
            `Duplicate schema $id: ${schema.$id}`
          );
        }

        schemaRegistry.set(schema.$id, relativePath);
      }

      ajv.addSchema(schema);

      console.log(`SCHEMA ${relativePath}`);

    } catch (error) {
      failures++;

      console.error(`FAIL SCHEMA ${relativePath}`);
      console.error(`  ${error.message}`);
    }
  }

  return failures;
}

function getDataSchema(relativePath) {
  const normalized = relativePath.replace(/\\/g, '/');

  if (normalized.startsWith('api/schemas/')) {
    return null;
  }

  const basename = path.basename(normalized, '.json');

  const candidates = [
    path.join(SCHEMA_DIR, `${basename}.schema.json`),
    path.join(SCHEMA_DIR, `${basename.replace(/s$/, '')}.schema.json`)
  ];

  for (const candidate of candidates) {
    const relative = path.relative(ROOT, candidate);

    if (!fs.existsSync(candidate)) {
      continue;
    }

    const stat = fs.lstatSync(candidate);

    if (!stat.isFile() || stat.isSymbolicLink()) {
      throw new Error(`Unsafe schema file: ${relative}`);
    }

    return relative;
  }

  return null;
}

function validateFile(relativePath, options) {
  try {
    const contents = readSafeFile(relativePath);

    if (options.strict && contents.trim().length === 0) {
      throw new Error('File is empty.');
    }

    let data;

    try {
      data = JSON.parse(contents);
    } catch (error) {
      console.error(`FAIL JSON ${relativePath}`);
      console.error(`  ${error.message}`);
      return false;
    }

    if (SCHEMA_PATTERN.test(relativePath)) {
      console.log(`PASS JSON ${relativePath}`);
      return true;
    }

    const schemaPath = getDataSchema(relativePath);

    if (!schemaPath) {
      console.log(`PASS JSON ${relativePath} (no matching schema)`);
      return true;
    }

    const schemaContents = readSafeFile(schemaPath);
    const schema = JSON.parse(schemaContents);

    let validate;

    if (schema.$id && ajv.getSchema(schema.$id)) {
      validate = ajv.getSchema(schema.$id);
    } else {
      validate = ajv.compile(schema);
    }

    const valid = validate(data);

    if (!valid) {
      console.error(`FAIL SCHEMA ${relativePath}`);
      console.error(`  Schema: ${schemaPath}`);

      for (const message of formatSchemaErrors(validate.errors)) {
        console.error(message);
      }

      return false;
    }

    console.log(`PASS JSON + SCHEMA ${relativePath}`);
    return true;

  } catch (error) {
    console.error(`FAIL ${relativePath}`);
    console.error(`  ${error.message}`);
    return false;
  }
}

function parseArguments(args) {
  const options = {
    mode: 'tracked',
    strict: true,
    help: false
  };

  const modes = new Set();

  for (const argument of args) {
    switch (argument) {
      case '--help':
      case '-h':
        options.help = true;
        break;

      case '--all':
        modes.add('all');
        break;

      case '--staged':
        modes.add('staged');
        break;

      case '--changed':
        modes.add('changed');
        break;

      case '--strict':
        options.strict = true;
        break;

      default:
        throw new Error(`Unknown argument: ${argument}`);
    }
  }

  if (modes.size > 1) {
    throw new Error(
      'Select only one mode: --all, --staged, or --changed.'
    );
  }

  if (modes.size === 1) {
    options.mode = [...modes][0];
  }

  return options;
}

function getFiles(mode) {
  switch (mode) {
    case 'all':
      return getAllJsonFiles();

    case 'staged':
      return getStagedJsonFiles();

    case 'changed':
      return getChangedJsonFiles();

    default:
      return getTrackedJsonFiles();
  }
}

function main() {
  try {
    const options = parseArguments(process.argv.slice(2));

    if (options.help) {
      printHelp();
      return EXIT.SUCCESS;
    }

    assertGitRepository();

    const files = getFiles(options.mode);

    console.log('================================================');
    console.log('MedOrbits JSON & Schema Validation');
    console.log('================================================');
    console.log(`Repository: ${ROOT}`);
    console.log(`Mode: ${options.mode}`);
    console.log(`Files: ${files.length}`);
    console.log('Schema engine: Ajv Draft 2020-12');
    console.log('Strict mode:', options.strict ? 'ON' : 'OFF');
    console.log('================================================\n');

    const schemaFailures = loadSchemaFiles(files);

    let passed = 0;
    let failed = schemaFailures;

    for (const file of files) {
      if (SCHEMA_PATTERN.test(file)) {
        continue;
      }

      if (validateFile(file, options)) {
        passed++;
      } else {
        failed++;
      }
    }

    console.log('\n================================================');
    console.log('JSON VALIDATION SUMMARY');
    console.log('================================================');
    console.log(`Total files:       ${files.length}`);
    console.log(`Passed:            ${passed}`);
    console.log(`Failed:            ${failed}`);
    console.log(`Schemas registered: ${schemaRegistry.size}`);
    console.log('================================================');

    if (failed > 0) {
      console.error('\nValidation failed.');
      return EXIT.VALIDATION_FAILED;
    }

    console.log('\nAll selected JSON checks passed.');
    return EXIT.SUCCESS;

  } catch (error) {
    console.error(`\nFATAL ERROR: ${error.message}`);
    return EXIT.EXECUTION_ERROR;
  }
}

process.exitCode = main();
