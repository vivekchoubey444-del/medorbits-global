
'use strict';

/**
 * =============================================================================
 * MedOrbits - Dependency Report
 * File: .github/scripts/dependency-report.js
 * Version: 5.0.0
 *
 * Features:
 *   1. Discovers package.json files throughout the repository.
 *   2. Supports npm package-lock.json versions 1, 2 and 3.
 *   3. Validates package manifests and lockfile JSON.
 *   4. Checks direct dependencies against lockfile root metadata.
 *   5. Reports production, development and optional dependencies.
 *   6. Detects missing and inconsistent lockfiles.
 *   7. Detects unsupported lockfile formats.
 *   8. Produces GitHub Actions job summaries.
 *   9. Supports GitHub Actions annotations.
 *  10. Uses bounded, read-only filesystem scanning.
 *
 * Requirements:
 *   - Node.js >= 22
 *   - No third-party dependencies
 *
 * Usage:
 *   node .github/scripts/dependency-report.js
 *
 * Optional:
 *   DEPENDENCY_REPORT_STRICT=true
 *   DEPENDENCY_REPORT_MAX_FILES=20000
 *   DEPENDENCY_REPORT_MAX_FILE_BYTES=10485760
 *
 * =============================================================================
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

// =============================================================================
// CONFIGURATION
// =============================================================================

const ROOT = path.resolve(__dirname, '../..');

const SKIP_DIRECTORIES = new Set([
    '.git',
    '.github',
    '.husky',
    '.vscode',
    'node_modules',
    'coverage',
    'dist',
    'build',
    'out',
    'tmp',
    'temp',
    '.cache',
    '.next',
    '.nuxt',
    '.output',
    '.turbo',
    '.vercel',
    '.serverless',
    '__pycache__',
    '.pytest_cache',
    '.ruff_cache',
    '.venv',
    'venv',
]);

const MAX_FILES = positiveInteger(
    process.env.DEPENDENCY_REPORT_MAX_FILES,
    20000
);

const MAX_FILE_BYTES = positiveInteger(
    process.env.DEPENDENCY_REPORT_MAX_FILE_BYTES,
    10 * 1024 * 1024
);

const STRICT = process.env.DEPENDENCY_REPORT_STRICT === 'true';

const LOCKFILE_NAME = 'package-lock.json';
const MANIFEST_NAME = 'package.json';

const SUPPORTED_LOCKFILE_VERSIONS = new Set([1, 2, 3]);

// =============================================================================
// HELPERS
// =============================================================================

function positiveInteger(value, fallback) {
    if (value === undefined || value === '') {
        return fallback;
    }

    if (!/^\d+$/.test(String(value))) {
        throw new Error(`Invalid positive integer: ${value}`);
    }

    const number = Number(value);

    if (!Number.isSafeInteger(number) || number < 1) {
        throw new Error(`Invalid positive integer: ${value}`);
    }

    return number;
}

function relativePath(filePath) {
    return path.relative(ROOT, filePath).split(path.sep).join('/') || '.';
}

function sha256(content) {
    return crypto
        .createHash('sha256')
        .update(content)
        .digest('hex');
}

function isPlainObject(value) {
    return (
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value)
    );
}

function write(message = '') {
    process.stdout.write(`${message}\n`);
}

function warning(message) {
    process.stderr.write(`[WARN] ${message}\n`);
}

function failure(message) {
    process.stderr.write(`[FAIL] ${message}\n`);
}

// =============================================================================
// STATE
// =============================================================================

const stats = {
    manifests: 0,
    lockfiles: 0,
    dependencies: 0,
    production: 0,
    development: 0,
    optional: 0,
    peer: 0,
    errors: 0,
    warnings: 0,
    skipped: 0,
    scanned: 0,
    truncated: false,
};

const results = [];

// =============================================================================
// ERROR REPORTING
// =============================================================================

function addError(message, filePath) {
    stats.errors++;

    const location = filePath
        ? `${relativePath(filePath)}: `
        : '';

    failure(`${location}${message}`);

    if (process.env.GITHUB_ACTIONS === 'true') {
        const safeMessage = message
            .replace(/%/g, '%25')
            .replace(/\r/g, '%0D')
            .replace(/\n/g, '%0A');

        const safeFile = filePath
            ? relativePath(filePath).replace(/\\/g, '/')
            : '';

        write(
            `::error${safeFile ? ` file=${safeFile}` : ''}::${safeMessage}`
        );
    }
}

function addWarning(message, filePath) {
    stats.warnings++;

    const location = filePath
        ? `${relativePath(filePath)}: `
        : '';

    warning(`${location}${message}`);

    if (process.env.GITHUB_ACTIONS === 'true') {
        const safeMessage = message
            .replace(/%/g, '%25')
            .replace(/\r/g, '%0D')
            .replace(/\n/g, '%0A');

        const safeFile = filePath
            ? relativePath(filePath).replace(/\\/g, '/')
            : '';

        write(
            `::warning${safeFile ? ` file=${safeFile}` : ''}::${safeMessage}`
        );
    }
}

// =============================================================================
// SAFE FILE READING
// =============================================================================

function readRegularFile(filePath) {
    let descriptor;

    try {
        const noFollow = fs.constants.O_NOFOLLOW || 0;

        descriptor = fs.openSync(
            filePath,
            fs.constants.O_RDONLY | noFollow
        );

        const stat = fs.fstatSync(descriptor);

        if (!stat.isFile()) {
            throw new Error('Not a regular file.');
        }

        if (stat.size > MAX_FILE_BYTES) {
            throw new Error(
                `File exceeds the ${MAX_FILE_BYTES}-byte limit.`
            );
        }

        const buffer = fs.readFileSync(descriptor);

        if (buffer.length > MAX_FILE_BYTES) {
            throw new Error(
                `File exceeds the ${MAX_FILE_BYTES}-byte limit.`
            );
        }

        return buffer;
    } finally {
        if (descriptor !== undefined) {
            fs.closeSync(descriptor);
        }
    }
}

function readJson(filePath) {
    const buffer = readRegularFile(filePath);

    let text;

    try {
        text = new TextDecoder('utf-8', {
            fatal: true,
        }).decode(buffer);
    } catch (error) {
        throw new Error(`Invalid UTF-8: ${error.message}`);
    }

    try {
        return {
            data: JSON.parse(text),
            raw: text,
            checksum: sha256(buffer),
        };
    } catch (error) {
        throw new Error(`Invalid JSON: ${error.message}`);
    }
}

// =============================================================================
// DIRECTORY DISCOVERY
// =============================================================================

function discoverManifests() {
    const pending = [ROOT];
    const manifests = [];

    while (pending.length > 0) {
        const directory = pending.pop();

        let entries;

        try {
            entries = fs.readdirSync(directory, {
                withFileTypes: true,
            });
        } catch (error) {
            addError(
                `Cannot read directory: ${error.message}`,
                directory
            );

            continue;
        }

        entries.sort((a, b) => a.name.localeCompare(b.name));

        for (const entry of entries) {
            const fullPath = path.join(directory, entry.name);

            if (entry.isSymbolicLink()) {
                stats.skipped++;
                continue;
            }

            if (entry.isDirectory()) {
                if (SKIP_DIRECTORIES.has(entry.name)) {
                    stats.skipped++;
                    continue;
                }

                pending.push(fullPath);
                continue;
            }

            if (!entry.isFile() || entry.name !== MANIFEST_NAME) {
                continue;
            }

            if (stats.scanned >= MAX_FILES) {
                // Only mark the scan truncated when another eligible
                // package manifest is actually encountered.
                stats.truncated = true;
                pending.length = 0;
                break;
            }

            stats.scanned++;
            manifests.push(fullPath);
        }
    }

    return manifests.sort((a, b) => a.localeCompare(b));
}

// =============================================================================
// MANIFEST VALIDATION
// =============================================================================

function validateManifest(manifest, filePath) {
    if (!isPlainObject(manifest)) {
        addError('package.json root must be a JSON object.', filePath);
        return false;
    }

    if (
        typeof manifest.name !== 'string' ||
        manifest.name.trim() === ''
    ) {
        addWarning('Package name is missing or invalid.', filePath);
    }

    if (
        typeof manifest.version !== 'string' ||
        manifest.version.trim() === ''
    ) {
        addWarning('Package version is missing or invalid.', filePath);
    }

    const dependencySections = [
        'dependencies',
        'devDependencies',
        'optionalDependencies',
        'peerDependencies',
    ];

    for (const section of dependencySections) {
        const dependencies = manifest[section];

        if (dependencies === undefined) {
            continue;
        }

        if (!isPlainObject(dependencies)) {
            addError(
                `${section} must be a JSON object.`,
                filePath
            );

            continue;
        }

        for (const [name, version] of Object.entries(dependencies)) {
            if (
                typeof name !== 'string' ||
                name.trim() === '' ||
                typeof version !== 'string' ||
                version.trim() === ''
            ) {
                addError(
                    `Invalid dependency declaration in ${section}.`,
                    filePath
                );
            }
        }
    }

    return true;
}

// =============================================================================
// LOCKFILE VALIDATION
// =============================================================================

function validateLockfile(lockfile, manifest, lockPath, manifestPath) {
    if (!isPlainObject(lockfile)) {
        addError('Lockfile root must be a JSON object.', lockPath);
        return null;
    }

    const lockVersion = lockfile.lockfileVersion;

    if (
        !Number.isInteger(lockVersion) ||
        !SUPPORTED_LOCKFILE_VERSIONS.has(lockVersion)
    ) {
        addError(
            `Unsupported npm lockfileVersion: ${String(lockVersion)}. Supported versions: 1, 2 and 3.`,
            lockPath
        );

        return null;
    }

    if (lockVersion >= 2 && !isPlainObject(lockfile.packages)) {
        addError(
            'Lockfile is missing its packages object.',
            lockPath
        );

        return null;
    }

    if (lockVersion === 1 && !isPlainObject(lockfile.dependencies)) {
        addError(
            'Version 1 lockfile is missing its dependencies object.',
            lockPath
        );

        return null;
    }

    if (lockVersion >= 2) {
        const rootPackage = lockfile.packages[''];

        if (!isPlainObject(rootPackage)) {
            addError(
                'Lockfile packages object is missing root package metadata.',
                lockPath
            );

            return null;
        }

        const sections = [
            'dependencies',
            'devDependencies',
            'optionalDependencies',
        ];

        for (const section of sections) {
            const declared = manifest[section] || {};
            const locked = rootPackage[section] || {};

            if (!isPlainObject(locked)) {
                addError(
                    `Lockfile root ${section} must be an object.`,
                    lockPath
                );

                continue;
            }

            for (const [name, version] of Object.entries(declared)) {
                if (!Object.prototype.hasOwnProperty.call(locked, name)) {
                    addError(
                        `Dependency "${name}" from ${section} is missing in lockfile root metadata.`,
                        lockPath
                    );

                    continue;
                }

                if (locked[name] !== version) {
                    addError(
                        `Dependency "${name}" has inconsistent version specifications. package.json: "${version}", lockfile: "${locked[name]}".`,
                        lockPath
                    );
                }
            }

            for (const name of Object.keys(locked)) {
                if (!Object.prototype.hasOwnProperty.call(declared, name)) {
                    addWarning(
                        `Lockfile root contains "${name}" in ${section}, but package.json does not.`,
                        lockPath
                    );
                }
            }
        }

        if (
            typeof manifest.name === 'string' &&
            typeof rootPackage.name === 'string' &&
            manifest.name !== rootPackage.name
        ) {
            addError(
                `Package name mismatch. package.json: "${manifest.name}", lockfile: "${rootPackage.name}".`,
                lockPath
            );
        }

        if (
            typeof manifest.version === 'string' &&
            typeof rootPackage.version === 'string' &&
            manifest.version !== rootPackage.version
        ) {
            addError(
                `Package version mismatch. package.json: "${manifest.version}", lockfile: "${rootPackage.version}".`,
                lockPath
            );
        }
    }

    return {
        version: lockVersion,
        packageCount: lockVersion >= 2
            ? Object.keys(lockfile.packages).length
            : countLegacyDependencies(lockfile.dependencies),
    };
}

function countLegacyDependencies(dependencies) {
    if (!isPlainObject(dependencies)) {
        return 0;
    }

    let count = 0;

    for (const dependency of Object.values(dependencies)) {
        count++;

        if (isPlainObject(dependency)) {
            count += countLegacyDependencies(dependency.dependencies);
        }
    }

    return count;
}

// =============================================================================
// DEPENDENCY INVENTORY
// =============================================================================

function inventoryDependencies(manifest) {
    const sections = {
        production: manifest.dependencies || {},
        development: manifest.devDependencies || {},
        optional: manifest.optionalDependencies || {},
        peer: manifest.peerDependencies || {},
    };

    const counts = {
        production: 0,
        development: 0,
        optional: 0,
        peer: 0,
    };

    for (const [section, dependencies] of Object.entries(sections)) {
        if (!isPlainObject(dependencies)) {
            continue;
        }

        counts[section] = Object.keys(dependencies).length;
    }

    const unique = new Set();

    for (const dependencies of Object.values(sections)) {
        if (!isPlainObject(dependencies)) {
            continue;
        }

        for (const name of Object.keys(dependencies)) {
            unique.add(name);
        }
    }

    return {
        ...counts,
        unique: unique.size,
    };
}

// =============================================================================
// PROJECT PROCESSING
// =============================================================================

function processManifest(manifestPath) {
    const directory = path.dirname(manifestPath);
    const lockPath = path.join(directory, LOCKFILE_NAME);

    stats.manifests++;

    let manifestResult;

    try {
        manifestResult = readJson(manifestPath);
    } catch (error) {
        addError(error.message, manifestPath);
        return;
    }

    const manifest = manifestResult.data;

    if (!validateManifest(manifest, manifestPath)) {
        return;
    }

    const inventory = inventoryDependencies(manifest);

    stats.production += inventory.production;
    stats.development += inventory.development;
    stats.optional += inventory.optional;
    stats.peer += inventory.peer;
    stats.dependencies += inventory.unique;

    const result = {
        path: relativePath(manifestPath),
        name: manifest.name || '(unnamed package)',
        version: manifest.version || '(no version)',
        inventory,
        lockfile: null,
    };

    if (!fs.existsSync(lockPath)) {
        if (inventory.unique > 0) {
            addError(
                'package-lock.json is missing for a package with dependencies.',
                manifestPath
            );
        } else {
            addWarning(
                'No package-lock.json found.',
                manifestPath
            );
        }

        results.push(result);
        return;
    }

    let lockResult;

    try {
        lockResult = readJson(lockPath);
        stats.lockfiles++;
    } catch (error) {
        addError(error.message, lockPath);
        results.push(result);
        return;
    }

    const lockInfo = validateLockfile(
        lockResult.data,
        manifest,
        lockPath,
        manifestPath
    );

    result.lockfile = lockInfo
        ? {
            path: relativePath(lockPath),
            version: lockInfo.version,
            packageCount: lockInfo.packageCount,
            checksum: lockResult.checksum,
        }
        : null;

    results.push(result);
}

// =============================================================================
// GITHUB ACTIONS SUMMARY
// =============================================================================

function markdownEscape(value) {
    return String(value)
        .replace(/\|/g, '\\|')
        .replace(/\r?\n/g, ' ');
}

function createSummary() {
    const lines = [];

    lines.push('# MedOrbits Dependency Report');
    lines.push('');
    lines.push(`- **Repository:** \`${relativePath(ROOT)}\``);
    lines.push(`- **Node.js:** \`${process.version}\``);
    lines.push(`- **Package manifests:** ${stats.manifests}`);
    lines.push(`- **Lockfiles:** ${stats.lockfiles}`);
    lines.push(`- **Unique direct dependencies per package, summed:** ${stats.dependencies}`);
    lines.push(`- **Production declarations:** ${stats.production}`);
    lines.push(`- **Development declarations:** ${stats.development}`);
    lines.push(`- **Optional declarations:** ${stats.optional}`);
    lines.push(`- **Peer declarations:** ${stats.peer}`);
    lines.push(`- **Errors:** ${stats.errors}`);
    lines.push(`- **Warnings:** ${stats.warnings}`);
    lines.push('');

    lines.push('## Package inventory');
    lines.push('');
    lines.push('| Package | Version | Production | Development | Optional | Peer | Lockfile |');
    lines.push('|---|---|---:|---:|---:|---:|---|');

    for (const result of results) {
        const lockfile = result.lockfile
            ? `v${result.lockfile.version}`
            : 'Missing / invalid';

        lines.push(
            `| ${markdownEscape(result.path)} ` +
            `| ${markdownEscape(result.version)} ` +
            `| ${result.inventory.production} ` +
            `| ${result.inventory.development} ` +
            `| ${result.inventory.optional} ` +
            `| ${result.inventory.peer} ` +
            `| ${lockfile} |`
        );
    }

    lines.push('');

    lines.push('## Result');
    lines.push('');

    if (stats.errors === 0 && !stats.truncated) {
        lines.push('**PASS:** No dependency manifest or lockfile errors were detected.');
    } else {
        lines.push('**FAIL:** Dependency validation detected errors or an incomplete scan.');
    }

    if (stats.truncated) {
        lines.push('');
        lines.push('The scan reached its configured file limit.');
    }

    lines.push('');
    lines.push('> This report checks manifest and lockfile consistency. It does not establish that dependencies are vulnerability-free.');

    return `${lines.join('\n')}\n`;
}

function writeGitHubSummary(content) {
    const summaryPath = process.env.GITHUB_STEP_SUMMARY;

    if (!summaryPath) {
        return;
    }

    try {
        fs.appendFileSync(summaryPath, content, {
            encoding: 'utf8',
            flag: 'a',
        });

        write('[INFO] GitHub Actions summary written.');
    } catch (error) {
        addError(
            `Unable to write GitHub Actions summary: ${error.message}`
        );
    }
}

// =============================================================================
// MAIN
// =============================================================================

function main() {
    write('[MedOrbits] Dependency report started.');
    write(`[MedOrbits] Repository root: ${ROOT}`);

    const nodeMajor = Number(process.versions.node.split('.')[0]);

    if (!Number.isInteger(nodeMajor) || nodeMajor < 22) {
        addError(
            `Node.js >=22 is required. Current version: ${process.version}`
        );
    }

    let rootStat;

    try {
        rootStat = fs.lstatSync(ROOT);
    } catch (error) {
        addError(`Repository root is unavailable: ${error.message}`);
        printFinalSummary();
        return;
    }

    if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) {
        addError('Repository root must be a real directory.');
        printFinalSummary();
        return;
    }

    const manifests = discoverManifests();

    write(`[INFO] Discovered ${manifests.length} package manifest(s).`);

    for (const manifestPath of manifests) {
        processManifest(manifestPath);
    }

    if (stats.truncated) {
        addError(
            `Manifest discovery exceeded the configured scan limit (${MAX_FILES}).`
        );
    }

    if (stats.manifests === 0) {
        addError('No package.json files were discovered.');
    }

    printFinalSummary();
}

function printFinalSummary() {
    const content = createSummary();

    write('');
    write('==============================================');
    write(' MedOrbits Dependency Report Summary');
    write('==============================================');
    write(`Manifests:          ${stats.manifests}`);
    write(`Lockfiles:          ${stats.lockfiles}`);
    write(`Dependencies:       ${stats.dependencies}`);
    write(`Production:         ${stats.production}`);
    write(`Development:        ${stats.development}`);
    write(`Optional:           ${stats.optional}`);
    write(`Peer:               ${stats.peer}`);
    write(`Warnings:           ${stats.warnings}`);
    write(`Errors:             ${stats.errors}`);
    write(`Skipped entries:    ${stats.skipped}`);
    write(`Scan truncated:     ${stats.truncated ? 'YES' : 'NO'}`);
    write('==============================================');

    if (stats.errors === 0 && !stats.truncated) {
        write('[PASS] Dependency report completed.');
    } else {
        write('[FAIL] Dependency report completed with errors.');
    }

    write('==============================================');
    write('');

    writeGitHubSummary(content);

    if (STRICT && stats.warnings > 0) {
        addError(
            `Strict mode: ${stats.warnings} warning(s) must be resolved.`
        );
    }

    process.exitCode =
        stats.errors > 0 || stats.truncated
            ? 1
            : 0;
}

// =============================================================================
// EXECUTION
// =============================================================================

try {
    main();
} catch (error) {
    addError(`Fatal dependency report error: ${error.message}`);
    process.exitCode = 1;
}
