#!/usr/bin/env node
"use strict";

/**
 * MedOrbits -- Automated Database Integrity Test
 *
 * File: scripts/test-db.js
 * Version: 2.0.0
 *
 * Requirements:
 *   npm install mysql2 dotenv
 *
 * Environment:
 *   DB_HOST
 *   DB_PORT=3306
 *   DB_USER
 *   DB_PASSWORD
 *   DB_NAME
 *
 * Optional environment:
 *   DB_CONNECTION_TIMEOUT=10000
 *   DB_TEST_RETRIES=2
 *   DB_TEST_RETRY_DELAY=1500
 *   DB_SSL=false
 *   DB_TEST_REPORT=true
 *   DB_TEST_REPORT_DIR=reports/database
 *
 * Usage:
 *   node scripts/test-db.js
 *   node scripts/test-db.js --json
 *   node scripts/test-db.js --strict
 *   node scripts/test-db.js --verbose
 *   node scripts/test-db.js --retries=5
 *   node scripts/test-db.js --timeout=15000
 *   node scripts/test-db.js --report
 *   node scripts/test-db.js --no-report
 *
 * Safety:
 *   - Read-only SQL operations.
 *   - No schema changes.
 *   - No migrations.
 *   - No data modifications.
 *   - No automatic table creation.
 *   - No automatic database repair.
 *   - No credentials in reports.
 *
 * Exit codes:
 *   0 = Passed
 *   1 = Integrity or verification failure
 *   2 = Configuration or execution error
 */

const mysql = require("mysql2/promise");
const fs = require("node:fs");
const path = require("node:path");

try {
  require("dotenv").config({ quiet: true });
} catch {
  // Deployment environments may provide variables directly.
}

const VERSION = "2.0.0";

const REQUIRED_TABLES = [
  "users",
  "roles",
  "permissions",
  "courses",
  "colleges",
  "universities",
  "applications",
  "documents",
  "jobs",
  "employers",
  "payments",
  "subscriptions",
  "notifications",
  "audit_logs",
  "schema_migrations",
];

const REQUIRED_MIGRATION_COLUMNS = [
  "migration",
  "checksum",
];

const REQUIRED_COLUMNS = {
  schema_migrations: [
    "migration",
    "checksum",
  ],
};

const REQUIRED_INDEX_TABLES = [
  "users",
  "applications",
  "documents",
  "payments",
];

const SUPPORTED_ENGINES = new Set([
  "innodb",
]);

const DEFAULT_TIMEOUT = 10000;
const DEFAULT_RETRIES = 2;
const DEFAULT_RETRY_DELAY = 1500;

const ROOT = path.resolve(__dirname, "..");

const DEFAULT_REPORT_DIRECTORY = path.join(
  ROOT,
  "reports",
  "database"
);

const SENSITIVE_KEYS = new Set([
  "password",
  "secret",
  "token",
  "credential",
  "privatekey",
]);

function parseArguments(argv = process.argv.slice(2)) {
  const options = {
    json: false,
    strict: false,
    verbose: false,
    report: process.env.DB_TEST_REPORT !== "false",
    retries: readInteger(
      process.env.DB_TEST_RETRIES,
      DEFAULT_RETRIES,
      0,
      20
    ),
    timeout: readInteger(
      process.env.DB_CONNECTION_TIMEOUT,
      DEFAULT_TIMEOUT,
      1000,
      120000
    ),
    retryDelay: readInteger(
      process.env.DB_TEST_RETRY_DELAY,
      DEFAULT_RETRY_DELAY,
      0,
      60000
    ),
    help: false,
  };

  for (const argument of argv) {
    if (argument === "--json") {
      options.json = true;
    } else if (argument === "--strict") {
      options.strict = true;
    } else if (argument === "--verbose") {
      options.verbose = true;
    } else if (argument === "--report") {
      options.report = true;
    } else if (argument === "--no-report") {
      options.report = false;
    } else if (argument === "--help" || argument === "-h") {
      options.help = true;
    } else if (argument.startsWith("--retries=")) {
      options.retries = parseCliInteger(
        argument,
        "--retries=",
        0,
        20
      );
    } else if (argument.startsWith("--timeout=")) {
      options.timeout = parseCliInteger(
        argument,
        "--timeout=",
        1000,
        120000
      );
    } else if (argument.startsWith("--retry-delay=")) {
      options.retryDelay = parseCliInteger(
        argument,
        "--retry-delay=",
        0,
        60000
      );
    } else {
      throw new Error(`Unknown argument: ${argument}`);
    }
  }

  return options;
}

function readInteger(value, fallback, min, max) {
  if (value === undefined || value === "") {
    return fallback;
  }

  if (!/^\d+$/.test(String(value))) {
    throw new Error("Invalid numeric environment configuration.");
  }

  const number = Number(value);

  if (!Number.isInteger(number) || number < min || number > max) {
    throw new Error("Environment configuration is out of range.");
  }

  return number;
}

function parseCliInteger(argument, prefix, min, max) {
  const raw = argument.slice(prefix.length);

  if (!/^\d+$/.test(raw)) {
    throw new Error(`Invalid numeric argument: ${prefix}`);
  }

  const value = Number(raw);

  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${prefix} value must be between ${min} and ${max}.`);
  }

  return value;
}

function requiredEnv(name) {
  const value = process.env[name];

  if (typeof value !== "string" || !value.trim()) {
    throw new Error(
      `Missing required environment variable: ${name}`
    );
  }

  return value.trim();
}

function getConfig(options) {
  const host = requiredEnv("DB_HOST");
  const user = requiredEnv("DB_USER");
  const database = requiredEnv("DB_NAME");

  const rawPort = process.env.DB_PORT || "3306";

  if (!/^\d+$/.test(rawPort)) {
    throw new Error("DB_PORT must be a valid integer.");
  }

  const port = Number(rawPort);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("DB_PORT must be between 1 and 65535.");
  }

  const sslValue = String(
    process.env.DB_SSL || "false"
  ).toLowerCase();

  if (!["true", "false"].includes(sslValue)) {
    throw new Error("DB_SSL must be true or false.");
  }

  const config = {
    host,
    port,
    user,
    password: process.env.DB_PASSWORD || "",
    database,
    connectTimeout: options.timeout,
    charset: "utf8mb4",
    multipleStatements: false,
    supportBigNumbers: true,
    bigNumberStrings: true,
    enableKeepAlive: true,
    keepAliveInitialDelay: 0,
  };

  if (sslValue === "true") {
    config.ssl = {
      rejectUnauthorized: true,
    };
  }

  return config;
}

function sleep(milliseconds) {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

function sanitizeError(error) {
  if (!error) {
    return "Unknown database error.";
  }

  const message = String(error.message || error);

  return message
    .replace(
      /(password|passwd|pwd)\s*[:=]\s*\S+/gi,
      "$1=[REDACTED]"
    )
    .replace(
      /(mysql:\/\/[^:]+:)[^@]+@/gi,
      "$1[REDACTED]@"
    );
}

function createCollector() {
  return {
    failures: [],
    warnings: [],
    checks: [],
  };
}

function addCheck(collector, name, status, details = "") {
  collector.checks.push({
    name,
    status,
    details,
  });
}

function addFailure(collector, message) {
  collector.failures.push(String(message));
}

function addWarning(collector, message) {
  collector.warnings.push(String(message));
}

async function createConnection(config, options) {
  let lastError;

  for (let attempt = 0; attempt <= options.retries; attempt += 1) {
    let connection;

    try {
      connection = await mysql.createConnection(config);

      return {
        connection,
        attempts: attempt + 1,
      };
    } catch (error) {
      lastError = error;

      if (connection) {
        try {
          await connection.end();
        } catch {
          // Ignore cleanup errors.
        }
      }

      if (attempt < options.retries) {
        if (options.verbose) {
          console.warn(
            `Connection attempt ${attempt + 1} failed. Retrying...`
          );
        }

        await sleep(options.retryDelay);
      }
    }
  }

  throw new Error(
    `Unable to connect after ${options.retries + 1} attempts: ` +
    sanitizeError(lastError)
  );
}

async function checkConnection(connection, expectedDatabase) {
  const [rows] = await connection.query(`
    SELECT
      1 AS healthy,
      DATABASE() AS database_name,
      VERSION() AS server_version,
      CURRENT_USER() AS authenticated_user
  `);

  if (!rows[0] || Number(rows[0].healthy) !== 1) {
    throw new Error("Database connectivity check failed.");
  }

  if (rows[0].database_name !== expectedDatabase) {
    throw new Error(
      "Connected database does not match DB_NAME."
    );
  }

  return {
    database: rows[0].database_name,
    serverVersion: rows[0].server_version,
    authenticatedUser: rows[0].authenticated_user,
  };
}

async function getTables(connection) {
  const [rows] = await connection.execute(`
    SELECT
      TABLE_NAME AS table_name,
      ENGINE AS engine,
      TABLE_ROWS AS estimated_rows,
      TABLE_COLLATION AS table_collation
    FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_TYPE = 'BASE TABLE'
    ORDER BY TABLE_NAME
  `);

  return new Map(
    rows.map((row) => [
      row.table_name,
      {
        name: row.table_name,
        engine: row.engine,
        estimatedRows: row.estimated_rows,
        collation: row.table_collation,
      },
    ])
  );
}

async function getColumns(connection, tableName) {
  const [rows] = await connection.execute(
    `SELECT
       COLUMN_NAME AS column_name,
       DATA_TYPE AS data_type,
       COLUMN_TYPE AS column_type,
       IS_NULLABLE AS is_nullable,
       COLUMN_KEY AS column_key,
       EXTRA AS extra
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?
     ORDER BY ORDINAL_POSITION`,
    [tableName]
  );

  return rows;
}

async function getIndexes(connection, tableName) {
  const [rows] = await connection.execute(
    `SELECT
       INDEX_NAME AS index_name,
       NON_UNIQUE AS non_unique,
       COLUMN_NAME AS column_name,
       SEQ_IN_INDEX AS seq_in_index
     FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?
     ORDER BY INDEX_NAME, SEQ_IN_INDEX`,
    [tableName]
  );

  const indexes = new Map();

  for (const row of rows) {
    if (!indexes.has(row.index_name)) {
      indexes.set(row.index_name, {
        name: row.index_name,
        unique: Number(row.non_unique) === 0,
        columns: [],
      });
    }

    indexes.get(row.index_name).columns.push(
      row.column_name
    );
  }

  return [...indexes.values()];
}

async function getForeignKeys(connection) {
  const [rows] = await connection.execute(`
    SELECT
      kcu.TABLE_NAME AS table_name,
      kcu.COLUMN_NAME AS column_name,
      kcu.CONSTRAINT_NAME AS constraint_name,
      kcu.REFERENCED_TABLE_NAME AS referenced_table_name,
      kcu.REFERENCED_COLUMN_NAME AS referenced_column_name
    FROM information_schema.KEY_COLUMN_USAGE AS kcu
    WHERE kcu.CONSTRAINT_SCHEMA = DATABASE()
      AND kcu.REFERENCED_TABLE_NAME IS NOT NULL
    ORDER BY
      kcu.TABLE_NAME,
      kcu.CONSTRAINT_NAME,
      kcu.ORDINAL_POSITION
  `);

  return rows;
}

async function checkMigrationHistory(connection, tables) {
  if (!tables.has("schema_migrations")) {
    return {
      available: false,
      appliedCount: 0,
      message: "Migration tracking table is missing.",
    };
  }

  const columns = await getColumns(
    connection,
    "schema_migrations"
  );

  const columnNames = new Set(
    columns.map((column) => column.column_name)
  );

  const missingColumns = REQUIRED_MIGRATION_COLUMNS.filter(
    (name) => !columnNames.has(name)
  );

  if (missingColumns.length > 0) {
    return {
      available: false,
      appliedCount: 0,
      message:
        "Migration tracking table is missing columns: " +
        missingColumns.join(", "),
    };
  }

  const [rows] = await connection.execute(`
    SELECT COUNT(*) AS total
    FROM schema_migrations
  `);

  const appliedCount = Number(rows[0].total);

  if (!Number.isSafeInteger(appliedCount)) {
    return {
      available: false,
      appliedCount: null,
      message: "Migration count exceeds JavaScript safe integer range.",
    };
  }

  const [duplicates] = await connection.execute(`
    SELECT migration, COUNT(*) AS occurrences
    FROM schema_migrations
    GROUP BY migration
    HAVING COUNT(*) > 1
    LIMIT 20
  `);

  const duplicateMigrations = duplicates.map(
    (row) => row.migration
  );

  return {
    available: true,
    appliedCount,
    duplicateMigrations,
    message: duplicateMigrations.length
      ? "Duplicate migration records detected."
      : "Migration tracking table is accessible.",
  };
}

function checkRequiredTables(tables, collector) {
  const missingTables = REQUIRED_TABLES.filter(
    (name) => !tables.has(name)
  );

  for (const table of REQUIRED_TABLES) {
    if (tables.has(table)) {
      addCheck(
        collector,
        `table:${table}`,
        "PASS",
        "Required table exists."
      );
    } else {
      addCheck(
        collector,
        `table:${table}`,
        "FAIL",
        "Required table is missing."
      );

      addFailure(
        collector,
        `Missing required table: ${table}`
      );
    }
  }

  return missingTables;
}

function checkRequiredColumns(columnsByTable, collector) {
  const problems = [];

  for (const [tableName, requiredColumns] of Object.entries(
    REQUIRED_COLUMNS
  )) {
    const actualColumns = new Set(
      (columnsByTable[tableName] || []).map(
        (column) => column.column_name
      )
    );

    for (const columnName of requiredColumns) {
      if (!actualColumns.has(columnName)) {
        problems.push(`${tableName}.${columnName}`);

        addFailure(
          collector,
          `Missing required column: ${tableName}.${columnName}`
        );

        addCheck(
          collector,
          `column:${tableName}.${columnName}`,
          "FAIL",
          "Required column is missing."
        );
      } else {
        addCheck(
          collector,
          `column:${tableName}.${columnName}`,
          "PASS",
          "Required column exists."
        );
      }
    }
  }

  return problems;
}

function checkIndexes(indexesByTable, collector) {
  const problems = [];

  for (const tableName of REQUIRED_INDEX_TABLES) {
    const indexes = indexesByTable[tableName] || [];

    if (indexes.length === 0) {
      problems.push(tableName);

      addWarning(
        collector,
        `No indexes found on recommended indexed table: ${tableName}`
      );

      addCheck(
        collector,
        `indexes:${tableName}`,
        "WARNING",
        "No indexes were found."
      );
    } else {
      addCheck(
        collector,
        `indexes:${tableName}`,
        "PASS",
        `${indexes.length} index(es) found.`
      );
    }
  }

  return problems;
}

function checkForeignKeys(foreignKeys, tables, collector) {
  const problems = [];

  for (const foreignKey of foreignKeys) {
    const referencedTable = foreignKey.referenced_table_name;

    if (!tables.has(referencedTable)) {
      problems.push(foreignKey);

      addFailure(
        collector,
        `Foreign key ${foreignKey.constraint_name} on ` +
        `${foreignKey.table_name} references missing table ${referencedTable}.`
      );
    }
  }

  if (problems.length === 0) {
    addCheck(
      collector,
      "foreign-key-references",
      "PASS",
      `${foreignKeys.length} foreign key reference(s) checked.`
    );
  } else {
    addCheck(
      collector,
      "foreign-key-references",
      "FAIL",
      `${problems.length} invalid foreign key reference(s).`
    );
  }

  return problems;
}

function checkEngines(tables, collector) {
  const nonInnoDB = [];

  for (const [name, table] of tables.entries()) {
    const engine = String(table.engine || "").toLowerCase();

    if (!engine) {
      addWarning(
        collector,
        `Storage engine is unavailable for table ${name}.`
      );
      continue;
    }

    if (!SUPPORTED_ENGINES.has(engine)) {
      nonInnoDB.push({
        table: name,
        engine: table.engine,
      });

      addWarning(
        collector,
        `Table ${name} uses ${table.engine}; InnoDB is recommended.`
      );
    }
  }

  return nonInnoDB;
}

function buildReport(data, collector, options) {
  const ok =
    collector.failures.length === 0 &&
    (!options.strict || collector.warnings.length === 0);

  return {
    application: "MedOrbits",
    tool: "Database Integrity Test",
    version: VERSION,
    generatedAt: new Date().toISOString(),

    ok,

    connection: {
      database: data.database.database,
      serverVersion: data.database.serverVersion,
      authenticatedUser: data.database.authenticatedUser,
      attempts: data.connectionAttempts,
    },

    tables: {
      found: data.tables.size,
      required: REQUIRED_TABLES.length,
      missing: data.missingTables,
      details: [...data.tables.values()],
    },

    schema: {
      columnsChecked: Object.values(
        data.columnsByTable
      ).reduce(
        (total, columns) => total + columns.length,
        0
      ),

      indexesChecked: Object.values(
        data.indexesByTable
      ).reduce(
        (total, indexes) => total + indexes.length,
        0
      ),

      foreignKeysFound: data.foreignKeys.length,
      invalidForeignKeys: data.invalidForeignKeys.length,
      nonInnoDBTables: data.nonInnoDBTables,
      missingRequiredColumns: data.missingRequiredColumns,
    },

    migrationHistory: data.migrationHistory,

    checks: collector.checks,

    summary: {
      passed: collector.checks.filter(
        (check) => check.status === "PASS"
      ).length,

      failed: collector.checks.filter(
        (check) => check.status === "FAIL"
      ).length,

      warnings: collector.checks.filter(
        (check) => check.status === "WARNING"
      ).length,

      failures: collector.failures,
      warningsList: collector.warnings,
    },

    safety: {
      readOnly: true,
      schemaModified: false,
      dataModified: false,
      migrationsExecuted: false,
      automaticRepairPerformed: false,
    },
  };
}

function redactReport(report) {
  const clone = JSON.parse(JSON.stringify(report));

  function redact(value) {
    if (Array.isArray(value)) {
      return value.map(redact);
    }

    if (!value || typeof value !== "object") {
      return value;
    }

    const result = {};

    for (const [key, child] of Object.entries(value)) {
      if (SENSITIVE_KEYS.has(key.toLowerCase())) {
        result[key] = "[REDACTED]";
      } else {
        result[key] = redact(child);
      }
    }

    return result;
  }

  return redact(clone);
}

function writeReport(report) {
  const directory = path.resolve(
    process.env.DB_TEST_REPORT_DIR ||
    DEFAULT_REPORT_DIRECTORY
  );

  fs.mkdirSync(directory, {
    recursive: true,
  });

  const timestamp = new Date()
    .toISOString()
    .replace(/[:.]/g, "-");

  const jsonPath = path.join(
    directory,
    "database-integrity-report.json"
  );

  const historyPath = path.join(
    directory,
    `database-integrity-${timestamp}.json`
  );

  const safeReport = redactReport(report);

  fs.writeFileSync(
    jsonPath,
    JSON.stringify(safeReport, null, 2) + "\n",
    {
      encoding: "utf8",
      mode: 0o600,
    }
  );

  fs.writeFileSync(
    historyPath,
    JSON.stringify(safeReport, null, 2) + "\n",
    {
      encoding: "utf8",
      mode: 0o600,
      flag: "wx",
    }
  );

  return {
    latest: jsonPath,
    historical: historyPath,
  };
}

function printReport(report, options, reportPaths) {
  if (options.json) {
    console.log(
      JSON.stringify(redactReport(report), null, 2)
    );
    return;
  }

  console.log("");
  console.log("==================================================");
  console.log("        MEDORBITS DATABASE INTEGRITY TEST");
  console.log("==================================================");
  console.log(`Version: ${VERSION}`);
  console.log(`Database: ${report.connection.database}`);
  console.log(`MySQL: ${report.connection.serverVersion}`);
  console.log(`Connection attempts: ${report.connection.attempts}`);
  console.log("--------------------------------------------------");

  console.log(`Tables found: ${report.tables.found}`);
  console.log(`Required tables: ${report.tables.required}`);
  console.log(`Columns checked: ${report.schema.columnsChecked}`);
  console.log(`Indexes checked: ${report.schema.indexesChecked}`);
  console.log(`Foreign keys: ${report.schema.foreignKeysFound}`);

  console.log(
    `Applied migrations: ${report.migrationHistory.appliedCount ?? "Unavailable"}`
  );

  console.log("--------------------------------------------------");

  for (const check of report.checks) {
    if (options.verbose || check.status !== "PASS") {
      console.log(
        `[${check.status}] ${check.name}` +
        (check.details ? ` -- ${check.details}` : "")
      );
    }
  }

  for (const warning of report.summary.warningsList) {
    console.warn(`WARNING: ${warning}`);
  }

  for (const failure of report.summary.failures) {
    console.error(`FAIL: ${failure}`);
  }

  console.log("--------------------------------------------------");

  console.log(
    `Passed: ${report.summary.passed} | ` +
    `Failed: ${report.summary.failed} | ` +
    `Warnings: ${report.summary.warnings}`
  );

  console.log(
    report.ok
      ? "DATABASE VERIFICATION PASSED"
      : "DATABASE VERIFICATION FAILED"
  );

  if (reportPaths) {
    console.log("");
    console.log(`Latest report: ${reportPaths.latest}`);
    console.log(`History report: ${reportPaths.historical}`);
  }

  console.log("==================================================");
}

function printHelp() {
  console.log(`
MedOrbits Database Integrity Test v${VERSION}

Usage:
  node scripts/test-db.js [options]

Options:
  --json                 Output machine-readable JSON.
  --strict               Treat warnings as failures.
  --verbose              Display all individual checks.
  --report               Write JSON reports.
  --no-report            Do not write report files.
  --retries=N            Configure connection retries.
  --timeout=N            Configure connection timeout in ms.
  --retry-delay=N        Configure delay between retries.
  --help, -h             Show help.

Environment:
  DB_HOST
  DB_PORT=3306
  DB_USER
  DB_PASSWORD
  DB_NAME
  DB_SSL=false
  DB_CONNECTION_TIMEOUT=10000
  DB_TEST_RETRIES=2
  DB_TEST_RETRY_DELAY=1500
  DB_TEST_REPORT=true
  DB_TEST_REPORT_DIR=reports/database

Safety:
  Read-only verification.
  No schema modifications.
  No migrations.
  No data modifications.
`);
}

async function main() {
  const options = parseArguments();

  if (options.help) {
    printHelp();
    return;
  }

  const config = getConfig(options);
  const collector = createCollector();

  let connection = null;

  try {
    const connectionResult = await createConnection(
      config,
      options
    );

    connection = connectionResult.connection;

    const database = await checkConnection(
      connection,
      config.database
    );

    addCheck(
      collector,
      "database-connection",
      "PASS",
      `Connected to ${database.database}.`
    );

    const tables = await getTables(connection);

    const missingTables = checkRequiredTables(
      tables,
      collector
    );

    const columnsByTable = {};
    const indexesByTable = {};

    for (const tableName of tables.keys()) {
      columnsByTable[tableName] = await getColumns(
        connection,
        tableName
      );

      indexesByTable[tableName] = await getIndexes(
        connection,
        tableName
      );

      const table = tables.get(tableName);

      if (
        table.engine &&
        table.engine.toLowerCase() !== "innodb"
      ) {
        addWarning(
          collector,
          `Table ${tableName} uses ${table.engine}; ` +
          "InnoDB is recommended."
        );
      }
    }

    const missingRequiredColumns = checkRequiredColumns(
      columnsByTable,
      collector
    );

    checkIndexes(
      indexesByTable,
      collector
    );

    const foreignKeys = await getForeignKeys(connection);

    const invalidForeignKeys = checkForeignKeys(
      foreignKeys,
      tables,
      collector
    );

    const nonInnoDBTables = checkEngines(
      tables,
      collector
    );

    const migrationHistory = await checkMigrationHistory(
      connection,
      tables
    );

    if (!migrationHistory.available) {
      addFailure(
        collector,
        migrationHistory.message
      );

      addCheck(
        collector,
        "migration-history",
        "FAIL",
        migrationHistory.message
      );
    } else if (
      migrationHistory.duplicateMigrations &&
      migrationHistory.duplicateMigrations.length > 0
    ) {
      addFailure(
        collector,
        "Duplicate migration records detected: " +
        migrationHistory.duplicateMigrations.join(", ")
      );

      addCheck(
        collector,
        "migration-history",
        "FAIL",
        "Duplicate migration records found."
      );
    } else {
      addCheck(
        collector,
        "migration-history",
        "PASS",
        migrationHistory.message
      );
    }

    const data = {
      database,
      connectionAttempts: connectionResult.attempts,
      tables,
      missingTables,
      columnsByTable,
      indexesByTable,
      foreignKeys,
      invalidForeignKeys,
      nonInnoDBTables,
      missingRequiredColumns,
      migrationHistory,
    };

    const report = buildReport(
      data,
      collector,
      options
    );

    let reportPaths = null;

    if (options.report) {
      reportPaths = writeReport(report);
    }

    printReport(
      report,
      options,
      reportPaths
    );

    if (!report.ok) {
      process.exitCode = 1;
    }
  } finally {
    if (connection) {
      try {
        await connection.end();
      } catch (error) {
        console.error(
          "Database connection cleanup failed:",
          sanitizeError(error)
        );

        if (!process.exitCode) {
          process.exitCode = 2;
        }
      }
    }
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(
      `[database-test] ${sanitizeError(error)}`
    );

    process.exitCode = 2;
  });
}

module.exports = {
  VERSION,
  REQUIRED_TABLES,
  REQUIRED_COLUMNS,
  REQUIRED_MIGRATION_COLUMNS,

  parseArguments,
  getConfig,
  checkConnection,
  getTables,
  getColumns,
  getIndexes,
  getForeignKeys,
  checkMigrationHistory,
  checkRequiredTables,
  checkRequiredColumns,
  checkForeignKeys,
  checkEngines,
  buildReport,
  writeReport,
  main,
};
