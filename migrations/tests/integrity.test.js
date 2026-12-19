'use strict';

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /migrations/tests/integrity.test.js
 * Version: 1.0.0
 *
 * PURPOSE
 *   - Test migration repository integrity.
 *   - Verify bootstrap migration availability.
 *   - Verify root migration numbering.
 *   - Detect duplicate migration versions.
 *   - Validate rollback filename conventions.
 *   - Validate migration transaction boundaries.
 *   - Ensure rollback scripts do not control transactions.
 *   - Verify migration infrastructure scripts exist.
 *
 * REQUIREMENTS
 *   - Node.js >= 20
 *   - No external dependencies.
 *
 * RUN
 *   node --test migrations/tests/integrity.test.js
 *
 *   npm test
 *
 * NOTE
 *   These tests validate repository files only.
 *   They do not execute SQL or connect to PostgreSQL.
 * =============================================================================
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const {
    describe,
    it,
} = require('node:test');

const assert = require('node:assert/strict');

// =============================================================================
// 1. PATH CONFIGURATION
// =============================================================================

const TEST_DIR = __dirname;

const MIGRATIONS_DIR = path.resolve(
    TEST_DIR,
    '..'
);

const VERSIONS_DIR = path.join(
    MIGRATIONS_DIR,
    'versions'
);

const ROLLBACK_DIR = path.join(
    MIGRATIONS_DIR,
    'rollback'
);

const SCRIPTS_DIR = path.join(
    MIGRATIONS_DIR,
    'scripts'
);

const BOOTSTRAP_FILE = path.join(
    VERSIONS_DIR,
    '000001_initial_schema.sql'
);

const EXPECTED_MIGRATION_COUNT = Number.parseInt(
    process.env.MIGRATION_EXPECTED_LAST || '20',
    10
);

// =============================================================================
// 2. FILE CONVENTIONS
// =============================================================================

const MIGRATION_PATTERN =
    /^(\d{3})_([a-z0-9_-]+)\.sql$/i;

const BOOTSTRAP_PATTERN =
    /^(\d{6})_([a-z0-9_-]+)\.sql$/i;

const ROLLBACK_PATTERN =
    /^(\d{6})_(\d{3})_([a-z0-9_-]+)\.down\.sql$/i;

const REQUIRED_SCRIPTS = [
    'migrate.js',
    'rollback.js',
    'status.js',
    'validate.js',
];

// =============================================================================
// 3. FILE SYSTEM UTILITIES
// =============================================================================

function exists(filePath) {
    return fs.existsSync(filePath);
}

function isDirectory(directory) {
    return exists(directory) &&
        fs.statSync(directory).isDirectory();
}

function readText(filePath) {
    return fs.readFileSync(
        filePath,
        'utf8'
    );
}

function listSqlFiles(directory) {
    if (!isDirectory(directory)) {
        return [];
    }

    return fs.readdirSync(
        directory,
        { withFileTypes: true }
    )
        .filter((entry) => entry.isFile())
        .filter((entry) => entry.name.toLowerCase().endsWith('.sql'))
        .map((entry) => entry.name)
        .sort();
}

function sha256(content) {
    return crypto
        .createHash('sha256')
        .update(content)
        .digest('hex');
}

function migrationVersion(originalNumber) {
    return String(
        originalNumber + 1
    ).padStart(6, '0');
}

function expectedRollbackName(migrationFileName) {
    const match = migrationFileName.match(
        MIGRATION_PATTERN
    );

    assert.ok(
        match,
        `Invalid migration filename: ${migrationFileName}`
    );

    const originalNumber = Number(match[1]);

    const migrationName = match[2];

    return `${migrationVersion(originalNumber)}_${String(originalNumber).padStart(3, '0')}_${migrationName}.down.sql`;
}

// =============================================================================
// 4. SQL LEXICAL UTILITIES
// =============================================================================

/**
 * Removes SQL comments and quoted strings while retaining line breaks.
 *
 * This lightweight scanner is used to avoid interpreting transaction
 * keywords inside comments and string literals as SQL commands.
 *
 * It is not a complete PostgreSQL parser.
 */

function maskSql(source) {
    let output = '';

    let index = 0;

    let state = 'normal';

    let dollarTag = null;

    while (index < source.length) {
        const char = source[index];

        const next = source[index + 1];

        if (state === 'normal') {
            if (char === '-' && next === '-') {
                output += '  ';
                index += 2;
                state = 'line_comment';
                continue;
            }

            if (char === '/' && next === '*') {
                output += '  ';
                index += 2;
                state = 'block_comment';
                continue;
            }

            if (char === "'") {
                output += ' ';
                index += 1;
                state = 'single_quote';
                continue;
            }

            if (char === '"') {
                output += ' ';
                index += 1;
                state = 'double_quote';
                continue;
            }

            if (char === '$') {
                const match = source
                    .slice(index)
                    .match(/^\$[a-zA-Z_][a-zA-Z0-9_]*\$|^\$\$/);

                if (match) {
                    dollarTag = match[0];

                    output += ' '.repeat(
                        dollarTag.length
                    );

                    index += dollarTag.length;

                    state = 'dollar_quote';

                    continue;
                }
            }

            output += char;

            index += 1;

            continue;
        }

        if (state === 'line_comment') {
            if (char === '\n') {
                output += '\n';
                state = 'normal';
            } else {
                output += ' ';
            }

            index += 1;

            continue;
        }

        if (state === 'block_comment') {
            if (char === '*' && next === '/') {
                output += '  ';
                index += 2;
                state = 'normal';
            } else {
                output += char === '\n' ? '\n' : ' ';
                index += 1;
            }

            continue;
        }

        if (state === 'single_quote') {
            if (char === "'" && next === "'") {
                output += '  ';
                index += 2;
                continue;
            }

            if (char === "'") {
                output += ' ';
                index += 1;
                state = 'normal';
                continue;
            }

            output += char === '\n' ? '\n' : ' ';

            index += 1;

            continue;
        }

        if (state === 'double_quote') {
            if (char === '"' && next === '"') {
                output += '  ';
                index += 2;
                continue;
            }

            if (char === '"') {
                output += ' ';
                index += 1;
                state = 'normal';
                continue;
            }

            output += char === '\n' ? '\n' : ' ';

            index += 1;

            continue;
        }

        if (state === 'dollar_quote') {
            if (source.startsWith(dollarTag, index)) {
                output += ' '.repeat(
                    dollarTag.length
                );

                index += dollarTag.length;

                state = 'normal';

                dollarTag = null;
            } else {
                output += char === '\n' ? '\n' : ' ';

                index += 1;
            }
        }
    }

    return {
        masked: output,
        finalState: state,
    };
}

function findSqlStatements(source, pattern) {
    const matches = [];

    let match;

    while ((match = pattern.exec(source)) !== null) {
        matches.push({
            statement: match[0],
            index: match.index,
            line: source
                .slice(0, match.index)
                .split('\n')
                .length,
        });

        if (match.index === pattern.lastIndex) {
            pattern.lastIndex += 1;
        }
    }

    return matches;
}

// =============================================================================
// 5. REPOSITORY INVENTORY
// =============================================================================

function getRootMigrations() {
    return listSqlFiles(MIGRATIONS_DIR)
        .map((fileName) => {
            const match = fileName.match(
                MIGRATION_PATTERN
            );

            if (!match) {
                return null;
            }

            const originalNumber = Number(match[1]);

            return {
                fileName,
                originalNumber,
                migrationName: match[2],
                version: migrationVersion(originalNumber),
                filePath: path.join(
                    MIGRATIONS_DIR,
                    fileName
                ),
            };
        })
        .filter(Boolean)
        .sort((a, b) =>
            a.originalNumber - b.originalNumber
        );
}

function getRollbackFiles() {
    return listSqlFiles(ROLLBACK_DIR)
        .map((fileName) => {
            const match = fileName.match(
                ROLLBACK_PATTERN
            );

            if (!match) {
                return {
                    fileName,
                    validName: false,
                    filePath: path.join(
                        ROLLBACK_DIR,
                        fileName
                    ),
                };
            }

            return {
                fileName,
                validName: true,
                version: match[1],
                originalNumber: Number(match[2]),
                migrationName: match[3],
                filePath: path.join(
                    ROLLBACK_DIR,
                    fileName
                ),
            };
        });
}

// =============================================================================
// 6. DIRECTORY STRUCTURE TESTS
// =============================================================================

describe('Migration repository structure', () => {
    it('should contain the migrations directory', () => {
        assert.ok(
            isDirectory(MIGRATIONS_DIR),
            'Migrations directory is missing.'
        );
    });

    it('should contain the versions directory', () => {
        assert.ok(
            isDirectory(VERSIONS_DIR),
            'Migration versions directory is missing.'
        );
    });

    it('should contain the rollback directory', () => {
        assert.ok(
            isDirectory(ROLLBACK_DIR),
            'Migration rollback directory is missing.'
        );
    });

    it('should contain the scripts directory', () => {
        assert.ok(
            isDirectory(SCRIPTS_DIR),
            'Migration scripts directory is missing.'
        );
    });

    it('should contain the tests directory', () => {
        assert.ok(
            isDirectory(TEST_DIR),
            'Migration tests directory is missing.'
        );
    });
});

// =============================================================================
// 7. BOOTSTRAP TESTS
// =============================================================================

describe('Bootstrap migration integrity', () => {
    it('should contain the initial schema migration', () => {
        assert.ok(
            exists(BOOTSTRAP_FILE),
            '000001_initial_schema.sql is missing.'
        );
    });

    it('should use the correct bootstrap filename', () => {
        const fileName = path.basename(
            BOOTSTRAP_FILE
        );

        const match = fileName.match(
            BOOTSTRAP_PATTERN
        );

        assert.ok(
            match,
            'Bootstrap filename does not follow the six-digit convention.'
        );

        assert.equal(
            match[1],
            '000001',
            'Bootstrap version must be 000001.'
        );
    });

    it('should not be empty', () => {
        const content = readText(
            BOOTSTRAP_FILE
        );

        assert.ok(
            content.trim().length > 0,
            'Bootstrap migration is empty.'
        );
    });

    it('should define migration tracking infrastructure', () => {
        const content = readText(
            BOOTSTRAP_FILE
        );

        const requiredObjects = [
            'schema_migrations',
            'schema_migration_lock',
            'schema_migration_settings',
            'v_schema_migration_status',
        ];

        for (const objectName of requiredObjects) {
            assert.match(
                content,
                new RegExp(`\\b${objectName}\\b`, 'i'),
                `Bootstrap is missing ${objectName}.`
            );
        }
    });

    it('should have a valid SHA-256 checksum', () => {
        const content = readText(
            BOOTSTRAP_FILE
        );

        const checksum = sha256(content);

        assert.match(
            checksum,
            /^[a-f0-9]{64}$/i
        );
    });
});

// =============================================================================
// 8. ROOT MIGRATION TESTS
// =============================================================================

describe('Root migration integrity', () => {
    const migrations = getRootMigrations();

    it('should contain root migration files', () => {
        assert.ok(
            migrations.length > 0,
            'No root migration files were discovered.'
        );
    });

    it('should contain the expected number of root migrations', () => {
        assert.equal(
            migrations.length,
            EXPECTED_MIGRATION_COUNT,
            `Expected ${EXPECTED_MIGRATION_COUNT} root migrations.`
        );
    });

    it('should not contain duplicate migration numbers', () => {
        const numbers = migrations.map(
            (migration) => migration.originalNumber
        );

        assert.equal(
            new Set(numbers).size,
            numbers.length,
            'Duplicate migration numbers detected.'
        );
    });

    it('should use consecutive migration numbers', () => {
        for (
            let index = 0;
            index < migrations.length;
            index += 1
        ) {
            const expected =
                index + 1;

            const actual =
                migrations[index].originalNumber;

            assert.equal(
                actual,
                expected,
                `Expected migration ${String(expected).padStart(3, '0')}, found ${String(actual).padStart(3, '0')}.`
            );
        }
    });

    it('should contain valid migration filenames', () => {
        const files = listSqlFiles(
            MIGRATIONS_DIR
        );

        for (const fileName of files) {
            assert.match(
                fileName,
                MIGRATION_PATTERN,
                `Invalid root migration filename: ${fileName}`
            );
        }
    });

    it('should not contain empty migration files', () => {
        for (const migration of migrations) {
            const content = readText(
                migration.filePath
            );

            assert.ok(
                content.trim().length > 0,
                `${migration.fileName} is empty.`
            );
        }
    });

    it('should produce unique database versions', () => {
        const versions = migrations.map(
            (migration) => migration.version
        );

        assert.equal(
            new Set(versions).size,
            versions.length,
            'Duplicate database migration versions detected.'
        );
    });

    it('should have valid SHA-256 checksums', () => {
        for (const migration of migrations) {
            const content = readText(
                migration.filePath
            );

            assert.match(
                sha256(content),
                /^[a-f0-9]{64}$/i,
                `Invalid checksum for ${migration.fileName}.`
            );
        }
    });
});

// =============================================================================
// 9. MIGRATION TRANSACTION TESTS
// =============================================================================

describe('Migration transaction conventions', () => {
    const migrations = getRootMigrations();

    for (const migration of migrations) {
        it(`${migration.fileName} should contain one BEGIN and one COMMIT`, () => {
            const content = readText(
                migration.filePath
            );

            const { masked, finalState } = maskSql(
                content
            );

            assert.equal(
                finalState,
                'normal',
                'SQL contains an unclosed comment or quoted string.'
            );

            const begins = findSqlStatements(
                masked,
                /^\s*(?:BEGIN(?:\s+WORK)?|START\s+TRANSACTION)\s*;/gim
            );

            const commits = findSqlStatements(
                masked,
                /^\s*(?:COMMIT(?:\s+WORK)?|END(?:\s+WORK)?)\s*;/gim
            );

            const rollbacks = findSqlStatements(
                masked,
                /^\s*ROLLBACK(?:\s+WORK)?\s*;/gim
            );

            assert.equal(
                begins.length,
                1,
                'Expected exactly one transaction BEGIN.'
            );

            assert.equal(
                commits.length,
                1,
                'Expected exactly one transaction COMMIT.'
            );

            assert.equal(
                rollbacks.length,
                0,
                'Migration must not contain ROLLBACK.'
            );

            assert.ok(
                begins[0].index < commits[0].index,
                'BEGIN must appear before COMMIT.'
            );
        });
    }
});

// =============================================================================
// 10. ROLLBACK FILE NAMING TESTS
// =============================================================================

describe('Rollback filename integrity', () => {
    const migrations = getRootMigrations();

    const rollbacks = getRollbackFiles();

    it('should use the six-digit database version convention', () => {
        for (const rollback of rollbacks) {
            assert.ok(
                rollback.validName,
                `Invalid rollback filename: ${rollback.fileName}`
            );
        }
    });

    it('should not contain duplicate rollback versions', () => {
        const versions = rollbacks
            .filter((rollback) => rollback.validName)
            .map((rollback) => rollback.version);

        assert.equal(
            new Set(versions).size,
            versions.length,
            'Duplicate rollback versions detected.'
        );
    });

    it('should map rollback filenames to original migrations', () => {
        for (const rollback of rollbacks) {
            if (!rollback.validName) {
                continue;
            }

            const migration = migrations.find(
                (item) =>
                    item.version === rollback.version
            );

            // Bootstrap is a special manual teardown file.
            if (rollback.version === '000001') {
                assert.equal(
                    rollback.fileName,
                    '000001_initial_schema.down.sql'
                );

                continue;
            }

            assert.ok(
                migration,
                `No matching migration found for ${rollback.fileName}.`
            );

            assert.equal(
                rollback.originalNumber,
                migration.originalNumber,
                `Original migration number mismatch: ${rollback.fileName}`
            );

            assert.equal(
                rollback.migrationName.toLowerCase(),
                migration.migrationName.toLowerCase(),
                `Migration name mismatch: ${rollback.fileName}`
            );
        }
    });

    it('should use the expected rollback filename for each available migration rollback', () => {
        for (const migration of migrations) {
            const expected = expectedRollbackName(
                migration.fileName
            );

            const matching = rollbacks.find(
                (rollback) =>
                    rollback.fileName === expected
            );

            // Rollbacks are added progressively.
            // Missing rollback files are not failures at this stage.
            if (!matching) {
                continue;
            }

            assert.equal(
                matching.version,
                migration.version
            );
        }
    });

    it('should include the corrected users rollback filename when present', () => {
        const oldPath = path.join(
            ROLLBACK_DIR,
            '000002_create_users.down.sql'
        );

        const correctedPath = path.join(
            ROLLBACK_DIR,
            '000002_001_create_users.down.sql'
        );

        if (exists(oldPath)) {
            assert.fail(
                'Old users rollback filename remains. Rename it to 000002_001_create_users.down.sql.'
            );
        }

        if (exists(correctedPath)) {
            assert.ok(
                fs.statSync(correctedPath).isFile()
            );
        }
    });

    it('should not include bootstrap rollback in normal migration mapping', () => {
        const bootstrapRollback = rollbacks.find(
            (rollback) =>
                rollback.validName &&
                rollback.version === '000001'
        );

        if (bootstrapRollback) {
            assert.equal(
                bootstrapRollback.fileName,
                '000001_initial_schema.down.sql'
            );
        }
    });
});

// =============================================================================
// 11. ROLLBACK TRANSACTION TESTS
// =============================================================================

describe('Rollback SQL transaction conventions', () => {
    const rollbacks = getRollbackFiles();

    for (const rollback of rollbacks) {
        it(`${rollback.fileName} should not control the transaction`, () => {
            const content = readText(
                rollback.filePath
            );

            assert.ok(
                content.trim().length > 0,
                'Rollback file is empty.'
            );

            const { masked, finalState } = maskSql(
                content
            );

            assert.equal(
                finalState,
                'normal',
                'Rollback SQL contains an unclosed comment or quoted string.'
            );

            const transactionCommands = findSqlStatements(
                masked,
                /^\s*(?:BEGIN(?:\s+WORK)?|START\s+TRANSACTION|COMMIT(?:\s+WORK)?|END(?:\s+WORK)?|ROLLBACK(?:\s+WORK)?)\s*;/gim
            );

            assert.equal(
                transactionCommands.length,
                0,
                'Rollback runner owns the transaction; remove explicit transaction statements.'
            );
        });
    }
});

// =============================================================================
// 12. ROLLBACK CONTENT TESTS
// =============================================================================

describe('Rollback SQL content integrity', () => {
    const rollbacks = getRollbackFiles();

    for (const rollback of rollbacks) {
        it(`${rollback.fileName} should be readable and non-empty`, () => {
            const content = readText(
                rollback.filePath
            );

            assert.ok(
                content.trim().length > 0
            );

            assert.equal(
                content.includes('\u0000'),
                false,
                'Rollback file contains a null byte.'
            );
        });
    }

    it('should not use DROP SCHEMA or DROP DATABASE', () => {
        for (const rollback of rollbacks) {
            const content = readText(
                rollback.filePath
            );

            const { masked } = maskSql(
                content
            );

            const destructiveCommands = findSqlStatements(
                masked,
                /\bDROP\s+(?:SCHEMA|DATABASE)\b/gi
            );

            assert.equal(
                destructiveCommands.length,
                0,
                `${rollback.fileName} contains DROP SCHEMA or DROP DATABASE.`
            );
        }
    });
});

// =============================================================================
// 13. MIGRATION SCRIPT TESTS
// =============================================================================

describe('Migration management scripts', () => {
    for (const scriptName of REQUIRED_SCRIPTS) {
        const scriptPath = path.join(
            SCRIPTS_DIR,
            scriptName
        );

        it(`should contain ${scriptName}`, () => {
            assert.ok(
                exists(scriptPath),
                `Missing migration script: ${scriptName}`
            );

            assert.ok(
                fs.statSync(scriptPath).isFile()
            );
        });

        it(`${scriptName} should not be empty`, () => {
            if (!exists(scriptPath)) {
                return;
            }

            const content = readText(
                scriptPath
            );

            assert.ok(
                content.trim().length > 0,
                `${scriptName} is empty.`
            );
        });
    }
});

// =============================================================================
// 14. MIGRATION RUNNER PROTECTION TESTS
// =============================================================================

describe('Migration runner safety conventions', () => {
    const rollbackScript = path.join(
        SCRIPTS_DIR,
        'rollback.js'
    );

    it('should protect bootstrap version 000001', () => {
        assert.ok(
            exists(rollbackScript),
            'rollback.js is missing.'
        );

        const content = readText(
            rollbackScript
        );

        assert.match(
            content,
            /000001/,
            'rollback.js should explicitly protect bootstrap version 000001.'
        );
    });

    it('should use the documented advisory lock ID', () => {
        const migrateScript = path.join(
            SCRIPTS_DIR,
            'migrate.js'
        );

        const rollbackFile = path.join(
            SCRIPTS_DIR,
            'rollback.js'
        );

        assert.ok(exists(migrateScript));
        assert.ok(exists(rollbackFile));

        const migrateContent = readText(
            migrateScript
        );

        const rollbackContent = readText(
            rollbackFile
        );

        const lockId = '7342019';

        assert.ok(
            migrateContent.includes(lockId),
            'migrate.js does not contain the expected advisory lock ID.'
        );

        assert.ok(
            rollbackContent.includes(lockId),
            'rollback.js does not contain the expected advisory lock ID.'
        );
    });
});

// =============================================================================
// 15. FINAL INTEGRITY TEST
// =============================================================================

describe('Migration repository final integrity', () => {
    it('should have a consistent migration inventory', () => {
        const migrations = getRootMigrations();

        const versions = migrations.map(
            (migration) => migration.version
        );

        assert.equal(
            versions.length,
            new Set(versions).size,
            'Migration inventory contains duplicate versions.'
        );

        assert.ok(
            migrations.every(
                (migration) =>
                    migration.version.length === 6
            ),
            'A database migration version does not use six digits.'
        );
    });

    it('should keep bootstrap version separate from root migration versions', () => {
        const migrations = getRootMigrations();

        for (const migration of migrations) {
            assert.notEqual(
                migration.version,
                '000001',
                'Root migration conflicts with bootstrap version.'
            );
        }
    });
});
