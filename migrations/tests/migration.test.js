'use strict';

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /migrations/tests/migration.test.js
 * Version: 1.0.0
 *
 * PURPOSE
 *   - Test migration sequence and version mapping.
 *   - Verify expected schema objects are created.
 *   - Verify critical foreign-key dependencies.
 *   - Verify PostgreSQL-specific migration conventions.
 *   - Verify migration transaction boundaries.
 *   - Check migration runner version compatibility.
 *   - Detect duplicate table creation across migrations.
 *
 * REQUIREMENTS
 *   - Node.js >= 20
 *   - No external dependencies.
 *
 * RUN
 *   node --test migrations/tests/migration.test.js
 *
 * NOTE
 *   Static migration tests only.
 *   Does not execute SQL or connect to PostgreSQL.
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
// 1. CONFIGURATION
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

const ROOT_MIGRATION_PATTERN =
    /^(\d{3})_([a-z0-9_-]+)\.sql$/i;

const VERSION_WIDTH = 6;

// =============================================================================
// 2. EXPECTED MIGRATION INVENTORY
// =============================================================================

const EXPECTED_MIGRATIONS = [
    '001_create_users.sql',
    '002_create_roles_permissions.sql',
    '003_backfill_user_roles.sql',
    '004_create_colleges_universities.sql',
    '005_create_applications.sql',
    '006_create_documents.sql',
    '007_create_jobs_employers.sql',
    '008_create_payments_subscriptions.sql',
    '009_create_notifications.sql',
    '010_create_audit_logs.sql',
    '011_create_application_review_history.sql',
    '012_create_application_notes.sql',
    '013_create_application_assignments.sql',
    '014_create_application_checklists.sql',
    '015_create_counselling_sessions.sql',
    '016_create_counselling_availability.sql',
    '017_create_counselling_feedback.sql',
    '018_create_counselling_resources.sql',
    '019_create_counselling_notifications.sql',
    '020_create_counselling_communication.sql',
];

// =============================================================================
// 3. EXPECTED SCHEMA OBJECTS
// =============================================================================

const EXPECTED_TABLES = {
    '001_create_users.sql': [
        'users',
    ],

    '002_create_roles_permissions.sql': [
        'roles',
        'permissions',
        'role_permissions',
        'user_roles',
    ],

    '004_create_colleges_universities.sql': [
        'universities',
        'colleges',
    ],

    '005_create_applications.sql': [
        'applications',
        'application_status_history',
    ],

    '006_create_documents.sql': [
        'document_types',
        'documents',
        'document_versions',
        'document_verification_history',
    ],

    '007_create_jobs_employers.sql': [
        'employers',
        'employer_users',
        'job_categories',
        'jobs',
        'job_skills',
    ],

    '008_create_payments_subscriptions.sql': [
        'subscription_plans',
        'subscriptions',
        'payments',
        'payment_refunds',
        'payment_webhook_events',
        'payment_invoices',
        'payment_status_history',
    ],

    '009_create_notifications.sql': [
        'notification_templates',
        'notification_preferences',
        'notification_devices',
        'notifications',
        'notification_deliveries',
        'notification_delivery_attempts',
        'notification_read_history',
    ],

    '010_create_audit_logs.sql': [
        'audit_logs',
        'security_events',
        'security_event_reviews',
        'admin_audit_logs',
        'api_audit_logs',
        'audit_retention_policies',
        'audit_archives',
    ],

    '011_create_application_review_history.sql': [
        'application_review_assignments',
        'application_review_history',
        'application_review_notes',
        'application_document_review_history',
        'application_review_escalations',
        'application_review_events',
    ],

    '012_create_application_notes.sql': [
        'application_notes',
        'application_note_attachments',
        'application_note_history',
        'application_note_events',
    ],

    '013_create_application_assignments.sql': [
        'application_teams',
        'application_team_members',
        'application_assignment_capacity',
        'application_assignments',
        'application_assignment_history',
        'application_assignment_events',
    ],

    '014_create_application_checklists.sql': [
        'application_checklist_templates',
        'application_checklist_template_items',
        'application_checklists',
        'application_checklist_items',
        'application_checklist_item_history',
        'application_checklist_events',
    ],

    '015_create_counselling_sessions.sql': [
        'counselling_sessions',
        'counselling_session_participants',
        'counselling_session_notes',
        'counselling_session_follow_ups',
        'counselling_session_status_history',
        'counselling_session_events',
    ],

    '016_create_counselling_availability.sql': [
        'counsellor_availability_settings',
        'counsellor_working_hours',
        'counsellor_date_availability',
        'counsellor_leave_requests',
        'counsellor_blocked_slots',
        'counsellor_availability_exceptions',
        'counsellor_availability_history',
    ],

    '017_create_counselling_feedback.sql': [
        'counselling_feedback',
        'counselling_feedback_categories',
        'counselling_feedback_category_assignments',
        'counselling_complaints',
        'counselling_complaint_assignments',
        'counselling_complaint_messages',
        'counselling_feedback_moderation_history',
        'counselling_feedback_events',
    ],

    '018_create_counselling_resources.sql': [
        'counselling_resource_categories',
        'counselling_resources',
        'counselling_resource_tags',
        'counselling_resource_tag_assignments',
        'counselling_resource_related_links',
        'counselling_resource_versions',
        'counselling_resource_recommendations',
        'counselling_resource_assignments',
        'counselling_resource_access_logs',
        'counselling_resource_feedback',
        'counselling_resource_events',
    ],

    '019_create_counselling_notifications.sql': [
        'counselling_notification_preferences',
        'counselling_notification_templates',
        'counselling_notifications',
        'counselling_notification_deliveries',
        'counselling_notification_attempts',
        'counselling_notification_schedules',
        'counselling_notification_events',
    ],

    '020_create_counselling_communication.sql': [
        'counselling_conversations',
        'counselling_conversation_participants',
        'counselling_messages',
        'counselling_message_attachments',
        'counselling_message_read_receipts',
        'counselling_message_history',
        'counselling_communication_events',
    ],
};

// =============================================================================
// 4. EXPECTED FOREIGN-KEY DEPENDENCIES
// =============================================================================

const EXPECTED_DEPENDENCIES = [
    {
        file: '002_create_roles_permissions.sql',
        source: 'role_permissions',
        target: 'roles',
    },
    {
        file: '002_create_roles_permissions.sql',
        source: 'role_permissions',
        target: 'permissions',
    },
    {
        file: '002_create_roles_permissions.sql',
        source: 'user_roles',
        target: 'users',
    },
    {
        file: '004_create_colleges_universities.sql',
        source: 'colleges',
        target: 'universities',
    },
    {
        file: '005_create_applications.sql',
        source: 'applications',
        target: 'users',
    },
    {
        file: '005_create_applications.sql',
        source: 'applications',
        target: 'colleges',
    },
    {
        file: '006_create_documents.sql',
        source: 'documents',
        target: 'users',
    },
    {
        file: '006_create_documents.sql',
        source: 'documents',
        target: 'applications',
    },
    {
        file: '007_create_jobs_employers.sql',
        source: 'jobs',
        target: 'employers',
    },
    {
        file: '008_create_payments_subscriptions.sql',
        source: 'payments',
        target: 'users',
    },
    {
        file: '009_create_notifications.sql',
        source: 'notifications',
        target: 'users',
    },
    {
        file: '011_create_application_review_history.sql',
        source: 'application_review_history',
        target: 'applications',
    },
    {
        file: '012_create_application_notes.sql',
        source: 'application_notes',
        target: 'applications',
    },
    {
        file: '013_create_application_assignments.sql',
        source: 'application_assignments',
        target: 'applications',
    },
    {
        file: '014_create_application_checklists.sql',
        source: 'application_checklists',
        target: 'applications',
    },
    {
        file: '015_create_counselling_sessions.sql',
        source: 'counselling_sessions',
        target: 'users',
    },
    {
        file: '017_create_counselling_feedback.sql',
        source: 'counselling_feedback',
        target: 'counselling_sessions',
    },
    {
        file: '018_create_counselling_resources.sql',
        source: 'counselling_resources',
        target: 'counselling_resource_categories',
    },
    {
        file: '019_create_counselling_notifications.sql',
        source: 'counselling_notifications',
        target: 'users',
    },
    {
        file: '020_create_counselling_communication.sql',
        source: 'counselling_messages',
        target: 'counselling_conversations',
    },
];

// =============================================================================
// 5. FILE UTILITIES
// =============================================================================

function exists(filePath) {
    return fs.existsSync(filePath);
}

function readFile(filePath) {
    return fs.readFileSync(
        filePath,
        'utf8'
    );
}

function sha256(content) {
    return crypto
        .createHash('sha256')
        .update(content)
        .digest('hex');
}

function getMigrationVersion(number) {
    return String(number + 1).padStart(
        VERSION_WIDTH,
        '0'
    );
}

function getMigrationFiles() {
    return fs.readdirSync(
        MIGRATIONS_DIR,
        { withFileTypes: true }
    )
        .filter((entry) => entry.isFile())
        .filter((entry) => entry.name.endsWith('.sql'))
        .map((entry) => entry.name)
        .sort();
}

function getMigrationInventory() {
    return getMigrationFiles()
        .map((fileName) => {
            const match = fileName.match(
                ROOT_MIGRATION_PATTERN
            );

            if (!match) {
                return null;
            }

            const originalNumber = Number(
                match[1]
            );

            return {
                fileName,
                originalNumber,
                migrationName: match[2],
                version: getMigrationVersion(
                    originalNumber
                ),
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

// =============================================================================
// 6. SQL UTILITIES
// =============================================================================

/**
 * Lightweight SQL masker.
 *
 * Removes comments and string literals while preserving line breaks.
 * Not a complete PostgreSQL parser.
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
                state = 'normal';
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

function containsTableCreation(sql, tableName) {
    const pattern = new RegExp(
        `\\bCREATE\\s+TABLE\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?(?:public\\s*\\.\\s*)?["']?${tableName}["']?\\b`,
        'i'
    );

    return pattern.test(sql);
}

function containsForeignKey(sql, source, target) {
    const sourcePattern = new RegExp(
        `\\bCREATE\\s+TABLE\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?(?:public\\s*\\.\\s*)?["']?${source}["']?\\b`,
        'i'
    );

    const sourceMatch = sourcePattern.exec(sql);

    if (!sourceMatch) {
        return false;
    }

    const remaining = sql.slice(
        sourceMatch.index
    );

    const tableDefinition = remaining.match(
        /\([\s\S]*?\)\s*;/ 
    );

    if (!tableDefinition) {
        return false;
    }

    const definition = tableDefinition[0];

    const referencePattern = new RegExp(
        `\\bREFERENCES\\s+(?:public\\s*\\.\\s*)?["']?${target}["']?\\b`,
        'i'
    );

    return referencePattern.test(definition);
}

function getSqlTransactionCounts(sql) {
    const { masked, finalState } = maskSql(sql);

    return {
        finalState,

        begins: (
            masked.match(
                /^\s*(?:BEGIN(?:\s+WORK)?|START\s+TRANSACTION)\s*;/gim
            ) || []
        ).length,

        commits: (
            masked.match(
                /^\s*(?:COMMIT(?:\s+WORK)?|END(?:\s+WORK)?)\s*;/gim
            ) || []
        ).length,

        rollbacks: (
            masked.match(
                /^\s*ROLLBACK(?:\s+WORK)?\s*;/gim
            ) || []
        ).length,
    };
}

// =============================================================================
// 7. INVENTORY TESTS
// =============================================================================

describe('Migration inventory', () => {
    const migrations = getMigrationInventory();

    it('should discover the expected migration count', () => {
        assert.equal(
            migrations.length,
            EXPECTED_MIGRATION_COUNT
        );
    });

    it('should match the declared migration inventory', () => {
        assert.deepEqual(
            migrations.map((item) => item.fileName),
            EXPECTED_MIGRATIONS
        );
    });

    it('should assign bootstrap version 000001 separately', () => {
        assert.ok(
            exists(BOOTSTRAP_FILE),
            'Bootstrap migration is missing.'
        );

        for (const migration of migrations) {
            assert.notEqual(
                migration.version,
                '000001'
            );
        }
    });

    it('should map root migrations to six-digit database versions', () => {
        for (const migration of migrations) {
            assert.equal(
                migration.version.length,
                VERSION_WIDTH
            );

            assert.equal(
                migration.version,
                getMigrationVersion(
                    migration.originalNumber
                )
            );
        }
    });

    it('should have unique migration versions', () => {
        const versions = migrations.map(
            (item) => item.version
        );

        assert.equal(
            versions.length,
            new Set(versions).size
        );
    });

    it('should have consecutive original migration numbers', () => {
        migrations.forEach((migration, index) => {
            assert.equal(
                migration.originalNumber,
                index + 1
            );
        });
    });
});

// =============================================================================
// 8. MIGRATION FILE TESTS
// =============================================================================

describe('Migration file validation', () => {
    const migrations = getMigrationInventory();

    for (const migration of migrations) {
        describe(migration.fileName, () => {
            it('should exist and be readable', () => {
                assert.ok(
                    exists(migration.filePath)
                );

                assert.doesNotThrow(() =>
                    readFile(migration.filePath)
                );
            });

            it('should not be empty', () => {
                const sql = readFile(
                    migration.filePath
                );

                assert.ok(
                    sql.trim().length > 0
                );
            });

            it('should have a valid SHA-256 checksum', () => {
                const sql = readFile(
                    migration.filePath
                );

                assert.match(
                    sha256(sql),
                    /^[a-f0-9]{64}$/i
                );
            });

            it('should contain valid transaction boundaries', () => {
                const sql = readFile(
                    migration.filePath
                );

                const transaction = getSqlTransactionCounts(
                    sql
                );

                assert.equal(
                    transaction.finalState,
                    'normal',
                    'Unclosed SQL comment or quoted string detected.'
                );

                assert.equal(
                    transaction.begins,
                    1,
                    'Expected exactly one BEGIN statement.'
                );

                assert.equal(
                    transaction.commits,
                    1,
                    'Expected exactly one COMMIT statement.'
                );

                assert.equal(
                    transaction.rollbacks,
                    0,
                    'Migration must not contain ROLLBACK.'
                );
            });
        });
    }
});

// =============================================================================
// 9. EXPECTED TABLE TESTS
// =============================================================================

describe('Expected database tables', () => {
    for (const [fileName, tableNames] of Object.entries(
        EXPECTED_TABLES
    )) {
        const filePath = path.join(
            MIGRATIONS_DIR,
            fileName
        );

        describe(fileName, () => {
            it('should exist', () => {
                assert.ok(
                    exists(filePath),
                    `${fileName} is missing.`
                );
            });

            for (const tableName of tableNames) {
                it(`should create ${tableName}`, () => {
                    const sql = maskSql(
                        readFile(filePath)
                    ).masked;

                    assert.ok(
                        containsTableCreation(
                            sql,
                            tableName
                        ),
                        `Expected CREATE TABLE for ${tableName}.`
                    );
                });
            }
        });
    }
});

// =============================================================================
// 10. FOREIGN-KEY DEPENDENCY TESTS
// =============================================================================

describe('Critical foreign-key dependencies', () => {
    for (const dependency of EXPECTED_DEPENDENCIES) {
        it(
            `${dependency.source} should reference ${dependency.target} in ${dependency.file}`,
            () => {
                const filePath = path.join(
                    MIGRATIONS_DIR,
                    dependency.file
                );

                assert.ok(
                    exists(filePath),
                    `Missing migration: ${dependency.file}`
                );

                const sql = maskSql(
                    readFile(filePath)
                ).masked;

                assert.ok(
                    containsForeignKey(
                        sql,
                        dependency.source,
                        dependency.target
                    ),
                    `Expected foreign key from ${dependency.source} to ${dependency.target}.`
                );
            }
        );
    }
});

// =============================================================================
// 11. POSTGRESQL CONVENTION TESTS
// =============================================================================

describe('PostgreSQL migration conventions', () => {
    const migrations = getMigrationInventory();

    it('should not contain MySQL AUTO_INCREMENT syntax', () => {
        for (const migration of migrations) {
            const sql = maskSql(
                readFile(migration.filePath)
            ).masked;

            assert.doesNotMatch(
                sql,
                /\bAUTO_INCREMENT\b/i,
                `${migration.fileName} contains MySQL AUTO_INCREMENT syntax.`
            );
        }
    });

    it('should not contain MySQL DELIMITER commands', () => {
        for (const migration of migrations) {
            const sql = maskSql(
                readFile(migration.filePath)
            ).masked;

            assert.doesNotMatch(
                sql,
                /^\s*DELIMITER\b/gim,
                `${migration.fileName} contains a MySQL DELIMITER command.`
            );
        }
    });

    it('should not contain psql-only include commands', () => {
        for (const migration of migrations) {
            const sql = maskSql(
                readFile(migration.filePath)
            ).masked;

            assert.doesNotMatch(
                sql,
                /^\s*\\(?:i|ir|include|include_relative)\b/gim,
                `${migration.fileName} contains a psql-only include command.`
            );
        }
    });

    it('should use PostgreSQL identity or sequence syntax for generated identifiers', () => {
        const usersFile = path.join(
            MIGRATIONS_DIR,
            '001_create_users.sql'
        );

        const sql = maskSql(
            readFile(usersFile)
        ).masked;

        assert.match(
            sql,
            /\bGENERATED\s+(?:ALWAYS|BY\s+DEFAULT)\s+AS\s+IDENTITY\b/i,
            'Initial users migration should use PostgreSQL identity syntax.'
        );
    });
});

// =============================================================================
// 12. CRITICAL MIGRATION DEPENDENCY ORDER
// =============================================================================

describe('Migration dependency order', () => {
    const migrations = getMigrationInventory();

    function assertMigrationBefore(first, second) {
        const firstMigration = migrations.find(
            (item) => item.fileName === first
        );

        const secondMigration = migrations.find(
            (item) => item.fileName === second
        );

        assert.ok(
            firstMigration,
            `Missing migration ${first}.`
        );

        assert.ok(
            secondMigration,
            `Missing migration ${second}.`
        );

        assert.ok(
            firstMigration.originalNumber <
                secondMigration.originalNumber,
            `${first} must run before ${second}.`
        );
    }

    it('should create users before RBAC', () => {
        assertMigrationBefore(
            '001_create_users.sql',
            '002_create_roles_permissions.sql'
        );
    });

    it('should create RBAC before user role backfill', () => {
        assertMigrationBefore(
            '002_create_roles_permissions.sql',
            '003_backfill_user_roles.sql'
        );
    });

    it('should create applications before document management', () => {
        assertMigrationBefore(
            '005_create_applications.sql',
            '006_create_documents.sql'
        );
    });

    it('should create applications before application review history', () => {
        assertMigrationBefore(
            '005_create_applications.sql',
            '011_create_application_review_history.sql'
        );
    });

    it('should create applications before application assignments', () => {
        assertMigrationBefore(
            '005_create_applications.sql',
            '013_create_application_assignments.sql'
        );
    });

    it('should create applications before application checklists', () => {
        assertMigrationBefore(
            '005_create_applications.sql',
            '014_create_application_checklists.sql'
        );
    });

    it('should create counselling sessions before counselling feedback', () => {
        assertMigrationBefore(
            '015_create_counselling_sessions.sql',
            '017_create_counselling_feedback.sql'
        );
    });

    it('should create counselling resources before counselling notifications', () => {
        assertMigrationBefore(
            '018_create_counselling_resources.sql',
            '019_create_counselling_notifications.sql'
        );
    });

    it('should create counselling sessions before communication', () => {
        assertMigrationBefore(
            '015_create_counselling_sessions.sql',
            '020_create_counselling_communication.sql'
        );
    });
});

// =============================================================================
// 13. MIGRATION RUNNER COMPATIBILITY
// =============================================================================

describe('Migration runner compatibility', () => {
    const migrateFile = path.join(
        SCRIPTS_DIR,
        'migrate.js'
    );

    const rollbackFile = path.join(
        SCRIPTS_DIR,
        'rollback.js'
    );

    const statusFile = path.join(
        SCRIPTS_DIR,
        'status.js'
    );

    it('should contain the migration runner', () => {
        assert.ok(
            exists(migrateFile)
        );
    });

    it('should contain the rollback runner', () => {
        assert.ok(
            exists(rollbackFile)
        );
    });

    it('should contain the status utility', () => {
        assert.ok(
            exists(statusFile)
        );
    });

    it('should use the shared advisory lock identifier', () => {
        const lockId = '7342019';

        const migrateSql = readFile(
            migrateFile
        );

        const rollbackSql = readFile(
            rollbackFile
        );

        assert.ok(
            migrateSql.includes(lockId),
            'migrate.js does not use the expected advisory lock.'
        );

        assert.ok(
            rollbackSql.includes(lockId),
            'rollback.js does not use the expected advisory lock.'
        );
    });

    it('should map bootstrap to version 000001', () => {
        const content = readFile(
            migrateFile
        );

        assert.match(
            content,
            /000001/,
            'Migration runner should recognize bootstrap version 000001.'
        );
    });

    it('should map root migration 001 to version 000002', () => {
        const migrations = getMigrationInventory();

        const first = migrations.find(
            (item) => item.originalNumber === 1
        );

        assert.ok(first);

        assert.equal(
            first.version,
            '000002'
        );
    });

    it('should map root migration 020 to version 000021', () => {
        const migrations = getMigrationInventory();

        const last = migrations.find(
            (item) => item.originalNumber === 20
        );

        assert.ok(last);

        assert.equal(
            last.version,
            '000021'
        );
    });
});

// =============================================================================
// 14. AUDIT CONTEXT CONVENTION TESTS
// =============================================================================

describe('Cross-module audit context conventions', () => {
    const counsellingFiles = [
        '015_create_counselling_sessions.sql',
        '016_create_counselling_availability.sql',
        '017_create_counselling_feedback.sql',
        '018_create_counselling_resources.sql',
        '019_create_counselling_notifications.sql',
        '020_create_counselling_communication.sql',
    ];

    it('should use transaction-local current user context', () => {
        for (const fileName of counsellingFiles) {
            const sql = readFile(
                path.join(MIGRATIONS_DIR, fileName)
            );

            assert.match(
                sql,
                /app\.current_user_id/i,
                `${fileName} is missing app.current_user_id context.`
            );
        }
    });

    it('should use counselling source context consistently', () => {
        for (const fileName of counsellingFiles) {
            const sql = readFile(
                path.join(MIGRATIONS_DIR, fileName)
            );

            assert.match(
                sql,
                /app\.(?:counselling_source|availability_change_source|feedback_source|resource_source|notification_source|communication_source)/i,
                `${fileName} does not declare a recognized source context.`
            );
        }
    });

    it('should include correlation context in event-oriented counselling migrations', () => {
        const eventFiles = [
            '015_create_counselling_sessions.sql',
            '017_create_counselling_feedback.sql',
            '018_create_counselling_resources.sql',
            '019_create_counselling_notifications.sql',
            '020_create_counselling_communication.sql',
        ];

        for (const fileName of eventFiles) {
            const sql = readFile(
                path.join(MIGRATIONS_DIR, fileName)
            );

            assert.match(
                sql,
                /app\.correlation_id/i,
                `${fileName} is missing correlation ID context.`
            );
        }
    });
});

// =============================================================================
// 15. FINAL SCHEMA INVENTORY TEST
// =============================================================================

describe('Final schema inventory', () => {
    it('should contain all declared expected table groups', () => {
        for (const [fileName, tables] of Object.entries(
            EXPECTED_TABLES
        )) {
            const filePath = path.join(
                MIGRATIONS_DIR,
                fileName
            );

            assert.ok(
                exists(filePath),
                `${fileName} is missing.`
            );

            const sql = maskSql(
                readFile(filePath)
            ).masked;

            for (const tableName of tables) {
                assert.ok(
                    containsTableCreation(
                        sql,
                        tableName
                    ),
                    `${fileName} does not create ${tableName}.`
                );
            }
        }
    });

    it('should have a non-empty bootstrap migration', () => {
        assert.ok(
            exists(BOOTSTRAP_FILE)
        );

        assert.ok(
            readFile(BOOTSTRAP_FILE).trim().length > 0
        );
    });
});
