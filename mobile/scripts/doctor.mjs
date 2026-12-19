#!/usr/bin/env node

'use strict';

/**
 * =============================================================================
 * MEDORBITS GLOBAL -- MOBILE ENVIRONMENT DOCTOR
 *
 * File: /mobile/scripts/doctor.mjs
 * Version: 3.2.2
 *
 * Responsibilities:
 * - Diagnose mobile development environment.
 * - Check Node.js and npm versions.
 * - Validate package metadata.
 * - Inspect installed dependencies.
 * - Check Capacitor configuration.
 * - Check web build assets.
 * - Inspect Android and iOS toolchains.
 * - Detect configuration and security problems.
 * - Generate diagnostic reports.
 *
 * Usage:
 *   node scripts/doctor.mjs
 *   node scripts/doctor.mjs --strict
 *   node scripts/doctor.mjs --production
 *   node scripts/doctor.mjs --json
 *   node scripts/doctor.mjs --fix-hints
 *
 * Exit codes:
 *   0 = Diagnostics passed
 *   1 = Errors or strict-mode warnings
 *   2 = Invalid arguments
 * =============================================================================
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import process from 'node:process';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// =============================================================================
// PROJECT PATHS
// =============================================================================

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.resolve(SCRIPT_DIR, '..');

// =============================================================================
// APPLICATION CONFIGURATION
// =============================================================================

const APP = Object.freeze({
  name: 'MedOrbits Global',
  packageName: 'medorbits-mobile',
  version: '3.2.2',
  appId: 'com.medorbits.app',

  nodeMinimum: [22, 19, 0],
  npmMinimum: [10, 9, 0],

  capacitorMajor: 7,
});

// =============================================================================
// COMMAND-LINE ARGUMENTS
// =============================================================================

const args = process.argv.slice(2);

const VALID_FLAGS = new Set([
  '--strict',
  '--production',
  '--json',
  '--fix-hints',
  '--help',
  '-h',
]);

const FLAGS = new Set(
  args.filter((argument) => argument.startsWith('--') || argument === '-h'),
);

const positionalArgs = args.filter(
  (argument) => !argument.startsWith('--') && argument !== '-h',
);

const STRICT = FLAGS.has('--strict');
const PRODUCTION = FLAGS.has('--production');
const JSON_OUTPUT = FLAGS.has('--json');
const FIX_HINTS = FLAGS.has('--fix-hints');

// =============================================================================
// RESULTS
// =============================================================================

const results = {
  passed: [],
  warnings: [],
  errors: [],
  suggestions: [],
};

// =============================================================================
// RESULT HELPERS
// =============================================================================

function pass(message) {
  results.passed.push(message);
}

function warn(message) {
  results.warnings.push(message);
}

function fail(message) {
  results.errors.push(message);
}

function suggest(message) {
  results.suggestions.push(message);
}

// =============================================================================
// PATH VALIDATION
// =============================================================================

function projectPath(relativePath) {
  const absolutePath = path.resolve(MOBILE_ROOT, relativePath);
  const relative = path.relative(MOBILE_ROOT, absolutePath);

  if (
    relative === '..' ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative)
  ) {
    throw new Error(`Path escapes mobile root: ${relativePath}`);
  }

  return absolutePath;
}

function exists(relativePath) {
  try {
    return fs.existsSync(projectPath(relativePath));
  } catch (error) {
    fail(`Invalid project path ${relativePath}: ${error.message}`);
    return false;
  }
}

function readText(relativePath) {
  const filePath = projectPath(relativePath);

  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch (error) {
    fail(`Cannot read ${relativePath}: ${error.message}`);
    return null;
  }
}

function readJson(relativePath) {
  const filePath = projectPath(relativePath);

  if (!fs.existsSync(filePath)) {
    fail(`Missing file: ${relativePath}`);
    return null;
  }

  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (error) {
    fail(`Invalid JSON in ${relativePath}: ${error.message}`);
    return null;
  }
}

// =============================================================================
// COMMAND EXECUTION
// =============================================================================

function commandExists(command) {
  const executable = process.platform === 'win32'
    ? 'where.exe'
    : 'which';

  try {
    execFileSync(executable, [command], {
      stdio: 'ignore',
      timeout: 5000,
      windowsHide: true,
    });

    return true;
  } catch {
    return false;
  }
}

function getCommandVersion(command, commandArgs = ['--version']) {
  if (!commandExists(command)) {
    return null;
  }

  try {
    return execFileSync(command, commandArgs, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 10000,
      windowsHide: true,
    }).trim();
  } catch (error) {
    return error.stdout?.trim() || error.stderr?.trim() || null;
  }
}

// =============================================================================
// VERSION HELPERS
// =============================================================================

function parseVersion(value) {
  if (typeof value !== 'string') {
    return null;
  }

  const match = value.match(/v?(\d+)\.(\d+)\.(\d+)/);

  if (!match) {
    return null;
  }

  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
  };
}

function versionMeetsMinimum(current, minimum) {
  if (!current) {
    return false;
  }

  if (current.major !== minimum[0]) {
    return current.major > minimum[0];
  }

  if (current.minor !== minimum[1]) {
    return current.minor > minimum[1];
  }

  return current.patch >= minimum[2];
}

// =============================================================================
// ARGUMENT VALIDATION
// =============================================================================

function validateArguments() {
  const unknown = [...FLAGS].filter(
    (flag) => !VALID_FLAGS.has(flag),
  );

  if (unknown.length > 0) {
    console.error(`Unknown arguments: ${unknown.join(', ')}`);
    return false;
  }

  if (positionalArgs.length > 0) {
    console.error('This diagnostic script does not accept positional arguments.');
    return false;
  }

  return true;
}

// =============================================================================
// RUNTIME VALIDATION
// =============================================================================

function checkRuntime() {
  const nodeVersion = process.versions.node;
  const node = parseVersion(nodeVersion);

  if (!versionMeetsMinimum(node, APP.nodeMinimum)) {
    fail(
      `Node.js ${APP.nodeMinimum.join('.')} or later is required. Current: ${nodeVersion}.`,
    );
  } else {
    pass(`Node.js ${nodeVersion}`);
  }

  const npmVersion = getCommandVersion('npm');
  const npm = parseVersion(npmVersion || '');

  if (!versionMeetsMinimum(npm, APP.npmMinimum)) {
    warn(
      `npm ${APP.npmMinimum.join('.')} or later is recommended. Current: ${npmVersion || 'not found'}.`,
    );

    suggest('Update npm to the required version.');
  } else {
    pass(`npm ${npmVersion}`);
  }

  pass(`Operating system: ${os.platform()} ${os.release()}`);
  pass(`Operating system architecture: ${os.arch()}`);
  pass(`Node.js architecture: ${process.arch}`);

  if (process.platform === 'win32') {
    pass('Windows development environment detected.');
  } else if (process.platform === 'darwin') {
    pass('macOS development environment detected.');
  } else if (process.platform === 'linux') {
    pass('Linux development environment detected.');
  }
}

// =============================================================================
// PACKAGE VALIDATION
// =============================================================================

function checkPackage() {
  const pkg = readJson('package.json');

  if (!pkg) {
    return;
  }

  if (pkg.name !== APP.packageName) {
    fail(`Expected package name: ${APP.packageName}`);
  } else {
    pass('Mobile package name is correct.');
  }

  if (pkg.version !== APP.version) {
    warn(`Package version differs from ${APP.version}.`);
  } else {
    pass('Application version is correct.');
  }

  if (pkg.type !== 'module') {
    fail('package.json must declare "type": "module".');
  } else {
    pass('ESM module configuration is enabled.');
  }

  if (pkg.packageManager !== 'npm@10.9.0') {
    warn('Expected packageManager metadata: npm@10.9.0.');
  } else {
    pass('Package manager metadata is correct.');
  }

  if (!pkg.engines?.node) {
    warn('Node.js engine requirement is not declared.');
  } else if (!pkg.engines.node.includes('22.19.0')) {
    warn('Review the Node.js engine requirement.');
  } else {
    pass('Node.js engine requirement is declared.');
  }

  if (!pkg.scripts || typeof pkg.scripts !== 'object') {
    fail('package.json scripts section is missing.');
    return;
  }

  const expectedDependencies = [
    '@capacitor/core',
    '@capacitor/android',
    '@capacitor/ios',
    '@capacitor/cli',
  ];

  for (const dependency of expectedDependencies) {
    const version =
      pkg.dependencies?.[dependency] ??
      pkg.devDependencies?.[dependency];

    if (!version) {
      warn(`Capacitor dependency missing: ${dependency}`);
    } else if (
      !String(version).startsWith(`^${APP.capacitorMajor}.`)
    ) {
      warn(`${dependency} does not use a Capacitor ${APP.capacitorMajor} version range.`);
    } else {
      pass(`${dependency} is declared.`);
    }
  }

  for (const script of ['typecheck', 'lint', 'test']) {
    if (typeof pkg.scripts[script] === 'string') {
      pass(`npm script exists: ${script}`);
    } else {
      warn(`npm script missing: ${script}`);
    }
  }
}

// =============================================================================
// LOCKFILE VALIDATION
// =============================================================================

function checkLockfile() {
  if (exists('package-lock.json')) {
    pass('npm lockfile exists.');
  } else {
    warn('package-lock.json is missing.');
    suggest('Run npm install to generate package-lock.json.');
  }

  if (exists('node_modules')) {
    pass('node_modules directory exists.');
  } else {
    warn('Dependencies are not installed.');
    suggest('Run npm ci when package-lock.json is available.');
  }
}

// =============================================================================
// DEPENDENCY VALIDATION
// =============================================================================

function checkDependencies() {
  const pkg = readJson('package.json');

  if (!pkg) {
    return;
  }

  const dependencies = {
    ...pkg.dependencies,
    ...pkg.devDependencies,
  };

  for (const dependency of Object.keys(dependencies)) {
    const packagePath = path.join(
      MOBILE_ROOT,
      'node_modules',
      ...dependency.split('/'),
      'package.json',
    );

    if (fs.existsSync(packagePath)) {
      pass(`Installed dependency: ${dependency}`);
    } else {
      warn(`Dependency not found in node_modules: ${dependency}`);
    }
  }

  const capacitorCorePath = path.join(
    MOBILE_ROOT,
    'node_modules',
    '@capacitor',
    'core',
    'package.json',
  );

  if (!fs.existsSync(capacitorCorePath)) {
    warn('Capacitor Core is not installed.');
    return;
  }

  try {
    const core = JSON.parse(
      fs.readFileSync(capacitorCorePath, 'utf8'),
    );

    const version = parseVersion(core.version);

    if (!version || version.major !== APP.capacitorMajor) {
      fail(
        `Installed Capacitor Core version ${core.version} does not match expected major ${APP.capacitorMajor}.`,
      );
    } else {
      pass(`Capacitor Core ${core.version}`);
    }
  } catch (error) {
    fail(`Cannot inspect Capacitor Core: ${error.message}`);
  }
}

// =============================================================================
// REQUIRED PROJECT FILES
// =============================================================================

function checkRequiredFiles() {
  const requiredFiles = [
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

    'scripts/check-config.mjs',
    'scripts/check-stage.mjs',
    'scripts/stage-web.mjs',

    'www/index.html',
  ];

  for (const file of requiredFiles) {
    if (exists(file)) {
      pass(`Project file exists: ${file}`);
    } else {
      fail(`Required project file missing: ${file}`);
    }
  }
}

// =============================================================================
// MANIFEST VALIDATION
// =============================================================================

function checkManifest() {
  const manifest = readJson('manifest.json');

  if (!manifest) {
    return;
  }

  if (manifest.name !== APP.packageName) {
    fail('Manifest package name is inconsistent.');
  } else {
    pass('Manifest package name is valid.');
  }

  if (manifest.version !== APP.version) {
    warn('Manifest version differs from application version.');
  } else {
    pass('Manifest version is valid.');
  }

  const appId =
    manifest.application?.app_id ??
    manifest.app?.app_id ??
    manifest.appId;

  if (appId !== APP.appId) {
    fail(`Manifest application ID must be ${APP.appId}.`);
  } else {
    pass('Manifest application ID is valid.');
  }
}

// =============================================================================
// CAPACITOR VALIDATION
// =============================================================================

function checkCapacitor() {
  const configPath = projectPath('capacitor.config.ts');

  if (!fs.existsSync(configPath)) {
    return;
  }

  const source = readText('capacitor.config.ts');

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
      pass(`${check.label} is configured.`);
    } else {
      fail(`${check.label} is incorrect.`);
    }
  }

  if (/allowMixedContent\s*:\s*true/.test(source)) {
    fail('Capacitor mixed content is enabled.');
  }

  if (/cleartext\s*:\s*true/.test(source)) {
    fail('Capacitor cleartext traffic is enabled.');
  }

  if (/webContentsDebuggingEnabled\s*:\s*true/.test(source)) {
    warn('Android WebView debugging is enabled.');
  }

  const cliVersion = getCommandVersion('npx', ['cap', '--version']);

  if (cliVersion) {
    pass(`Capacitor CLI: ${cliVersion}`);
  } else {
    warn('Capacitor CLI version could not be determined.');
  }
}

// =============================================================================
// WEB ASSET VALIDATION
// =============================================================================

function checkWebAssets() {
  if (!exists('www/index.html')) {
    fail('Web entry point www/index.html is missing.');
    return;
  }

  const html = readText('www/index.html');

  if (html === null) {
    return;
  }

  if (!/<html[\s>]/i.test(html)) {
    fail('Web entry point has no HTML root element.');
  } else {
    pass('Web HTML entry point has an HTML root element.');
  }

  if (!/<head[\s>]/i.test(html)) {
    fail('Web entry point is missing its head element.');
  }

  if (!/<body[\s>]/i.test(html)) {
    fail('Web entry point is missing its body element.');
  }

  if (!/<meta[^>]+name=["']viewport["']/i.test(html)) {
    warn('Web entry point is missing viewport metadata.');
  } else {
    pass('Viewport metadata exists.');
  }

  if (exists('www/manifest.json')) {
    pass('Web application manifest exists.');
  } else {
    warn('Web application manifest is missing.');
  }

  if (exists('www/404.html')) {
    pass('Web 404 page exists.');
  } else {
    warn('Web 404 page is missing.');
  }

  if (exists('www/offline.html')) {
    pass('Offline page exists.');
  } else {
    warn('Offline page is missing.');
  }
}

// =============================================================================
// ANDROID TOOLCHAIN
// =============================================================================

function checkAndroid() {
  if (!exists('android')) {
    warn('Android native project has not been generated.');
    suggest('Run npx cap add android when Android development is required.');
    return;
  }

  pass('Android project directory exists.');

  const requiredFiles = [
    'android/settings.gradle',
    'android/build.gradle',
    'android/gradle.properties',
    'android/app/build.gradle',
    'android/app/src/main/AndroidManifest.xml',
    'android/gradlew',
  ];

  for (const file of requiredFiles) {
    if (exists(file)) {
      pass(`Android project file exists: ${file}`);
    } else {
      warn(`Android project file not found: ${file}`);
    }
  }

  if (process.platform === 'win32' && exists('android/gradlew.bat')) {
    pass('Windows Gradle wrapper exists.');
  }

  const javaVersion = getCommandVersion('java', ['-version']);

  if (javaVersion) {
    pass('Java runtime is available.');
  } else {
    warn('Java runtime was not detected.');
    suggest('Install JDK 21 and configure JAVA_HOME.');
  }

  const androidHome =
    process.env.ANDROID_HOME ??
    process.env.ANDROID_SDK_ROOT;

  if (androidHome && fs.existsSync(androidHome)) {
    pass('Android SDK path is configured.');
  } else {
    warn('Android SDK path is not configured or does not exist.');
    suggest('Install Android Studio and configure ANDROID_HOME.');
  }

  if (process.platform === 'darwin' || process.platform === 'linux') {
    const gradleVersion = getCommandVersion(
      path.join('android', 'gradlew'),
      ['--version'],
    );

    if (gradleVersion) {
      pass('Gradle wrapper is executable.');
    } else {
      warn('Gradle wrapper could not be executed.');
    }
  }
}

// =============================================================================
// IOS TOOLCHAIN
// =============================================================================

function checkIOS() {
  if (!exists('ios')) {
    warn('iOS native project has not been generated.');
    suggest('Run npx cap add ios on macOS when iOS development is required.');
    return;
  }

  pass('iOS project directory exists.');

  if (process.platform !== 'darwin') {
    warn('iOS builds require macOS and Xcode.');
    return;
  }

  const xcodeVersion = getCommandVersion(
    'xcodebuild',
    ['-version'],
  );

  if (xcodeVersion) {
    pass('Xcode command-line build tools are available.');
  } else {
    warn('Xcode command-line tools were not detected.');
  }

  const podVersion = getCommandVersion('pod', ['--version']);

  if (podVersion) {
    pass(`CocoaPods ${podVersion}`);
  } else {
    warn('CocoaPods was not detected. Verify whether the project uses SPM instead.');
  }
}

// =============================================================================
// ENVIRONMENT VALIDATION
// =============================================================================

function checkEnvironment() {
  if (!exists('.env.example')) {
    warn('.env.example is missing.');
    return;
  }

  const content = readText('.env.example');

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
      pass(`Environment template contains ${variable}.`);
    } else {
      warn(`Environment template does not define ${variable}.`);
    }
  }

  const secretPattern =
    /^\s*(?:API_KEY|SECRET_KEY|PRIVATE_KEY|PASSWORD|ACCESS_TOKEN)\s*=\s*[^#\s]/im;

  if (secretPattern.test(content)) {
    fail('.env.example contains a populated secret value.');
  } else {
    pass('No populated secret values detected in .env.example.');
  }

  if (!PRODUCTION) {
    return;
  }

  const apiUrl =
    process.env.API_BASE_URL ??
    process.env.VITE_API_BASE_URL ??
    'https://medorbits.in/api';

  try {
    const parsed = new URL(apiUrl);

    if (parsed.protocol !== 'https:') {
      fail('Production API must use HTTPS.');
    } else {
      pass('Production API uses HTTPS.');
    }

    if (
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '0.0.0.0'
    ) {
      fail('Production API cannot use a local hostname.');
    }

    if (parsed.username || parsed.password) {
      fail('Production API URL must not contain credentials.');
    }
  } catch {
    fail('Production API URL is invalid.');
  }

  if (
    process.env.ENABLE_DEBUG_TOOLS === 'true' ||
    process.env.ENABLE_DEBUG_TOOLS === '1'
  ) {
    fail('Debug tools must be disabled in production.');
  }

  if (process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0') {
    fail('TLS certificate verification must not be disabled.');
  }

  if (
    process.env.ENABLE_LOGGING === 'true' ||
    process.env.ENABLE_LOGGING === '1'
  ) {
    warn('Production logging is enabled. Verify redaction and retention.');
  }
}

// =============================================================================
// GIT IGNORE VALIDATION
// =============================================================================

function checkGitIgnore() {
  if (!exists('.gitignore')) {
    warn('.gitignore is missing.');
    suggest('Create a .gitignore file with dependency, build and secret exclusions.');
    return;
  }

  const content = readText('.gitignore');

  if (content === null) {
    return;
  }

  const patterns = [
    'node_modules',
    '.env',
    'dist',
    'coverage',
  ];

  for (const pattern of patterns) {
    const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    const matcher = new RegExp(
      `^\\s*(?:/|\\*\\*/)?${escaped}(?:/|\\s|$)`,
      'm',
    );

    if (matcher.test(content)) {
      pass(`Git ignore covers ${pattern}.`);
    } else {
      warn(`Git ignore may not cover ${pattern}.`);
    }
  }
}

// =============================================================================
// SECURITY SCAN
// =============================================================================

function checkSecurity() {
  const sourceDirectories = [
    'src',
    'www',
  ];

  const privateKeyPattern =
    /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/;

  for (const directory of sourceDirectories) {
    if (!exists(directory)) {
      continue;
    }

    inspectDirectoryForSecrets(directory, privateKeyPattern);
  }
}

function inspectDirectoryForSecrets(relativeDirectory, pattern) {
  const directory = projectPath(relativeDirectory);

  let entries;

  try {
    entries = fs.readdirSync(directory, {
      withFileTypes: true,
    });
  } catch (error) {
    warn(
      `Cannot inspect ${relativeDirectory}: ${error.message}`,
    );

    return;
  }

  for (const entry of entries) {
    const absolutePath = path.join(directory, entry.name);

    if (entry.isSymbolicLink()) {
      warn(
        `Symbolic link found: ${path.relative(MOBILE_ROOT, absolutePath)}`,
      );

      continue;
    }

    if (entry.isDirectory()) {
      inspectDirectoryForSecrets(
        path.relative(MOBILE_ROOT, absolutePath),
        pattern,
      );

      continue;
    }

    if (!entry.isFile()) {
      continue;
    }

    try {
      const stat = fs.statSync(absolutePath);

      if (stat.size > 2 * 1024 * 1024) {
        continue;
      }

      const extension = path.extname(entry.name).toLowerCase();

      const supportedExtensions = [
        '.js',
        '.mjs',
        '.ts',
        '.json',
        '.html',
        '.txt',
        '.env',
      ];

      if (!supportedExtensions.includes(extension)) {
        continue;
      }

      const content = fs.readFileSync(
        absolutePath,
        'utf8',
      );

      const relativeFile = path.relative(
        MOBILE_ROOT,
        absolutePath,
      );

      if (pattern.test(content)) {
        fail(
          `Potential private key detected in ${relativeFile}.`,
        );
      }

      if (
        relativeDirectory === 'www' &&
        /(?:api[_-]?secret|private[_-]?key|client[_-]?secret)\s*[:=]\s*["'][^"']{8,}/i.test(content)
      ) {
        warn(
          `Potential sensitive configuration in web asset: ${relativeFile}.`,
        );
      }
    } catch (error) {
      warn(
        `Could not inspect ${path.relative(MOBILE_ROOT, absolutePath)}: ${error.message}`,
      );
    }
  }
}

// =============================================================================
// GIT VALIDATION
// =============================================================================

function checkGitAvailability() {
  if (!commandExists('git')) {
    warn('Git is not installed or not available on PATH.');
    return;
  }

  const version = getCommandVersion('git');

  if (version) {
    pass(`Git ${version}`);
  }
}

// =============================================================================
// REPORT GENERATION
// =============================================================================

function printReport() {
  const failed =
    results.errors.length > 0 ||
    (STRICT && results.warnings.length > 0);

  const report = {
    application: APP.name,
    package: APP.packageName,
    version: APP.version,
    appId: APP.appId,
    platform: process.platform,
    architecture: process.arch,
    node: process.versions.node,
    environment: PRODUCTION ? 'production' : 'development',
    strictMode: STRICT,
    status: failed ? 'failed' : 'passed',

    passed: results.passed,
    warnings: results.warnings,
    errors: results.errors,
    suggestions: results.suggestions,

    summary: {
      passed: results.passed.length,
      warnings: results.warnings.length,
      errors: results.errors.length,
      suggestions: results.suggestions.length,
    },
  };

  if (JSON_OUTPUT) {
    console.log(JSON.stringify(report, null, 2));
    return failed;
  }

  console.log('\nMEDORBITS GLOBAL -- MOBILE ENVIRONMENT DOCTOR');
  console.log('='.repeat(62));

  console.log(`Application: ${APP.name}`);
  console.log(`Package: ${APP.packageName}`);
  console.log(`Version: ${APP.version}`);
  console.log(`Application ID: ${APP.appId}`);
  console.log(`Platform: ${process.platform}`);
  console.log(`Architecture: ${process.arch}`);
  console.log(`Node.js: ${process.versions.node}`);
  console.log(`Mode: ${PRODUCTION ? 'production' : 'development'}`);
  console.log(`Strict mode: ${STRICT ? 'enabled' : 'disabled'}`);

  console.log('\nPASSED');
  console.log('-'.repeat(62));

  for (const item of results.passed) {
    console.log(`  PASS  ${item}`);
  }

  console.log('\nWARNINGS');
  console.log('-'.repeat(62));

  if (!results.warnings.length) {
    console.log('  None');
  }

  for (const item of results.warnings) {
    console.log(`  WARN  ${item}`);
  }

  console.log('\nERRORS');
  console.log('-'.repeat(62));

  if (!results.errors.length) {
    console.log('  None');
  }

  for (const item of results.errors) {
    console.log(`  FAIL  ${item}`);
  }

  if (FIX_HINTS) {
    console.log('\nRECOMMENDATIONS');
    console.log('-'.repeat(62));

    if (!results.suggestions.length) {
      console.log('  No additional recommendations.');
    }

    for (const item of results.suggestions) {
      console.log(`  FIX   ${item}`);
    }
  }

  console.log('\nSUMMARY');
  console.log('-'.repeat(62));
  console.log(`Passed:       ${results.passed.length}`);
  console.log(`Warnings:     ${results.warnings.length}`);
  console.log(`Errors:       ${results.errors.length}`);
  console.log(`Suggestions:  ${results.suggestions.length}`);
  console.log(`Status:       ${failed ? 'FAILED' : 'PASSED'}`);
  console.log('='.repeat(62));

  return failed;
}

// =============================================================================
// HELP
// =============================================================================

function showHelp() {
  console.log(`
MedOrbits Global -- Mobile Environment Doctor

Options:
  --strict       Treat warnings as failures.
  --production   Enable production security checks.
  --json         Print JSON diagnostics.
  --fix-hints    Display corrective recommendations.
  --help, -h     Show this help.

Examples:
  node scripts/doctor.mjs
  node scripts/doctor.mjs --strict
  node scripts/doctor.mjs --production
  node scripts/doctor.mjs --production --strict
  node scripts/doctor.mjs --json
  node scripts/doctor.mjs --fix-hints
`);
}

// =============================================================================
// MAIN
// =============================================================================

function main() {
  if (!validateArguments()) {
    process.exitCode = 2;
    return;
  }

  if (FLAGS.has('--help') || FLAGS.has('-h')) {
    showHelp();
    return;
  }

  checkRuntime();
  checkPackage();
  checkLockfile();
  checkDependencies();
  checkRequiredFiles();
  checkManifest();
  checkCapacitor();
  checkWebAssets();
  checkAndroid();
  checkIOS();
  checkEnvironment();
  checkGitIgnore();
  checkSecurity();
  checkGitAvailability();

  const failed = printReport();

  if (failed) {
    process.exitCode = 1;
  }
}

// =============================================================================
// EXECUTION
// =============================================================================

main();
