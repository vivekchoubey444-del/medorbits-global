
'use strict';

/**
 * =============================================================================
 * MedOrbits API - Repository Validation
 * File: /api/scripts/check.js
 * Version: 3.0.0
 *
 * Validates:
 *   1. JavaScript syntax (.js, .cjs, .mjs).
 *   2. JSON syntax (.json).
 *   3. Filesystem traversal and file access.
 *   4. Child-process execution and timeout errors.
 *   5. UTF-8 validity and file-size limits.
 *
 * Safety:
 *   - Read-only validation.
 *   - Does not modify source files.
 *   - Does not intentionally follow symbolic links.
 *   - Does not install dependencies.
 *   - Does not execute application code.
 *   - Uses Node.js --check for JavaScript syntax.
 *
 * Requirements:
 *   - Node.js >= 22
 *
 * =============================================================================
 */

// =============================================================================
// DEPENDENCIES
// =============================================================================

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { TextDecoder } = require('node:util');

// =============================================================================
// CONFIGURATION
// =============================================================================

const ROOT = path.resolve(__dirname, '..');

const SKIP_DIRECTORIES = new Set([
    '.git',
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

const JAVASCRIPT_EXTENSIONS = new Set([
    '.js',
    '.cjs',
    '.mjs',
]);

const JSON_EXTENSION = '.json';

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_BUFFER_BYTES = 10 * 1024 * 1024;
const CHILD_TIMEOUT_MS = 30000;
const DEFAULT_MAX_FILES = 20000;

function positiveInteger(value, fallback) {
    if (value === undefined || value === '') {
        return fallback;
    }

    if (!/^\d+$/.test(String(value))) {
        throw new Error(`Expected a positive integer, received: ${value}`);
    }

    const parsed = Number(value);

    if (!Number.isSafeInteger(parsed) || parsed < 1) {
        throw new Error(`Expected a positive integer, received: ${value}`);
    }

    return parsed;
}

const MAX_FILES = positiveInteger(
    process.env.CHECK_MAX_FILES,
    DEFAULT_MAX_FILES
);

// =============================================================================
// STATE
// =============================================================================

const stats = {
    checked: 0,
    javascript: 0,
    json: 0,
    skipped: 0,
    directories: 0,
    failures: 0,
    truncated: false,
};

// =============================================================================
// OUTPUT
// =============================================================================

function relativeFile(filePath) {
    return path.relative(ROOT, filePath) || '.';
}

function reportFailure(filePath, message) {
    stats.failures++;

    process.stderr.write(
        `\n[FAIL] ${relativeFile(filePath)}\n${message}\n`
    );
}

function reportWarning(message) {
    process.stderr.write(`[WARN] ${message}\n`);
}

function reportInfo(message) {
    process.stdout.write(`[INFO] ${message}\n`);
}

// =============================================================================
// FILE TYPE VALIDATION
// =============================================================================

function isJavaScriptFile(filePath) {
    return JAVASCRIPT_EXTENSIONS.has(
        path.extname(filePath).toLowerCase()
    );
}

function isJsonFile(filePath) {
    return path.extname(filePath).toLowerCase() === JSON_EXTENSION;
}

function isSupportedFile(filePath) {
    return isJavaScriptFile(filePath) || isJsonFile(filePath);
}

// =============================================================================
// FILESYSTEM SAFETY
// =============================================================================

function assertRegularFile(filePath) {
    const stat = fs.lstatSync(filePath);

    if (stat.isSymbolicLink()) {
        throw new Error('Symbolic links are not permitted.');
    }

    if (!stat.isFile()) {
        throw new Error('Path is not a regular file.');
    }

    if (stat.size > MAX_FILE_BYTES) {
        throw new Error(
            `File exceeds the maximum permitted size of ${MAX_FILE_BYTES} bytes.`
        );
    }

    return stat;
}

function readRegularFile(filePath) {
    let descriptor;

    try {
        // Reject the final path component if it is a symbolic link
        // on platforms that support O_NOFOLLOW.
        const noFollow = fs.constants.O_NOFOLLOW || 0;

        descriptor = fs.openSync(
            filePath,
            fs.constants.O_RDONLY | noFollow
        );

        const stat = fs.fstatSync(descriptor);

        if (!stat.isFile()) {
            throw new Error('Opened path is not a regular file.');
        }

        if (stat.size > MAX_FILE_BYTES) {
            throw new Error(
                `File exceeds the maximum permitted size of ${MAX_FILE_BYTES} bytes.`
            );
        }

        const content = fs.readFileSync(descriptor);

        if (content.length > MAX_FILE_BYTES) {
            throw new Error(
                `File exceeds the maximum permitted size of ${MAX_FILE_BYTES} bytes.`
            );
        }

        return content;
    } finally {
        if (descriptor !== undefined) {
            fs.closeSync(descriptor);
        }
    }
}

// =============================================================================
// JAVASCRIPT VALIDATION
// =============================================================================

function checkJavaScript(filePath) {
    stats.checked++;
    stats.javascript++;

    try {
        assertRegularFile(filePath);

        const result = spawnSync(
            process.execPath,
            ['--check', filePath],
            {
                encoding: 'utf8',
                maxBuffer: MAX_BUFFER_BYTES,
                windowsHide: true,
                timeout: CHILD_TIMEOUT_MS,
                cwd: ROOT,
                shell: false,
                env: process.env,
            }
        );

        if (result.error) {
            const code = result.error.code
                ? ` (${result.error.code})`
                : '';

            reportFailure(
                filePath,
                `Unable to complete JavaScript syntax check${code}: ${result.error.message}`
            );

            return;
        }

        if (result.signal) {
            reportFailure(
                filePath,
                `JavaScript syntax checker terminated by signal: ${result.signal}`
            );

            return;
        }

        if (result.status !== 0) {
            const output = [
                result.stderr,
                result.stdout,
            ]
                .filter(Boolean)
                .join('\n')
                .trim();

            reportFailure(
                filePath,
                output || `Node.js exited with status ${result.status}.`
            );

            return;
        }

        if (result.status === null) {
            reportFailure(
                filePath,
                'JavaScript syntax checker did not return an exit status.'
            );
        }
    } catch (error) {
        reportFailure(
            filePath,
            `JavaScript validation error: ${error.message}`
        );
    }
}

// =============================================================================
// JSON VALIDATION
// =============================================================================

function checkJson(filePath) {
    stats.checked++;
    stats.json++;

    try {
        assertRegularFile(filePath);

        const raw = readRegularFile(filePath);

        let content;

        try {
            content = new TextDecoder('utf-8', {
                fatal: true,
            }).decode(raw);
        } catch (error) {
            throw new Error(`Invalid UTF-8 encoding: ${error.message}`);
        }

        JSON.parse(content);
    } catch (error) {
        reportFailure(
            filePath,
            `Invalid or unreadable JSON: ${error.message}`
        );
    }
}

// =============================================================================
// DIRECTORY TRAVERSAL
// =============================================================================

function walk(startDirectory) {
    const pending = [startDirectory];

    while (pending.length > 0) {
        const directory = pending.pop();

        let entries;

        try {
            entries = fs.readdirSync(directory, {
                withFileTypes: true,
            });

            stats.directories++;
        } catch (error) {
            reportFailure(
                directory,
                `Unable to read directory: ${error.message}`
            );

            continue;
        }

        // Deterministic scan order.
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

            if (!entry.isFile()) {
                stats.skipped++;
                continue;
            }

            if (!isSupportedFile(fullPath)) {
                stats.skipped++;
                continue;
            }

            if (stats.checked >= MAX_FILES) {
                stats.truncated = true;

                reportFailure(
                    fullPath,
                    `Maximum scan limit reached (${MAX_FILES} files). Increase CHECK_MAX_FILES to scan more files.`
                );

                pending.length = 0;
                break;
            }

            if (isJavaScriptFile(fullPath)) {
                checkJavaScript(fullPath);
            } else if (isJsonFile(fullPath)) {
                checkJson(fullPath);
            }
        }
    }
}

// =============================================================================
// ROOT VALIDATION
// =============================================================================

function validateRoot() {
    let stat;

    try {
        stat = fs.lstatSync(ROOT);
    } catch (error) {
        reportFailure(
            ROOT,
            `API root directory is unavailable: ${error.message}`
        );

        return false;
    }

    if (stat.isSymbolicLink()) {
        reportFailure(
            ROOT,
            'API root must not be a symbolic link.'
        );

        return false;
    }

    if (!stat.isDirectory()) {
        reportFailure(
            ROOT,
            'API root path is not a directory.'
        );

        return false;
    }

    return true;
}

// =============================================================================
// SUMMARY
// =============================================================================

function printSummary() {
    console.log('\n==============================================');
    console.log(' MedOrbits API - Validation Summary');
    console.log('==============================================');

    console.log(`Root:              ${ROOT}`);
    console.log(`Node.js:           ${process.version}`);
    console.log(`Directories:       ${stats.directories}`);
    console.log(`JavaScript files:  ${stats.javascript}`);
    console.log(`JSON files:        ${stats.json}`);
    console.log(`Total checked:     ${stats.checked}`);
    console.log(`Skipped entries:   ${stats.skipped}`);
    console.log(`Maximum files:     ${MAX_FILES}`);
    console.log(`Scan truncated:    ${stats.truncated ? 'YES' : 'NO'}`);
    console.log(`Failures:          ${stats.failures}`);

    console.log('==============================================');

    if (stats.failures === 0 && !stats.truncated) {
        console.log('[PASS] All checked files are valid.');
    } else {
        console.error(
            `[FAIL] Validation found ${stats.failures} failure(s).`
        );
    }

    console.log('==============================================\n');
}

// =============================================================================
// MAIN
// =============================================================================

function main() {
    console.log('[MedOrbits] Starting API repository validation...');
    console.log(`[MedOrbits] Root directory: ${ROOT}`);

    const nodeMajor = Number(process.versions.node.split('.')[0]);

    if (!Number.isInteger(nodeMajor) || nodeMajor < 22) {
        reportFailure(
            ROOT,
            `Node.js >=22.0.0 is required. Current version: ${process.version}`
        );

        printSummary();
        return;
    }

    if (!validateRoot()) {
        printSummary();
        return;
    }

    walk(ROOT);

    printSummary();
}

// =============================================================================
// EXECUTION
// =============================================================================

try {
    main();
} catch (error) {
    reportFailure(
        ROOT,
        `Fatal validation error: ${error.message}`
    );

    printSummary();
} finally {
    process.exitCode = stats.failures > 0 ? 1 : 0;
}
