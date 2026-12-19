#!/usr/bin/env node

'use strict';

/**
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
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import process from 'node:process';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.resolve(SCRIPT_DIR, '..');

const APP = Object.freeze({
  name: 'MedOrbits Global',
  packageName: 'medorbits-mobile',
  version: '3.2.2',
  appId: 'com.medorbits.global',
  nodeMinimumMajor: 22,
  npmMinimumMajor: 10,
  capacitorMajor: 7,
});

const args = process.argv.slice(2);

const FLAGS = new Set(
  args.filter((argument) => argument.startsWith('--')),
);

const VALID_FLAGS = new Set([
  '--strict',
  '--production',
  '--json',
  '--fix-hints',
  '--help',
  '-h',
]);

const STRICT = FLAGS.has('--strict');
const PRODUCTION = FLAGS.has('--production');
const JSON_OUTPUT = FLAGS.has('--json');
const FIX_HINTS = FLAGS.has('--fix-hints');

const results = {
  passed: [],
  warnings: [],
  errors: [],
  suggestions: [],
};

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
  return fs.existsSync(projectPath(relativePath));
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

function commandExists(command) {
  const executable = process.platform === 'win32'
    ? 'where'
    : 'which';

  try {
    execFileSync(executable, [command], {
      stdio: 'ignore',
      timeout: 5000,
    });

    return true;
  } catch {
    return false;
  }
}

function getCommandVersion(command, args = ['--version']) {
  if (!commandExists(command)) {
    return null;
  }

  try {
    return execFileSync(command, args, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 10000,
    }).trim();
  } catch {
    return null;
  }
}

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

function validateArguments() {
  const unknown = [...FLAGS].filter(
    (flag) => !VALID_FLAGS.has(flag),
  );

  if (unknown.length) {
    console.error(`Unknown arguments: ${unknown.join(', ')}`);
    return false;
  }

  return true;
}

function checkRuntime() {
  const nodeVersion = process.versions.node;
  const node = parseVersion(nodeVersion);

  if (!node || node.major < APP.nodeMinimumMajor) {
    fail(
      `Node.js ${APP.nodeMinimumMajor}+ is required. Current: ${nodeVersion}.`,
    );
  } else {
    pass(`Node.js ${nodeVersion}`);
  }

  const npmVersion = getCommandVersion('npm');
  const npm = parseVersion(npmVersion || '');

  if (!npm || npm.major < APP.npmMinimumMajor) {
    warn(
      `npm ${APP.npmMinimumMajor}+ is recommended. Current: ${npmVersion || 'not found'}.`,
    );
  } else {
    pass(`npm ${npmVersion}`);
  }

  pass(`Operating system: ${os.platform()} ${os.arch()}`);
  pass(`Runtime architecture: ${process.arch}`);
}

function checkPackage() {
  const pkg = readJson('package.json');

  if (!pkg) return;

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
    fail('package.json must declare type: module.');
  } else {
    pass('ESM module configuration is enabled.');
  }

  if (pkg.packageManager !== 'npm@10.9.0') {
    warn('Expected packageManager metadata: npm@10.9.0.');
  }

  if (!pkg.scripts) {
    fail('package.json scripts section is missing.');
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
    } else if (!String(version).startsWith('^7.')) {
      warn(`${dependency} does not use a Capacitor 7 range.`);
    } else {
      pass(`${dependency} is declared.`);
    }
  }

  for (const script of [
    'typecheck',
    'lint',
    'test',
  ]) {
    if (pkg.scripts?.[script]) {
      pass(`npm script exists: ${script}`);
    } else {
      warn(`npm script missing: ${script}`);
    }
  }
}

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

function checkDependencies() {
  const pkg = readJson('package.json');

  if (!pkg) return;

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

  if (fs.existsSync(capacitorCorePath)) {
    const core = JSON.parse(
      fs.readFileSync(capacitorCorePath, 'utf8'),
    );

    const major = Number(core.version?.split('.')[0]);

    if (major !== APP.capacitorMajor) {
      fail(
        `Installed Capacitor core major ${major} does not match expected ${APP.capacitorMajor}.`,
      );
    } else {
      pass(`Capacitor Core ${core.version}`);
    }
  }
}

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

function checkCapacitor() {
  const configPath = projectPath('capacitor.config.ts');

  if (!fs.existsSync(configPath)) {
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

  const capCommand = getCommandVersion(
    process.platform === 'win32'
      ? 'npx.cmd'
      : 'npx',
    ['cap', '--version'],
  );

  if (capCommand) {
    pass(`Capacitor CLI: ${capCommand}`);
  } else {
    warn('Capacitor CLI version could not be determined.');
  }
}

function checkWebAssets() {
  if (!exists('www/index.html')) {
    fail('Web entry point www/index.html is missing.');
    return;
  }

  const html = fs.readFileSync(
    projectPath('www/index.html'),
    'utf8',
  );

  if (!/<html[\s>]/i.test(html)) {
    fail('Web entry point has no HTML root element.');
  } else {
    pass('Web HTML entry point is valid at a basic level.');
  }

  if (!/<meta[^>]+name=["']viewport["']/i.test(html)) {
    warn('Web entry point is missing viewport metadata.');
  }

  if (!exists('www/manifest.json')) {
    warn('Web app manifest is missing.');
  }
}

function checkAndroid() {
  const androidDirectory = exists('android');

  if (!androidDirectory) {
    warn('Android native project has not been generated.');
    suggest('Run npx cap add android when Android development is required.');
    return;
  }

  pass('Android project directory exists.');

  const requiredFiles = [
    'android/settings.gradle',
    'android/build.gradle',
    'android/gradlew',
  ];

  for (const file of requiredFiles) {
    if (exists(file)) {
      pass(`Android project file exists: ${file}`);
    } else {
      warn(`Android project file not found: ${file}`);
    }
  }

  if (process.platform === 'win32') {
    if (exists('android/gradlew.bat')) {
      pass('Windows Gradle wrapper exists.');
    }
  }

  const javaVersion = getCommandVersion('java', ['-version']);

  if (javaVersion) {
    pass('Java runtime is available.');
  } else {
    warn('Java runtime was not detected.');
    suggest('Install a compatible JDK and configure JAVA_HOME.');
  }

  const androidHome =
    process.env.ANDROID_HOME ??
    process.env.ANDROID_SDK_ROOT;

  if (androidHome && fs.existsSync(androidHome)) {
    pass('Android SDK environment variable points to an existing directory.');
  } else {
    warn('Android SDK path is not configured or does not exist.');
    suggest('Install Android Studio and configure ANDROID_HOME.');
  }
}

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

  const xcodeVersion = getCommandVersion('xcodebuild', ['-version']);

  if (xcodeVersion) {
    pass('Xcode command-line build tools are available.');
  } else {
    warn('Xcode command-line tools were not detected.');
  }

  const podVersion = getCommandVersion('pod', ['--version']);

  if (podVersion) {
    pass(`CocoaPods ${podVersion}`);
  } else {
    warn('CocoaPods was not detected.');
  }
}

function checkEnvironment() {
  const envExample = projectPath('.env.example');

  if (!fs.existsSync(envExample)) {
    warn('.env.example is missing.');
    return;
  }

  const content = fs.readFileSync(envExample, 'utf8');

  for (const variable of [
    'APP_NAME',
    'APP_VERSION',
    'APP_ENV',
    'API_BASE_URL',
  ]) {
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

  if (
    /^\s*(?:API_KEY|SECRET_KEY|PRIVATE_KEY|PASSWORD)\s*=\s*[^#\s]/im.test(
      content,
    )
  ) {
    fail('.env.example contains a populated secret value.');
  }

  if (PRODUCTION) {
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
  }
}

function checkGitIgnore() {
  if (!exists('.gitignore')) {
    warn('.gitignore is missing.');
    return;
  }

  const content = fs.readFileSync(
    projectPath('.gitignore'),
    'utf8',
  );

  const patterns = [
    'node_modules',
    '.env',
    'dist',
    'coverage',
  ];

  for (const pattern of patterns) {
    if (content.includes(pattern)) {
      pass(`Git ignore covers ${pattern}.`);
    } else {
      warn(`Git ignore may not cover ${pattern}.`);
    }
  }
}

function checkSecurity() {
  const sourceDirectories = [
    'src',
    'www',
  ];

  const secretPattern =
    /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/;

  for (const directory of sourceDirectories) {
    if (!exists(directory)) {
      continue;
    }

    inspectDirectoryForSecrets(directory, secretPattern);
  }
}

function inspectDirectoryForSecrets(relativeDirectory, pattern) {
  const directory = projectPath(relativeDirectory);

  for (const entry of fs.readdirSync(directory, {
    withFileTypes: true,
  })) {
    const absolutePath = path.join(directory, entry.name);

    if (entry.isSymbolicLink()) {
      warn(`Symbolic link found: ${absolutePath}`);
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

    if (
      fs.statSync(absolutePath).size > 2 * 1024 * 1024
    ) {
      continue;
    }

    const extension = path.extname(entry.name).toLowerCase();

    if (
      ![
        '.js',
        '.mjs',
        '.ts',
        '.json',
        '.html',
        '.txt',
        '.env',
      ].includes(extension)
    ) {
      continue;
    }

    const content = fs.readFileSync(absolutePath, 'utf8');

    if (pattern.test(content)) {
      fail(
        `Potential private key detected in ${path.relative(MOBILE_ROOT, absolutePath)}.`,
      );
    }

    if (
      relativeDirectory === 'www' &&
      /(?:api[_-]?secret|private[_-]?key|client[_-]?secret)\s*[:=]\s*["'][^"']{8,}/i.test(content)
    ) {
      warn(
        `Potential sensitive configuration in web asset: ${path.relative(MOBILE_ROOT, absolutePath)}.`,
      );
    }
  }
}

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

function printReport() {
  const failed =
    results.errors.length > 0 ||
    (STRICT && results.warnings.length > 0);

  const report = {
    application: APP.name,
    package: APP.packageName,
    version: APP.version,
    platform: process.platform,
    architecture: process.arch,
    node: process.versions.node,
    environment: PRODUCTION ? 'production' : 'development',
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

  console.log('\nMEDORBITS GLOBAL -- MOBILE DOCTOR');
  console.log('='.repeat(60));
  console.log(`Application: ${APP.name}`);
  console.log(`Version: ${APP.version}`);
  console.log(`Platform: ${process.platform}`);
  console.log(`Architecture: ${process.arch}`);
  console.log(`Node.js: ${process.versions.node}`);
  console.log(`Mode: ${PRODUCTION ? 'production' : 'development'}`);

  console.log('\nPASSED');
  console.log('-'.repeat(60));

  for (const item of results.passed) {
    console.log(`  PASS  ${item}`);
  }

  console.log('\nWARNINGS');
  console.log('-'.repeat(60));

  if (!results.warnings.length) {
    console.log('  None');
  }

  for (const item of results.warnings) {
    console.log(`  WARN  ${item}`);
  }

  console.log('\nERRORS');
  console.log('-'.repeat(60));

  if (!results.errors.length) {
    console.log('  None');
  }

  for (const item of results.errors) {
    console.log(`  FAIL  ${item}`);
  }

  if (FIX_HINTS) {
    console.log('\nRECOMMENDATIONS');
    console.log('-'.repeat(60));

    if (!results.suggestions.length) {
      console.log('  No additional recommendations.');
    }

    for (const item of results.suggestions) {
      console.log(`  FIX   ${item}`);
    }
  }

  console.log('\nSUMMARY');
  console.log('-'.repeat(60));
  console.log(`Passed:       ${results.passed.length}`);
  console.log(`Warnings:     ${results.warnings.length}`);
  console.log(`Errors:       ${results.errors.length}`);
  console.log(`Suggestions:  ${results.suggestions.length}`);
  console.log(`Status:       ${failed ? 'FAILED' : 'PASSED'}`);
  console.log('='.repeat(60));

  return failed;
}

function showHelp() {
  console.log(`
MedOrbits Global Mobile Doctor

Options:
  --strict       Treat warnings as failures
  --production   Enable production checks
  --json         Print JSON diagnostics
  --fix-hints    Display recommended corrective actions
  --help, -h     Show this help

Examples:
  node scripts/doctor.mjs
  node scripts/doctor.mjs --strict
  node scripts/doctor.mjs --production --strict
  node scripts/doctor.mjs --json
  node scripts/doctor.mjs --fix-hints
`);
}

function main() {
  const unknownFlags = [...FLAGS].filter(
    (flag) => !VALID_FLAGS.has(flag),
  );

  if (unknownFlags.length) {
    console.error(`Unknown options: ${unknownFlags.join(', ')}`);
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

main();
