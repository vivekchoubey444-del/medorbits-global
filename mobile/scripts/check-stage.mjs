#!/usr/bin/env node

'use strict';

/**
 * MEDORBITS GLOBAL -- DEPLOYMENT STAGE VALIDATOR
 *
 * File: /mobile/scripts/check-stage.mjs
 * Version: 3.2.2
 *
 * Responsibilities:
 * - Validate deployment stage.
 * - Check environment consistency.
 * - Validate API endpoints.
 * - Check production security settings.
 * - Verify required environment variables.
 * - Detect development-only configuration.
 * - Produce human-readable or JSON reports.
 *
 * Usage:
 *   node scripts/check-stage.mjs
 *   node scripts/check-stage.mjs development
 *   node scripts/check-stage.mjs staging
 *   node scripts/check-stage.mjs production
 *   node scripts/check-stage.mjs production --strict
 *   node scripts/check-stage.mjs production --json
 *
 * Exit codes:
 *   0 = Validation passed
 *   1 = Validation failed
 *   2 = Invalid command-line arguments
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.resolve(SCRIPT_DIR, '..');

const VALID_STAGES = Object.freeze([
  'development',
  'staging',
  'production',
]);

const EXPECTED = Object.freeze({
  appName: 'MedOrbits',
  appVersion: '3.2.2',
  packageName: 'medorbits-mobile',
  appId: 'com.medorbits.global',
  productionApi: 'https://medorbits.in/api',
});

const args = process.argv.slice(2);

const flags = new Set(
  args.filter((argument) => argument.startsWith('--')),
);

const positionalArgs = args.filter(
  (argument) => !argument.startsWith('--'),
);

const STRICT_MODE = flags.has('--strict');
const JSON_OUTPUT = flags.has('--json');
const ALLOW_LOCAL_API = flags.has('--allow-local-api');

const results = {
  passed: [],
  warnings: [],
  errors: [],
};

function addPassed(message) {
  results.passed.push(message);
}

function addWarning(message) {
  results.warnings.push(message);
}

function addError(message) {
  results.errors.push(message);
}

function resolvePath(relativePath) {
  return path.join(MOBILE_ROOT, relativePath);
}

function fileExists(relativePath) {
  return fs.existsSync(resolvePath(relativePath));
}

function readJson(relativePath) {
  const filePath = resolvePath(relativePath);

  if (!fs.existsSync(filePath)) {
    addError(`Required file is missing: ${relativePath}`);
    return null;
  }

  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (error) {
    addError(
      `Unable to parse ${relativePath}: ${error.message}`,
    );

    return null;
  }
}

function validateArguments() {
  const unknownFlags = [...flags].filter(
    (flag) => ![
      '--strict',
      '--json',
      '--allow-local-api',
    ].includes(flag),
  );

  if (unknownFlags.length > 0) {
    addError(
      `Unknown arguments: ${unknownFlags.join(', ')}`,
    );

    return false;
  }

  if (positionalArgs.length > 1) {
    addError('Only one deployment stage may be specified.');
    return false;
  }

  const requestedStage = positionalArgs[0];

  if (
    requestedStage &&
    !VALID_STAGES.includes(requestedStage)
  ) {
    addError(
      `Invalid stage "${requestedStage}". Expected: ${VALID_STAGES.join(', ')}.`,
    );

    return false;
  }

  return true;
}

function resolveStage() {
  const requestedStage = positionalArgs[0];

  const environmentStage =
    process.env.APP_ENV ??
    process.env.NODE_ENV;

  if (requestedStage && environmentStage) {
    if (
      requestedStage !== environmentStage.toLowerCase()
    ) {
      addError(
        `Requested stage "${requestedStage}" does not match APP_ENV/NODE_ENV "${environmentStage}".`,
      );
    }
  }

  const stage =
    requestedStage ??
    environmentStage ??
    'development';

  if (!VALID_STAGES.includes(stage.toLowerCase())) {
    addError(`Unsupported environment stage: ${stage}`);
    return 'development';
  }

  return stage.toLowerCase();
}

function validatePackage(stage) {
  const pkg = readJson('package.json');

  if (!pkg) {
    return;
  }

  if (pkg.name !== EXPECTED.packageName) {
    addError('Mobile package name is inconsistent.');
  } else {
    addPassed('Mobile package name is valid.');
  }

  if (pkg.type !== 'module') {
    addError('Mobile package must use ESM.');
  } else {
    addPassed('ESM configuration is enabled.');
  }

  if (pkg.version !== EXPECTED.appVersion) {
    addWarning(
      `Package version differs from ${EXPECTED.appVersion}.`,
    );
  }

  if (stage === 'production' && pkg.private !== true) {
    addError(
      'The mobile application package must remain private.',
    );
  }

  if (!pkg.scripts?.typecheck) {
    addWarning('TypeScript validation script is missing.');
  }

  if (!pkg.scripts?.lint) {
    addWarning('Lint script is missing.');
  }

  if (!pkg.scripts?.test) {
    addWarning('Test script is missing.');
  }
}

function validateManifest() {
  const manifest = readJson('manifest.json');

  if (!manifest) {
    return;
  }

  if (manifest.version !== EXPECTED.appVersion) {
    addWarning('Manifest version does not match application version.');
  }

  if (manifest.name !== EXPECTED.packageName) {
    addError('Manifest package name is inconsistent.');
  }

  const appId =
    manifest.application?.app_id ??
    manifest.app?.app_id ??
    manifest.appId;

  if (appId !== EXPECTED.appId) {
    addError('Manifest application ID is incorrect or missing.');
  } else {
    addPassed('Application identifier is valid.');
  }
}

function validateApiUrl(stage) {
  const configuredUrl =
    process.env.API_BASE_URL ??
    process.env.VITE_API_BASE_URL ??
    EXPECTED.productionApi;

  let apiUrl;

  try {
    apiUrl = new URL(configuredUrl);
  } catch {
    addError('API_BASE_URL must be a valid absolute URL.');
    return;
  }

  if (!['http:', 'https:'].includes(apiUrl.protocol)) {
    addError('API URL must use HTTP or HTTPS.');
    return;
  }

  if (apiUrl.username || apiUrl.password) {
    addError('API URL must not contain embedded credentials.');
  }

  if (stage === 'production') {
    if (apiUrl.protocol !== 'https:') {
      addError('Production API must use HTTPS.');
    }

    if (
      apiUrl.hostname === 'localhost' ||
      apiUrl.hostname === '127.0.0.1' ||
      apiUrl.hostname === '0.0.0.0'
    ) {
      addError('Production API cannot use a local hostname.');
    }

    if (configuredUrl.replace(/\/+$/, '') !== EXPECTED.productionApi) {
      addWarning(
        'Production API URL differs from the expected MedOrbits endpoint. Verify it before release.',
      );
    }
  }

  if (stage === 'development' && apiUrl.protocol === 'http:') {
    if (!ALLOW_LOCAL_API) {
      addWarning(
        'HTTP development API detected. Use --allow-local-api only when intentionally testing a local backend.',
      );
    }
  }

  if (stage === 'staging' && apiUrl.protocol !== 'https:') {
    addError('Staging API must use HTTPS.');
  }

  if (apiUrl.protocol === 'https:') {
    addPassed('API endpoint uses HTTPS.');
  }
}

function validateSecurity(stage) {
  const debugTools = process.env.ENABLE_DEBUG_TOOLS;
  const logging = process.env.ENABLE_LOGGING;
  const insecureRequests = process.env.ALLOW_INSECURE_REQUESTS;

  if (stage === 'production') {
    if (debugTools === 'true' || debugTools === '1') {
      addError('Debug tools must be disabled in production.');
    } else {
      addPassed('Production debug tools are disabled.');
    }

    if (
      insecureRequests === 'true' ||
      insecureRequests === '1'
    ) {
      addError(
        'Insecure HTTP requests must be disabled in production.',
      );
    } else {
      addPassed('Insecure HTTP requests are disabled.');
    }

    if (logging === 'true' || logging === '1') {
      addWarning(
        'Production logging is enabled. Review log redaction and retention.',
      );
    }

    if (
      process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0'
    ) {
      addError(
        'TLS certificate verification must not be disabled.',
      );
    }

    if (
      process.env.ENABLE_CRASH_REPORTING === 'true' &&
      !process.env.CRASH_REPORTING_DSN
    ) {
      addWarning(
        'Crash reporting is enabled but no DSN is configured.',
      );
    }
  }

  if (
    process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0' &&
    stage !== 'production'
  ) {
    addWarning(
      'TLS certificate verification is disabled. Never use this configuration in production.',
    );
  }
}

function validateCapacitorConfig() {
  const configPath = resolvePath('capacitor.config.ts');

  if (!fs.existsSync(configPath)) {
    addError('capacitor.config.ts is missing.');
    return;
  }

  const source = fs.readFileSync(configPath, 'utf8');

  const checks = [
    {
      pattern: /appId\s*:\s*['"]com\.medorbits\.global['"]/,
      label: 'Capacitor application ID',
    },
    {
      pattern: /appName\s*:\s*['"]MedOrbits['"]/,
      label: 'Capacitor application name',
    },
    {
      pattern: /webDir\s*:\s*['"]www['"]/,
      label: 'Capacitor web directory',
    },
  ];

  for (const check of checks) {
    if (check.pattern.test(source)) {
      addPassed(`${check.label} is valid.`);
    } else {
      addError(`${check.label} is missing or incorrect.`);
    }
  }

  if (/allowMixedContent\s*:\s*true/.test(source)) {
    addError('Mixed content is enabled.');
  }

  if (/cleartext\s*:\s*true/.test(source)) {
    addError('Cleartext traffic is enabled.');
  }
}

function validateEnvironmentFile(stage) {
  const examplePath = resolvePath('.env.example');

  if (!fs.existsSync(examplePath)) {
    addWarning('.env.example is missing.');
    return;
  }

  const content = fs.readFileSync(examplePath, 'utf8');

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

    if (!pattern.test(content)) {
      addWarning(
        `.env.example does not document ${variable}.`,
      );
    }
  }

  if (
    /^\s*(?:API_KEY|SECRET_KEY|PRIVATE_KEY|PASSWORD)\s*=\s*[^#\s]/im.test(
      content,
    )
  ) {
    addError('.env.example contains a potentially populated secret.');
  }

  if (stage === 'production' && fileExists('.env')) {
    addWarning(
      'A local .env file exists. Ensure production secrets are managed outside the application bundle.',
    );
  }
}

function validateStageFiles(stage) {
  const commonFiles = [
    'src/config.js',
    'src/api-client.js',
    'src/platform.js',
    'src/network.js',
    'src/mobile-bridge.js',
    'src/app-lifecycle.js',
    'src/external-navigation.js',
    'www/index.html',
  ];

  for (const file of commonFiles) {
    if (fileExists(file)) {
      addPassed(`Stage dependency exists: ${file}`);
    } else {
      addError(`Stage dependency missing: ${file}`);
    }
  }

  if (stage === 'production') {
    if (!fileExists('package-lock.json')) {
      addError(
        'package-lock.json is required for reproducible production installation.',
      );
    } else {
      addPassed('Dependency lockfile exists.');
    }
  }
}

function validateNodeRuntime() {
  const major = Number(process.versions.node.split('.')[0]);

  if (!Number.isFinite(major) || major < 22) {
    addError('Node.js 22 or later is required.');
  } else {
    addPassed(`Node.js runtime is ${process.versions.node}.`);
  }
}

function printHumanReport(stage) {
  console.log('\nMEDORBITS GLOBAL -- DEPLOYMENT STAGE CHECK');
  console.log('='.repeat(58));
  console.log(`Application: ${EXPECTED.appName}`);
  console.log(`Version: ${EXPECTED.appVersion}`);
  console.log(`Stage: ${stage}`);
  console.log(`Root: ${MOBILE_ROOT}`);

  console.log('\nPASSED');
  console.log('-'.repeat(58));

  for (const message of results.passed) {
    console.log(`  PASS  ${message}`);
  }

  console.log('\nWARNINGS');
  console.log('-'.repeat(58));

  if (!results.warnings.length) {
    console.log('  None');
  }

  for (const message of results.warnings) {
    console.log(`  WARN  ${message}`);
  }

  console.log('\nERRORS');
  console.log('-'.repeat(58));

  if (!results.errors.length) {
    console.log('  None');
  }

  for (const message of results.errors) {
    console.log(`  FAIL  ${message}`);
  }

  const failed =
    results.errors.length > 0 ||
    (STRICT_MODE && results.warnings.length > 0);

  console.log('\nSUMMARY');
  console.log('-'.repeat(58));
  console.log(`Passed:   ${results.passed.length}`);
  console.log(`Warnings: ${results.warnings.length}`);
  console.log(`Errors:   ${results.errors.length}`);
  console.log(`Status:   ${failed ? 'FAILED' : 'PASSED'}`);
  console.log('='.repeat(58));
}

function printJsonReport(stage) {
  const failed =
    results.errors.length > 0 ||
    (STRICT_MODE && results.warnings.length > 0);

  console.log(JSON.stringify({
    application: EXPECTED.appName,
    version: EXPECTED.appVersion,
    stage,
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

function main() {
  if (!validateArguments()) {
    if (JSON_OUTPUT) {
      printJsonReport('unknown');
    } else {
      console.error('Invalid command-line arguments.');
    }

    process.exitCode = 2;
    return;
  }

  const stage = resolveStage();

  validateNodeRuntime();
  validatePackage(stage);
  validateManifest();
  validateApiUrl(stage);
  validateSecurity(stage);
  validateCapacitorConfig();
  validateEnvironmentFile(stage);
  validateStageFiles(stage);

  if (JSON_OUTPUT) {
    printJsonReport(stage);
  } else {
    printHumanReport(stage);
  }

  const failed =
    results.errors.length > 0 ||
    (STRICT_MODE && results.warnings.length > 0);

  if (failed) {
    process.exitCode = 1;
  }
}

main();
