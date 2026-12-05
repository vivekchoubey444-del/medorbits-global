#!/usr/bin/env node
'use strict';

/**
 * MedOrbits npm lockfile consistency validator.
 * Validates root and API manifests without installing dependencies or
 * invoking a shell. It checks lockfile metadata and declared dependency maps.
 */

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const TARGETS = [
  { label: 'Root', directory: '.' },
  { label: 'API', directory: 'api' },
];
const DEPENDENCY_FIELDS = [
  'dependencies',
  'devDependencies',
  'optionalDependencies',
  'peerDependencies',
];

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Error(`${path.relative(ROOT, file)}: ${error.message}`);
  }
}

function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value).sort().map((key) => [key, stable(value[key])]),
    );
  }
  return value;
}

function equalJson(left, right) {
  return JSON.stringify(stable(left || {})) === JSON.stringify(stable(right || {}));
}

function validateTarget(target) {
  const directory = path.resolve(ROOT, target.directory);
  const manifestPath = path.join(directory, 'package.json');
  const lockPath = path.join(directory, 'package-lock.json');

  if (!fs.existsSync(manifestPath)) {
    console.log(`SKIP ${target.label}: package.json not found`);
    return;
  }
  if (!fs.existsSync(lockPath)) {
    throw new Error(`${target.label}: package-lock.json is missing`);
  }

  const manifest = readJson(manifestPath);
  const lock = readJson(lockPath);
  const lockRoot = lock.packages && lock.packages[''];

  if (![2, 3].includes(lock.lockfileVersion)) {
    throw new Error(`${target.label}: unsupported lockfileVersion ${lock.lockfileVersion}`);
  }
  if (!lockRoot) {
    throw new Error(`${target.label}: lockfile is missing packages[""] metadata`);
  }
  if (manifest.name !== lock.name || manifest.name !== lockRoot.name) {
    throw new Error(`${target.label}: package name does not match lockfile metadata`);
  }
  if (manifest.version !== lock.version || manifest.version !== lockRoot.version) {
    throw new Error(`${target.label}: package version does not match lockfile metadata`);
  }

  for (const field of DEPENDENCY_FIELDS) {
    if (!equalJson(manifest[field], lockRoot[field])) {
      throw new Error(`${target.label}: ${field} differs between package.json and package-lock.json`);
    }
  }

  console.log(`PASS ${target.label}: package manifest and lockfile are consistent`);
}

try {
  for (const target of TARGETS) validateTarget(target);
  console.log('All configured npm lockfiles passed validation.');
} catch (error) {
  console.error(`FAIL ${error.message}`);
  process.exitCode = 1;
}
