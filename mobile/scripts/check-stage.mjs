#!/usr/bin/env node

'use strict';

/**
 * =============================================================================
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
 * - Validate Capacitor configuration.
 * - Check required deployment files.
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
 * Options:
 *   --strict           Treat warnings as failures.
 *   --json             Output machine-readable JSON.
 *   --allow-local-api  Allow HTTP API endpoints in development.
 *
 * Exit codes:
 *   0 = Validation passed
 *   1 = Validation failed
 *   2 = Invalid command-line arguments
 * =============================================================================
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

// =============================================================================
// PROJECT PATHS
// =============================================================================

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.resolve(SCRIPT_DIR, '..');

// =============================================================================
// EXPECTED CONFIGURATION
// =============================================================================

const EXPECTED = Object.freeze({
  appName: 'MedOrbits Global',
  appVersion: '3.2.2',
  packageName: 'medorbits-mobile',
  appId: 'com.medorbits.app',
  productionApi: 'https://medorbits.in/api',
  nodeMinimum: [22, 19, 0],
  capacitorMajor: 7,
});

const VALID_STAGES = Object.freeze([
  'development',
  'staging',
  'production',
]);

const ALLOWED_FLAGS = new Set([
  '--strict',
  '--json',
  '--allow-local-api',
]);

// =============================================================================
// COMMAND-LINE ARGUMENTS
// =============================================================================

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

// =============================================================================
// RESULTS
// =============================================================================

const results = {
  passed: [],
  warnings: [],
  errors: [],
};

// =============================================================================
// RESULT HELPERS
// =============================================================================

function addPassed(message) {
  results.passed.push(message);
}

function addWarning(message) {
  results.warnings.push(message);
}

function addError(message) {
  results.errors.push(message);
}

// =============================================================================
// FILE HELPERS
// =============================================================================

function resolvePath(relativePath) {
  return path.join(MOBILE_ROOT, relativePath);
}

function fileExists(relativePath) {
  try {
    return fs.existsSync(resolvePath(relativePath));
  } catch {
    return false;
  }
}

function readText(relativePath) {
  const filePath = resolvePath(relativePath);

  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch (error) {
    addError(
      `Unable to read ${relativePath}: ${error.message}`,
    );

    return null;
  }
}

function readJson(relativePath) {
  if (!fileExists(relativePath)) {
    addError(`Required file is missing: ${relativePath}`);
    return null;
  }

  const content = readText(relativePath);

  if (content === null) {
    return null;
  }

  try {
    return JSON.parse(content);
  } catch (error) {
    addError(
      `Invalid JSON in ${relativePath}: ${error.message}`,
    );

    return null;
  }
}

// =============================================================================
// ARGUMENT VALIDATION
// =============================================================================

function validateArguments() {
  const unknownFlags = [...flags].filter(
    (flag) => !ALLOWED_FLAGS.has(flag),
  );

  if (unknownFlags.length > 0) {
    addError(
      `Unknown command-line flags: ${unknownFlags.join(', ')}`,
    );

    return false;
  }

  if (positionalArgs.length > 1) {
    addError(
      'Only one deployment stage may be specified.',
    );

    return false;
  }

  const requestedStage = positionalArgs[0];

  if (
    requestedStage &&
    !VALID_STAGES.includes(requestedStage)
  ) {
    addError(
      `Invalid deployment stage "${requestedStage}". Expected: ${VALID_STAGES.join(', ')}.`,
    );

    return false;
  }

  return true;
}

// =============================================================================
// STAGE RESOLUTION
// =============================================================================

function resolveStage() {
  const requestedStage = positionalArgs[0];

  const configuredStage = process.env.APP_ENV
    ?.trim()
    .toLowerCase();

  const nodeEnvironment = process.env.NODE_ENV
    ?.trim()
    .toLowerCase();

  let stage = requestedStage;

  if (configuredStage) {
    if (!VALID_STAGES.includes(configuredStage)) {
      addError(
        `Unsupported APP_ENV value: ${configuredStage}`,
      );
    }

    if (
      requestedStage &&
      configuredStage !== requestedStage
    ) {
      addError(
        `Requested stage "${requestedStage}" does not match APP_ENV "${configuredStage}".`,
      );
    }

    stage ??= configuredStage;
  }

  if (!stage && nodeEnvironment) {
    if (VALID_STAGES.includes(nodeEnvironment)) {
      stage = nodeEnvironment;
    } else if (nodeEnvironment === 'production') {
      stage = 'production';
    } else if (nodeEnvironment === 'development') {
      stage = 'development';
    }
  }

  stage ??= 'development';

  if (!VALID_STAGES.includes(stage)) {
    addError(`Unsupported deployment stage: ${stage}`);
    return 'development';
  }

  return stage;
}

// =============================================================================
// NODE RUNTIME VALIDATION
// =============================================================================

function validateNodeRuntime() {
  const current = process.versions.node
    .split('.')
    .map(Number);

  const minimum = EXPECTED.nodeMinimum;

  const meetsMinimum =
    current[0] > minimum[0] ||
    (
      current[0] === minimum[0] &&
      (
        current[1] > minimum[1] ||
        (
          current[1] === minimum[1] &&
          current[2] >= minimum[2]
        )
      )
    );

  if (!meetsMinimum) {
    addError(
      `Node.js ${minimum.join('.')} or later is required. Current: ${process.versions.node}.`,
    );
  } else {
    addPassed(
      `Node.js runtime is compatible: ${process.versions.node}.`,
    );
  }
}

// =============================================================================
// PACKAGE VALIDATION
// =============================================================================

function validatePackage(stage) {
  const pkg = readJson('package.json');

  if (!pkg) {
    return;
  }

  if (pkg.name !== EXPECTED.packageName) {
    addError(
      `Expected package name "${EXPECTED.packageName}", received "${pkg.name}".`,
    );
  } else {
    addPassed('Mobile package name is valid.');
  }

  if (pkg.version !== EXPECTED.appVersion) {
    addWarning(
      `Package version differs from ${EXPECTED.appVersion}.`,
    );
  } else {
    addPassed('Package version is valid.');
  }

  if (pkg.type !== 'module') {
    addError('Mobile package must declare "type": "module".');
  } else {
    addPassed('ESM configuration is enabled.');
  }

  if (
    typeof pkg.engines?.node !== 'string' ||
    !pkg.engines.node.includes('22.19.0')
  ) {
    addWarning(
      'Review package.json Node.js engine requirement.',
    );
  }

  if (stage === 'production' && pkg.private !== true) {
    addWarning(
      'Mobile package should remain private unless public publication is intentional.',
    );
  }

  if (pkg.packageManager !== 'npm@10.9.0') {
    addWarning(
      'Expected package manager metadata: npm@10.9.0.',
    );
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
      addError(
        `Missing Capacitor dependency: ${dependency}`,
      );

      continue;
    }

    if (
      !String(version).startsWith(
        `^${EXPECTED.capacitorMajor}.`,
      )
    ) {
      addWarning(
        `${dependency} is not configured with a Capacitor ${EXPECTED.capacitorMajor} version range.`,
      );
    } else {
      addPassed(`${dependency} is configured.`);
    }
  }

  for (const script of ['typecheck', 'lint', 'test']) {
    if (typeof pkg.scripts?.[script] !== 'string') {
      addWarning(`Missing npm script: ${script}.`);
    } else {
      addPassed(`npm script exists: ${script}.`);
    }
  }
}

// =============================================================================
// APPLICATION MANIFEST VALIDATION
// =============================================================================

function validateManifest() {
  const manifest = readJson('manifest.json');

  if (!manifest) {
    return;
  }

  if (manifest.name !== EXPECTED.packageName) {
    addError(
      'Manifest package name is inconsistent.',
    );
  } else {
    addPassed('Manifest package name is valid.');
  }

  if (manifest.version !== EXPECTED.appVersion) {
    addWarning(
      'Manifest version differs from application version.',
    );
  } else {
    addPassed('Manifest version is valid.');
  }

  const appId =
    manifest.application?.app_id ??
    manifest.app?.app_id ??
    manifest.appId;

  if (appId !== EXPECTED.appId) {
    addError(
      `Manifest application ID must be ${EXPECTED.appId}.`,
    );
  } else {
    addPassed('Manifest application ID is valid.');
  }
}

// =============================================================================
// CAPACITOR CONFIGURATION VALIDATION
// =============================================================================

function validateCapacitorConfig() {
  const relativePath = 'capacitor.config.ts';

  if (!fileExists(relativePath)) {
    addError('capacitor.config.ts is missing.');
    return;
  }

  const source = readText(relativePath);

  if (source === null) {
    return;
  }

  const checks = [
    {
      pattern: /appId\s*:\s*['"]com\.medorbits\.app['"]/,
      label: 'Capacitor application ID',
    },
    {
      pattern: /appName\s*:\s*['"]MedOrbits Global['"]/,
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

  if (/webContentsDebuggingEnabled\s*:\s*true/.test(source)) {
    addWarning(
      'WebView debugging is enabled. Review before production release.',
    );
  }
}

// =============================================================================
// API URL VALIDATION
// =============================================================================

function isLocalHostname(hostname) {
  const normalized = hostname.toLowerCase();

  return (
    normalized === 'localhost' ||
    normalized === '127.0.0.1' ||
    normalized === '0.0.0.0' ||
    normalized === '::1' ||
    normalized.endsWith('.localhost')
  );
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
    addError(
      'API_BASE_URL must be a valid absolute URL.',
    );

    return;
  }

  if (!['http:', 'https:'].includes(apiUrl.protocol)) {
    addError('API endpoint must use HTTP or HTTPS.');
    return;
  }

  if (apiUrl.username || apiUrl.password) {
    addError(
      'API endpoint must not contain embedded credentials.',
    );
  }

  if (apiUrl.search || apiUrl.hash) {
    addWarning(
      'API endpoint contains query parameters or a fragment. Verify that these are intentional.',
    );
  }

  if (stage === 'production') {
    if (apiUrl.protocol !== 'https:') {
      addError('Production API must use HTTPS.');
    }

    if (isLocalHostname(apiUrl.hostname)) {
      addError(
        'Production API cannot use a local hostname.',
      );
    }

    const normalizedConfiguredUrl =
      `${apiUrl.origin}${apiUrl.pathname}`.replace(/\/+$/, '');

    const normalizedExpectedUrl =
      EXPECTED.productionApi.replace(/\/+$/, '');

    if (normalizedConfiguredUrl !== normalizedExpectedUrl) {
      addWarning(
        `Production API differs from the expected endpoint: ${EXPECTED.productionApi}.`,
      );
    } else {
      addPassed('Production API endpoint matches the expected URL.');
    }
  }

  if (stage === 'staging') {
    if (apiUrl.protocol !== 'https:') {
      addError('Staging API must use HTTPS.');
    }

    if (isLocalHostname(apiUrl.hostname)) {
      addError('Staging API cannot use a local hostname.');
    }
  }

  if (stage === 'development' && apiUrl.protocol === 'http:') {
    if (isLocalHostname(apiUrl.hostname)) {
      if (!ALLOW_LOCAL_API) {
        addWarning(
          'Local HTTP API detected. Use --allow-local-api to explicitly allow this configuration.',
        );
      } else {
        addPassed('Local development API explicitly allowed.');
      }
    } else {
      addWarning(
        'Non-local HTTP API detected in development.',
      );
    }
  }

  if (apiUrl.protocol === 'https:') {
    addPassed('API endpoint uses HTTPS.');
  }
}

// =============================================================================
// SECURITY VALIDATION
// =============================================================================

function validateSecurity(stage) {
  const debugTools = process.env.ENABLE_DEBUG_TOOLS;
  const logging = process.env.ENABLE_LOGGING;
  const insecureRequests = process.env.ALLOW_INSECURE_REQUESTS;

  const tlsVerification =
    process.env.NODE_TLS_REJECT_UNAUTHORIZED;

  const crashReporting =
    process.env.ENABLE_CRASH_REPORTING;

  const crashDsn =
    process.env.CRASH_REPORTING_DSN;

  if (stage === 'production') {
    if (
      debugTools === 'true' ||
      debugTools === '1'
    ) {
      addError(
        'Debug tools must be disabled in production.',
      );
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
        'Production logging is enabled. Verify personal-data redaction and retention.',
      );
    }

    if (tlsVerification === '0') {
      addError(
        'TLS certificate verification must not be disabled.',
      );
    }

    if (
      crashReporting === 'true' &&
      !crashDsn
    ) {
      addWarning(
        'Crash reporting is enabled but CRASH_REPORTING_DSN is missing.',
      );
    }

    if (
      crashReporting === 'true' &&
      crashDsn &&
      !/^https:\/\//i.test(crashDsn)
    ) {
      addError(
        'Crash reporting DSN must use HTTPS.',
      );
    }
  }

  if (
    tlsVerification === '0' &&
    stage !== 'production'
  ) {
    addWarning(
      'TLS certificate verification is disabled. Never use this configuration in production.',
    );
  }

  if (
    process.env.ENABLE_DEBUG_TOOLS === 'true' &&
    stage === 'staging'
  ) {
    addWarning(
      'Debug tools are enabled in staging.',
    );
  }
}

// =============================================================================
// ENVIRONMENT VALIDATION
// =============================================================================

function validateEnvironment(stage) {
  const configuredAppName = process.env.APP_NAME;
  const configuredVersion = process.env.APP_VERSION;
  const configuredStage = process.env.APP_ENV;

  if (
    configuredAppName &&
    configuredAppName !== EXPECTED.appName
  ) {
    addError('APP_NAME does not match the expected application name.');
  } else if (configuredAppName) {
    addPassed('APP_NAME is valid.');
  }

  if (
    configuredVersion &&
    configuredVersion !== EXPECTED.appVersion
  ) {
    addWarning(
      'APP_VERSION differs from the expected application version.',
    );
  } else if (configuredVersion) {
    addPassed('APP_VERSION is valid.');
  }

  if (
    configuredStage &&
    configuredStage.toLowerCase() === stage
  ) {
    addPassed('APP_ENV matches the deployment stage.');
  }

  if (
    stage === 'production' &&
    !configuredStage
  ) {
    addWarning(
      'APP_ENV is not explicitly set to production.',
    );
  }

  if (
    stage === 'production' &&
    !process.env.API_BASE_URL &&
    !process.env.VITE_API_BASE_URL
  ) {
    addWarning(
      'API_BASE_URL is not explicitly configured; the expected production endpoint is being used as a fallback.',
    );
  }
}

// =============================================================================
// ENVIRONMENT FILE VALIDATION
// =============================================================================

function validateEnvironmentFile(stage) {
  const relativePath = '.env.example';

  if (!fileExists(relativePath)) {
    addWarning('.env.example is missing.');
    return;
  }

  const content = readText(relativePath);

  if (content === null) {
    return;
  }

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
      addPassed(
        `.env.example documents ${variable}.`,
      );
    } else {
      addWarning(
        `.env.example does not document ${variable}.`,
      );
    }
  }

  const secretPattern =
    /^\s*(?:API_KEY|SECRET_KEY|PRIVATE_KEY|PASSWORD|ACCESS_TOKEN)\s*=\s*[^#\s]/im;

  if (secretPattern.test(content)) {
    addError(
      '.env.example contains a potentially populated secret.',
    );
  } else {
    addPassed(
      '.env.example does not contain populated secret values.',
    );
  }

  if (
    stage === 'production' &&
    fileExists('.env')
  ) {
    addWarning(
      'A local .env file exists. Ensure production secrets are not bundled into the mobile application.',
    );
  }
}

// =============================================================================
// REQUIRED DEPLOYMENT FILES
// =============================================================================

function validateStageFiles(stage) {
  const requiredFiles = [
    'src/config.js',
    'src/api-client.js',
    'src/platform.js',
    'src/network.js',
    'src/mobile-bridge.js',
    'src/app-lifecycle.js',
    'src/external-navigation.js',
    'www/index.html',
  ];

  for (const relativePath of requiredFiles) {
    if (fileExists(relativePath)) {
      addPassed(`Required deployment file exists: ${relativePath}`);
    } else {
      addError(`Required deployment file missing: ${relativePath}`);
    }
  }

  if (stage === 'production') {
    if (!fileExists('package-lock.json')) {
      addError(
        'package-lock.json is required for reproducible production dependency installation.',
      );
    } else {
      addPassed('Production dependency lockfile exists.');
    }
  }

  if (!fileExists('android')) {
    addWarning(
      'Android project directory is missing.',
    );
  } else {
    addPassed('Android project directory exists.');
  }

  if (!fileExists('ios')) {
    addWarning(
      'iOS project directory is missing.',
    );
  } else {
    addPassed('iOS project directory exists.');
  }
}

// =============================================================================
// REPORT HELPERS
// =============================================================================

function hasFailed() {
  return (
    results.errors.length > 0 ||
    (
      STRICT_MODE &&
      results.warnings.length > 0
    )
  );
}

function getSummary() {
  return {
    passed: results.passed.length,
    warnings: results.warnings.length,
    errors: results.errors.length,
  };
}

// =============================================================================
// HUMAN-READABLE REPORT
// =============================================================================

function printHumanReport(stage) {
  console.log(
    '\nMEDORBITS GLOBAL -- DEPLOYMENT STAGE VALIDATOR',
  );

  console.log('='.repeat(60));
  console.log(`Application: ${EXPECTED.appName}`);
  console.log(`Version: ${EXPECTED.appVersion}`);
  console.log(`Application ID: ${EXPECTED.appId}`);
  console.log(`Stage: ${stage}`);
  console.log(`Root: ${MOBILE_ROOT}`);
  console.log(`Strict mode: ${STRICT_MODE ? 'enabled' : 'disabled'}`);

  console.log('\nPASSED');
  console.log('-'.repeat(60));

  for (const message of results.passed) {
    console.log(`  PASS  ${message}`);
  }

  console.log('\nWARNINGS');
  console.log('-'.repeat(60));

  if (results.warnings.length === 0) {
    console.log('  None');
  }

  for (const message of results.warnings) {
    console.log(`  WARN  ${message}`);
  }

  console.log('\nERRORS');
  console.log('-'.repeat(60));

  if (results.errors.length === 0) {
    console.log('  None');
  }

  for (const message of results.errors) {
    console.log(`  FAIL  ${message}`);
  }

  const summary = getSummary();

  console.log('\nSUMMARY');
  console.log('-'.repeat(60));
  console.log(`Passed:   ${summary.passed}`);
  console.log(`Warnings: ${summary.warnings}`);
  console.log(`Errors:   ${summary.errors}`);
  console.log(`Status:   ${hasFailed() ? 'FAILED' : 'PASSED'}`);
  console.log('='.repeat(60));
}

// =============================================================================
// JSON REPORT
// =============================================================================

function printJsonReport(stage) {
  console.log(JSON.stringify({
    application: EXPECTED.appName,
    package: EXPECTED.packageName,
    version: EXPECTED.appVersion,
    appId: EXPECTED.appId,
    stage,
    strictMode: STRICT_MODE,
    status: hasFailed() ? 'failed' : 'passed',
    passed: results.passed,
    warnings: results.warnings,
    errors: results.errors,
    summary: getSummary(),
  }, null, 2));
}

// =============================================================================
// MAIN
// =============================================================================

function main() {
  if (!validateArguments()) {
    if (JSON_OUTPUT) {
      printJsonReport('unknown');
    } else {
      console.error('\nInvalid command-line arguments.');

      for (const message of results.errors) {
        console.error(`  FAIL  ${message}`);
      }
    }

    process.exitCode = 2;
    return;
  }

  const stage = resolveStage();

  validateNodeRuntime();
  validatePackage(stage);
  validateManifest();
  validateCapacitorConfig();
  validateApiUrl(stage);
  validateSecurity(stage);
  validateEnvironment(stage);
  validateEnvironmentFile(stage);
  validateStageFiles(stage);

  if (JSON_OUTPUT) {
    printJsonReport(stage);
  } else {
    printHumanReport(stage);
  }

  if (hasFailed()) {
    process.exitCode = 1;
  }
}

// =============================================================================
// EXECUTION
// =============================================================================

main();
