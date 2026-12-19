#!/usr/bin/env node

'use strict';

/**
 * MEDORBITS GLOBAL -- CONFIGURATION VALIDATOR
 *
 * File: /mobile/scripts/check-config.mjs
 * Version: 3.2.2
 *
 * Purpose:
 * - Validate mobile package metadata.
 * - Validate application configuration.
 * - Check Capacitor configuration.
 * - Check required project files.
 * - Validate production API URL.
 * - Detect unsafe environment settings.
 *
 * Usage:
 *   node scripts/check-config.mjs
 *   node scripts/check-config.mjs --production
 *   node scripts/check-config.mjs --strict
 *   node scripts/check-config.mjs --json
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.resolve(SCRIPT_DIR, '..');

const FLAGS = new Set(process.argv.slice(2));

const IS_PRODUCTION =
  FLAGS.has('--production') ||
  process.env.APP_ENV === 'production' ||
  process.env.NODE_ENV === 'production';

const STRICT_MODE = FLAGS.has('--strict');
const JSON_OUTPUT = FLAGS.has('--json');

const EXPECTED = Object.freeze({
  name: 'medorbits-mobile',
  version: '3.2.2',
  appId: 'com.medorbits.global',
  appName: 'MedOrbits',
  apiBaseUrl: 'https://medorbits.in/api',
  capacitorMajor: 7,
});

const REQUIRED_FILES = Object.freeze([
  'package.json',
  'manifest.json',
  'capacitor.config.ts',
  'tsconfig.json',
  'eslint.config.js',
  '.gitignore',
  '.env.example',
  'src/README.md',
  'src/config.js',
  'src/platform.js',
  'src/network.js',
  'src/mobile-bridge.js',
  'src/api-client.js',
  'src/external-navigation.js',
  'src/app-lifecycle.js',
  'www/index.html',
  'www/README.md',
  'tests/README.md',
]);

const results = {
  errors: [],
  warnings: [],
  passed: [],
};

function addError(message) {
  results.errors.push(message);
}

function addWarning(message) {
  results.warnings.push(message);
}

function addPassed(message) {
  results.passed.push(message);
}

function resolveFile(relativePath) {
  return path.join(MOBILE_ROOT, relativePath);
}

function fileExists(relativePath) {
  return fs.existsSync(resolveFile(relativePath));
}

function readJson(relativePath) {
  const filePath = resolveFile(relativePath);

  if (!fileExists(relativePath)) {
    addError(`Missing required file: ${relativePath}`);
    return null;
  }

  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (error) {
    addError(
      `Invalid JSON in ${relativePath}: ${error.message}`,
    );

    return null;
  }
}

function checkRequiredFiles() {
  for (const relativePath of REQUIRED_FILES) {
    if (fileExists(relativePath)) {
      addPassed(`Required file exists: ${relativePath}`);
    } else {
      addError(`Missing required file: ${relativePath}`);
    }
  }
}

function checkPackage() {
  const pkg = readJson('package.json');

  if (!pkg) {
    return;
  }

  if (pkg.name !== EXPECTED.name) {
    addError(
      `Expected package name "${EXPECTED.name}", received "${pkg.name}".`,
    );
  } else {
    addPassed('Package name is valid.');
  }

  if (pkg.version !== EXPECTED.version) {
    addWarning(
      `Package version differs from expected ${EXPECTED.version}.`,
    );
  } else {
    addPassed('Package version is valid.');
  }

  if (pkg.type !== 'module') {
    addError('package.json must declare "type": "module".');
  } else {
    addPassed('ESM module configuration is enabled.');
  }

  if (
    typeof pkg.engines?.node !== 'string' ||
    !pkg.engines.node.includes('22.19.0')
  ) {
    addWarning('Review the configured Node.js engine requirement.');
  }

  if (
    pkg.packageManager !== 'npm@10.9.0'
  ) {
    addWarning('Expected package manager metadata: npm@10.9.0.');
  }

  const capacitorPackages = [
    '@capacitor/core',
    '@capacitor/android',
    '@capacitor/ios',
    '@capacitor/cli',
  ];

  for (const dependency of capacitorPackages) {
    const version =
      pkg.dependencies?.[dependency] ??
      pkg.devDependencies?.[dependency];

    if (!version) {
      addError(`Missing Capacitor dependency: ${dependency}`);
      continue;
    }

    if (!String(version).startsWith('^7.')) {
      addWarning(
        `${dependency} is not configured with a Capacitor 7 version range.`,
      );
    } else {
      addPassed(`${dependency} is configured.`);
    }
  }

  if (!pkg.scripts?.typecheck) {
    addWarning('Missing npm script: typecheck.');
  }

  if (!pkg.scripts?.lint) {
    addWarning('Missing npm script: lint.');
  }

  if (!pkg.scripts?.test) {
    addWarning('Missing npm script: test.');
  }
}

function checkManifest() {
  const manifest = readJson('manifest.json');

  if (!manifest) {
    return;
  }

  if (manifest.name !== EXPECTED.name) {
    addError('manifest.json package name does not match package.json.');
  } else {
    addPassed('Manifest package name matches.');
  }

  if (manifest.version !== EXPECTED.version) {
    addWarning('Manifest version differs from expected application version.');
  }

  const appId =
    manifest.application?.app_id ??
    manifest.app?.app_id ??
    manifest.appId;

  if (appId && appId !== EXPECTED.appId) {
    addError('Manifest application ID is inconsistent.');
  }

  if (!appId) {
    addWarning('Manifest application ID was not found at expected paths.');
  } else {
    addPassed('Manifest application ID is valid.');
  }
}

function checkCapacitorConfig() {
  const configPath = resolveFile('capacitor.config.ts');

  if (!fs.existsSync(configPath)) {
    return;
  }

  let source;

  try {
    source = fs.readFileSync(configPath, 'utf8');
  } catch (error) {
    addError(`Cannot read Capacitor config: ${error.message}`);
    return;
  }

  const requiredPatterns = [
    {
      pattern: /appId\s*:\s*['"]com\.medorbits\.global['"]/,
      message: 'Capacitor appId is valid.',
      error: 'Capacitor appId is missing or incorrect.',
    },
    {
      pattern: /appName\s*:\s*['"]MedOrbits['"]/,
      message: 'Capacitor appName is valid.',
      error: 'Capacitor appName is missing or incorrect.',
    },
    {
      pattern: /webDir\s*:\s*['"]www['"]/,
      message: 'Capacitor webDir is configured as www.',
      error: 'Capacitor webDir must be www.',
    },
  ];

  for (const item of requiredPatterns) {
    if (item.pattern.test(source)) {
      addPassed(item.message);
    } else {
      addError(item.error);
    }
  }

  if (/cleartext\s*:\s*true/.test(source)) {
    addError('Cleartext network traffic must not be enabled.');
  }

  if (/allowMixedContent\s*:\s*true/.test(source)) {
    addError('Mixed content must not be enabled.');
  }

  if (/webContentsDebuggingEnabled\s*:\s*true/.test(source)) {
    addWarning('WebView debugging is enabled in Capacitor configuration.');
  }
}

function checkEnvironmentExample() {
  const relativePath = '.env.example';

  if (!fileExists(relativePath)) {
    return;
  }

  const content = fs.readFileSync(
    resolveFile(relativePath),
    'utf8',
  );

  const requiredVariables = [
    'APP_NAME',
    'APP_VERSION',
    'APP_ENV',
    'API_BASE_URL',
  ];

  for (const variable of requiredVariables) {
    const pattern = new RegExp(
      `^\\s*${variable}\\s*=`,
      'm',
    );

    if (pattern.test(content)) {
      addPassed(`Environment example includes ${variable}.`);
    } else {
      addWarning(
        `Environment example does not define ${variable}.`,
      );
    }
  }

  if (
    /^\\s*(?:API_KEY|SECRET_KEY|PRIVATE_KEY|PASSWORD)\\s*=\\s*[^#\s]/im.test(
      content,
    )
  ) {
    addError(
      '.env.example appears to contain a populated secret value.',
    );
  }
}

function checkProductionEnvironment() {
  const apiUrl =
    process.env.API_BASE_URL ??
    process.env.VITE_API_BASE_URL ??
    EXPECTED.apiBaseUrl;

  let parsed;

  try {
    parsed = new URL(apiUrl);
  } catch {
    addError('Production API_BASE_URL must be a valid absolute URL.');
    return;
  }

  if (parsed.protocol !== 'https:') {
    addError('Production API_BASE_URL must use HTTPS.');
  } else {
    addPassed('Production API uses HTTPS.');
  }

  if (parsed.username || parsed.password) {
    addError('Production API URL must not contain credentials.');
  }

  if (
    process.env.ENABLE_DEBUG_TOOLS === 'true' ||
    process.env.ENABLE_DEBUG_TOOLS === '1'
  ) {
    addError('Debug tools must be disabled in production.');
  }

  if (
    process.env.ENABLE_LOGGING === 'true' ||
    process.env.ENABLE_LOGGING === '1'
  ) {
    addWarning(
      'Production logging is enabled. Confirm that logs cannot expose personal data.',
    );
  }
}

function checkNativeProjectDirectories() {
  const nativeDirectories = [
    'android',
    'ios',
  ];

  for (const directory of nativeDirectories) {
    if (fileExists(directory)) {
      addPassed(`Native project directory exists: ${directory}`);
    } else {
      addWarning(
        `Native project directory not found: ${directory}. Run Capacitor synchronization when ready.`,
      );
    }
  }
}

function checkBuildOutput() {
  if (fileExists('www/index.html')) {
    addPassed('Capacitor web entry point exists.');
  } else {
    addError('Missing Capacitor web entry point: www/index.html.');
  }

  if (fileExists('dist')) {
    addWarning(
      'A dist directory exists. Confirm that Capacitor webDir and build output are aligned.',
    );
  }
}

function printHumanReport() {
  console.log('\nMEDORBITS GLOBAL -- MOBILE CONFIGURATION CHECK');
  console.log('='.repeat(52));
  console.log(`Project: ${EXPECTED.name}`);
  console.log(`Version: ${EXPECTED.version}`);
  console.log(`Environment: ${IS_PRODUCTION ? 'production' : 'development/default'}`);
  console.log(`Root: ${MOBILE_ROOT}`);

  console.log('\nPASSED');
  console.log('-'.repeat(52));

  for (const message of results.passed) {
    console.log(`  PASS  ${message}`);
  }

  console.log('\nWARNINGS');
  console.log('-'.repeat(52));

  if (results.warnings.length === 0) {
    console.log('  None');
  }

  for (const message of results.warnings) {
    console.log(`  WARN  ${message}`);
  }

  console.log('\nERRORS');
  console.log('-'.repeat(52));

  if (results.errors.length === 0) {
    console.log('  None');
  }

  for (const message of results.errors) {
    console.log(`  FAIL  ${message}`);
  }

  console.log('\nSUMMARY');
  console.log('-'.repeat(52));
  console.log(`Passed:   ${results.passed.length}`);
  console.log(`Warnings: ${results.warnings.length}`);
  console.log(`Errors:   ${results.errors.length}`);

  const failed =
    results.errors.length > 0 ||
    (STRICT_MODE && results.warnings.length > 0);

  console.log(
    `Status: ${failed ? 'FAILED' : 'PASSED'}`,
  );

  console.log('='.repeat(52));
}

function printJsonReport() {
  const failed =
    results.errors.length > 0 ||
    (STRICT_MODE && results.warnings.length > 0);

  console.log(JSON.stringify({
    project: EXPECTED.name,
    version: EXPECTED.version,
    environment: IS_PRODUCTION ? 'production' : 'development/default',
    status: failed ? 'failed' : 'passed',
    passed: results.passed,
    warnings: results.warnings,
    errors: results.errors,
    summary: {
      passed: results.passed.length,
      warnings: results.warnings.length,
      errors: results.errors.length,
    },
  }, null, 2));
}

function runChecks() {
  checkRequiredFiles();
  checkPackage();
  checkManifest();
  checkCapacitorConfig();
  checkEnvironmentExample();
  checkBuildOutput();
  checkNativeProjectDirectories();

  if (IS_PRODUCTION) {
    checkProductionEnvironment();
  }

  if (JSON_OUTPUT) {
    printJsonReport();
  } else {
    printHumanReport();
  }

  const failed =
    results.errors.length > 0 ||
    (STRICT_MODE && results.warnings.length > 0);

  if (failed) {
    process.exitCode = 1;
  }
}

runChecks();
