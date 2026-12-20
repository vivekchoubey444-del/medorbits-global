'use strict';

/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * File: /server.js
 * Version: 3.2.2
 *
 * Runtime: Node.js >=22.19.0 | npm >=10.9.0 | ESM
 * Framework: Express 4
 * Database: PostgreSQL through config/database.config.js
 *
 * Start:
 *   node server.js
 *
 * REQUIRED MODULE CONTRACTS
 *
 * config/database.config.js
 *   default export:
 *     dialect
 *     connect()
 *     disconnect()
 *     getStatus()
 *
 * config/logger.config.js
 *   default export:
 *     info()
 *     warn()
 *     error()
 *
 * config/environment.config.js
 *   default export: configuration object
 *   optional validate()
 *
 * modules/email/service.js
 *   default export:
 *     initialize()
 *
 * modules/security/helmet.js
 * modules/security/cors.js
 * modules/security/rateLimiter.js
 *   default export: Express middleware function
 *
 * modules/error/handler.js
 *   named exports:
 *     errorHandler
 *     notFoundHandler
 *
 * modules/middleware/api.js
 *   named exports:
 *     requestIdTracker
 *     requestLogger
 *     sanitizeRequest
 *     apiVersion
 *   optional:
 *     responseFormatter
 *
 * Route modules:
 *   default export: Express Router
 *
 * OPERATIONAL SAFEGUARDS
 *   - No dependency installation or migrations during startup.
 *   - No administrator creation or arbitrary filesystem writes.
 *   - Required module and route failures abort startup.
 *   - Optional route failures are logged.
 *   - Production requires a healthy PostgreSQL connection.
 *   - Private documents and account content are not publicly mounted.
 *   - Shutdown stops HTTP traffic before database disconnection.
 * ============================================================================
 */

import 'dotenv/config';

import express from 'express';
import compression from 'compression';

import path from 'node:path';
import process from 'node:process';

import { promises as fs } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

// ============================================================================
// 1. CONSTANTS AND APPLICATION STATE
// ============================================================================

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ROOT_DIR = __dirname;

const APP_NAME = 'MedOrbits';
const APP_VERSION = '3.2.2';

const NODE_MAJOR_REQUIRED = 22;
const NODE_MINOR_REQUIRED = 19;

const IS_PRODUCTION =
    String(process.env.NODE_ENV || 'development')
        .trim()
        .toLowerCase() === 'production';

const BODY_LIMITS = Object.freeze({
    json: process.env.JSON_BODY_LIMIT || '2mb',
    urlencoded: process.env.URLENCODED_BODY_LIMIT || '1mb',
    parameterLimit: 500
});

const SERVER_TIMEOUTS = Object.freeze({
    requestTimeout: 120_000,
    headersTimeout: 30_000,
    keepAliveTimeout: 5_000
});

const SHUTDOWN_TIMEOUT_MS = positiveInteger(
    process.env.SHUTDOWN_TIMEOUT_MS,
    30_000
);

const app = express();

app.disable('x-powered-by');

let database;
let config;
let logger;
let emailService;

let errorHandler;
let notFoundHandler;

let server = null;
let startPromise = null;
let shutdownPromise = null;

let startupCompleted = false;
let databaseReady = false;
let emailReady = false;

let shutdownStarted = false;
let middlewareConfigured = false;
let routesConfigured = false;
let processHandlersRegistered = false;

const startupTime = new Date();

const mountedRoutes = [];
const unavailableOptionalRoutes = [];

// ============================================================================
// 2. GENERAL UTILITIES
// ============================================================================

function positiveInteger(value, fallback) {
    if (
        value === undefined ||
        value === null ||
        value === ''
    ) {
        return fallback;
    }

    const parsed = Number(value);

    if (!Number.isSafeInteger(parsed) || parsed <= 0) {
        throw new TypeError(
            `Expected a positive integer; received ${String(value)}`
        );
    }

    return parsed;
}

function isPlainObject(value) {
    if (value === null || typeof value !== 'object') {
        return false;
    }

    const prototype = Object.getPrototypeOf(value);

    return (
        prototype === Object.prototype ||
        prototype === null
    );
}

function safeErrorMessage(error) {
    if (error instanceof Error) {
        return error.message;
    }

    if (typeof error === 'string') {
        return error;
    }

    return 'An unknown error occurred';
}

function normalizeString(value, fallback = '') {
    return typeof value === 'string' && value.trim()
        ? value.trim()
        : fallback;
}

function isInsideDirectory(parent, target) {
    const relative = path.relative(parent, target);

    return (
        relative === '' ||
        (
            relative !== '..' &&
            !relative.startsWith(`..${path.sep}`) &&
            !path.isAbsolute(relative)
        )
    );
}

function createError(message, cause) {
    return new Error(message, { cause });
}

function logInfo(message, metadata = {}) {
    if (typeof logger?.info === 'function') {
        logger.info(message, metadata);
    } else {
        console.info(`[INFO] ${message}`, metadata);
    }
}

function logWarn(message, metadata = {}) {
    if (typeof logger?.warn === 'function') {
        logger.warn(message, metadata);
    } else {
        console.warn(`[WARN] ${message}`, metadata);
    }
}

function logError(message, metadata = {}) {
    if (typeof logger?.error === 'function') {
        logger.error(message, metadata);
    } else {
        console.error(`[ERROR] ${message}`, metadata);
    }
}

function assertSupportedNodeVersion() {
    const [major, minor] = process.versions.node
        .split('.')
        .map(Number);

    if (
        major < NODE_MAJOR_REQUIRED ||
        (
            major === NODE_MAJOR_REQUIRED &&
            minor < NODE_MINOR_REQUIRED
        )
    ) {
        throw new Error(
            `Node.js >= ${NODE_MAJOR_REQUIRED}.${NODE_MINOR_REQUIRED} is required; current version is ${process.versions.node}`
        );
    }
}

function getConfiguredValue(key, fallback) {
    if (
        config &&
        Object.prototype.hasOwnProperty.call(config, key)
    ) {
        return config[key];
    }

    if (process.env[key] !== undefined) {
        return process.env[key];
    }

    return fallback;
}

function getPort() {
    const rawPort = getConfiguredValue('PORT', 3000);
    const port = Number(rawPort);

    if (
        !Number.isInteger(port) ||
        port < 1 ||
        port > 65_535
    ) {
        throw new TypeError(
            'PORT must be an integer between 1 and 65535'
        );
    }

    return port;
}

function getHost() {
    return normalizeString(
        getConfiguredValue('HOST', '0.0.0.0'),
        '0.0.0.0'
    );
}

function getTrustProxy() {
    const value = getConfiguredValue('TRUST_PROXY', false);

    if (
        typeof value === 'boolean' ||
        (
            typeof value === 'number' &&
            Number.isFinite(value) &&
            value >= 0
        )
    ) {
        return value;
    }

    if (typeof value === 'string' && value.trim()) {
        const normalized = value.trim().toLowerCase();

        if (normalized === 'true') {
            return true;
        }

        if (normalized === 'false') {
            return false;
        }

        if (/^\d+$/.test(normalized)) {
            return Number(normalized);
        }

        return value.trim();
    }

    throw new TypeError(
        'TRUST_PROXY must be a boolean, non-negative hop count, or trusted proxy address/subnet'
    );
}

function assertMiddleware(value, name) {
    if (typeof value !== 'function') {
        throw new TypeError(
            `${name} must be an Express middleware function`
        );
    }

    return value;
}

function assertRouter(value, name) {
    if (typeof value !== 'function') {
        throw new TypeError(
            `${name} must export an Express Router`
        );
    }

    return value;
}

// ============================================================================
// 3. SECURE LOCAL ESM MODULE LOADER
// ============================================================================

/**
 * Imports a local .js ESM module after checking its resolved real path.
 *
 * Prevents ordinary traversal and symlink escapes outside the repository.
 * This is not a sandbox for trusted application code.
 *
 * @param {string} modulePath
 * @returns {Promise<object>}
 */
async function loadLocalModule(modulePath) {
    if (
        typeof modulePath !== 'string' ||
        !modulePath.trim()
    ) {
        throw new TypeError(
            'A non-empty local module path is required'
        );
    }

    const candidate = path.resolve(ROOT_DIR, modulePath);

    if (!isInsideDirectory(ROOT_DIR, candidate)) {
        throw new Error(
            `Module path escapes repository root: ${modulePath}`
        );
    }

    let realRoot;
    let realPath;

    try {
        [realRoot, realPath] = await Promise.all([
            fs.realpath(ROOT_DIR),
            fs.realpath(candidate)
        ]);
    } catch (error) {
        throw createError(
            `Module cannot be resolved: ${modulePath}`,
            error
        );
    }

    if (!isInsideDirectory(realRoot, realPath)) {
        throw new Error(
            `Module resolves outside repository root: ${modulePath}`
        );
    }

    const stat = await fs.stat(realPath);

    if (!stat.isFile()) {
        throw new Error(
            `Module is not a regular file: ${modulePath}`
        );
    }

    if (path.extname(realPath).toLowerCase() !== '.js') {
        throw new Error(
            `Only .js ESM modules are supported: ${modulePath}`
        );
    }

    return import(pathToFileURL(realPath).href);
}

function getDefaultExport(namespace) {
    return namespace?.default !== undefined
        ? namespace.default
        : namespace;
}

function getNamedOrDefaultProperty(namespace, name) {
    if (
        namespace &&
        Object.prototype.hasOwnProperty.call(namespace, name)
    ) {
        return namespace[name];
    }

    const defaultExport = namespace?.default;

    if (
        defaultExport &&
        Object.prototype.hasOwnProperty.call(defaultExport, name)
    ) {
        return defaultExport[name];
    }

    return undefined;
}

// ============================================================================
// 4. REQUIRED MODULE INITIALIZATION
// ============================================================================

async function loadRequiredModules() {
    const modulePaths = [
        'modules/security/helmet.js',
        'modules/security/cors.js',
        'modules/security/rateLimiter.js',

        // Actual root-level configuration paths.
        'config/database.config.js',
        'config/environment.config.js',
        'config/logger.config.js',

        // Application services and middleware.
        'modules/email/service.js',
        'modules/error/handler.js',
        'modules/middleware/api.js'
    ];

    const namespaces = await Promise.all(
        modulePaths.map(loadLocalModule)
    );

    const [
        helmetNamespace,
        corsNamespace,
        rateLimiterNamespace,
        databaseNamespace,
        configNamespace,
        loggerNamespace,
        emailNamespace,
        errorNamespace,
        apiNamespace
    ] = namespaces;

    const modules = {
        helmet: getDefaultExport(helmetNamespace),
        cors: getDefaultExport(corsNamespace),
        rateLimiter: getDefaultExport(rateLimiterNamespace),

        database: getDefaultExport(databaseNamespace),
        config: getDefaultExport(configNamespace),
        logger: getDefaultExport(loggerNamespace),
        emailService: getDefaultExport(emailNamespace),

        errorHandler: getNamedOrDefaultProperty(
            errorNamespace,
            'errorHandler'
        ),

        notFoundHandler: getNamedOrDefaultProperty(
            errorNamespace,
            'notFoundHandler'
        ),

        requestIdTracker: getNamedOrDefaultProperty(
            apiNamespace,
            'requestIdTracker'
        ),

        requestLogger: getNamedOrDefaultProperty(
            apiNamespace,
            'requestLogger'
        ),

        responseFormatter: getNamedOrDefaultProperty(
            apiNamespace,
            'responseFormatter'
        ),

        sanitizeRequest: getNamedOrDefaultProperty(
            apiNamespace,
            'sanitizeRequest'
        ),

        apiVersion: getNamedOrDefaultProperty(
            apiNamespace,
            'apiVersion'
        )
    };

    for (const name of [
        'helmet',
        'cors',
        'rateLimiter',
        'requestIdTracker',
        'requestLogger',
        'sanitizeRequest',
        'errorHandler',
        'notFoundHandler'
    ]) {
        assertMiddleware(modules[name], name);
    }

    if (
        typeof modules.database?.connect !== 'function' ||
        typeof modules.database?.disconnect !== 'function' ||
        typeof modules.database?.getStatus !== 'function'
    ) {
        throw new TypeError(
            'config/database.config.js must expose connect(), disconnect(), and getStatus()'
        );
    }

    if (
        typeof modules.database?.dialect !== 'string' ||
        !modules.database.dialect.trim()
    ) {
        throw new TypeError(
            'config/database.config.js must declare its database dialect'
        );
    }

    if (
        typeof modules.emailService?.initialize !== 'function'
    ) {
        throw new TypeError(
            'Email service must expose initialize()'
        );
    }

    for (const method of ['info', 'warn', 'error']) {
        if (typeof modules.logger?.[method] !== 'function') {
            throw new TypeError(
                `config/logger.config.js must expose ${method}()`
            );
        }
    }

    if (
        modules.config !== undefined &&
        modules.config !== null &&
        !isPlainObject(modules.config)
    ) {
        throw new TypeError(
            'config/environment.config.js must default-export a plain configuration object'
        );
    }

    if (typeof modules.apiVersion !== 'function') {
        throw new TypeError(
            'API middleware must expose apiVersion()'
        );
    }

    if (
        modules.responseFormatter !== undefined &&
        typeof modules.responseFormatter !== 'function'
    ) {
        throw new TypeError(
            'Optional responseFormatter must be an Express middleware function'
        );
    }

    database = modules.database;
    config = modules.config || {};
    logger = modules.logger;
    emailService = modules.emailService;

    errorHandler = modules.errorHandler;
    notFoundHandler = modules.notFoundHandler;

    return modules;
}

// ============================================================================
// 5. ENVIRONMENT VALIDATION
// ============================================================================

async function validateEnvironment() {
    assertSupportedNodeVersion();

    if (typeof config?.validate === 'function') {
        const result = await config.validate();

        if (result === false) {
            throw new Error(
                'Environment configuration validation failed'
            );
        }
    }

    const port = getPort();
    const host = getHost();

    if (
        IS_PRODUCTION &&
        !normalizeString(process.env.DATABASE_URL)
    ) {
        throw new Error(
            'DATABASE_URL is required in production'
        );
    }

    return { port, host };
}

// ============================================================================
// 6. DATABASE STATUS AND INITIALIZATION
// ============================================================================

function normalizeDatabaseStatus(rawStatus) {
    if (typeof rawStatus === 'string') {
        const status = rawStatus.trim().toLowerCase();

        return {
            status: status || 'unknown',
            connected: status === 'connected',
            dialect: normalizeString(
                database?.dialect,
                'unknown'
            )
        };
    }

    if (!isPlainObject(rawStatus)) {
        return {
            status: 'unknown',
            connected: false,
            dialect: normalizeString(
                database?.dialect,
                'unknown'
            )
        };
    }

    const status = normalizeString(
        rawStatus.status,
        'unknown'
    );

    const dialect = normalizeString(
        rawStatus.dialect ?? database?.dialect,
        'unknown'
    );

    return {
        status,
        connected: typeof rawStatus.connected === 'boolean'
            ? rawStatus.connected
            : status.toLowerCase() === 'connected',
        dialect
    };
}

function readDatabaseStatus() {
    try {
        return normalizeDatabaseStatus(
            database?.getStatus?.()
        );
    } catch {
        return {
            status: 'unavailable',
            connected: false,
            dialect: normalizeString(
                database?.dialect,
                'unknown'
            )
        };
    }
}

function assertPostgreSQLDialect() {
    const dialect = normalizeString(
        database?.dialect,
        ''
    ).toLowerCase();

    if (
        !['postgres', 'postgresql', 'pg'].includes(dialect)
    ) {
        throw new Error(
            'config/database.config.js must explicitly declare dialect as postgres, postgresql, or pg'
        );
    }
}

async function initializeDatabase() {
    databaseReady = false;

    assertPostgreSQLDialect();

    try {
        await database.connect();

        const status = readDatabaseStatus();

        if (!status.connected) {
            throw new Error(
                'database.connect() completed but getStatus() does not report a connected database'
            );
        }

        const dialect = status.dialect.toLowerCase();

        if (
            !['postgres', 'postgresql', 'pg'].includes(dialect)
        ) {
            throw new Error(
                `Expected PostgreSQL; adapter reported ${status.dialect}`
            );
        }

        databaseReady = true;

        logInfo('PostgreSQL connection established', {
            status: status.status,
            dialect: status.dialect
        });

        return true;
    } catch (error) {
        databaseReady = false;

        logError('PostgreSQL initialization failed', {
            error: safeErrorMessage(error)
        });

        if (IS_PRODUCTION) {
            throw createError(
                'Production startup requires a healthy PostgreSQL connection',
                error
            );
        }

        logWarn(
            'Development startup will continue without PostgreSQL. Database-dependent endpoints must fail safely.'
        );

        return false;
    }
}

// ============================================================================
// 7. EMAIL INITIALIZATION
// ============================================================================

async function initializeEmail() {
    emailReady = false;

    try {
        await emailService.initialize();

        emailReady = true;

        logInfo('Email service initialized');

        return true;
    } catch (error) {
        emailReady = false;

        logWarn(
            'Email service is unavailable; application startup will continue',
            {
                error: safeErrorMessage(error)
            }
        );

        return false;
    }
}

// ============================================================================
// 8. GLOBAL REQUEST MIDDLEWARE
// ============================================================================

function configureMiddleware(modules) {
    if (middlewareConfigured) {
        throw new Error(
            'Middleware has already been configured'
        );
    }

    app.set('trust proxy', getTrustProxy());

    app.use(
        assertMiddleware(modules.helmet, 'helmet')
    );

    app.use(
        assertMiddleware(modules.cors, 'cors')
    );

    app.use(compression());

    app.use(
        assertMiddleware(
            modules.requestIdTracker,
            'requestIdTracker'
        )
    );

    app.use(
        assertMiddleware(
            modules.requestLogger,
            'requestLogger'
        )
    );

    // Rate limiting is applied to API routes only.
    app.use(
        '/api',
        assertMiddleware(
            modules.rateLimiter,
            'rateLimiter'
        )
    );

    app.use(express.json({
        limit: BODY_LIMITS.json,
        strict: true,
        type: [
            'application/json',
            'application/*+json'
        ]
    }));

    app.use(express.urlencoded({
        limit: BODY_LIMITS.urlencoded,
        extended: true,
        parameterLimit: BODY_LIMITS.parameterLimit
    }));

    app.use(
        assertMiddleware(
            modules.sanitizeRequest,
            'sanitizeRequest'
        )
    );

    if (modules.responseFormatter) {
        app.use(modules.responseFormatter);
    }

    const versionMiddleware = modules.apiVersion('v1');

    app.use(
        '/api',
        assertMiddleware(
            versionMiddleware,
            'apiVersion("v1")'
        )
    );

    // Sensitive endpoints must not be cached by browsers or proxies.
    app.use(
        [
            '/api/auth',
            '/api/publishing/admin',
            '/api/payments',
            '/api/subscriptions',
            '/api/account',
            '/api/applications',
            '/api/documents'
        ],
        (req, res, next) => {
            res.setHeader(
                'Cache-Control',
                'private, no-store, no-cache, must-revalidate'
            );

            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');

            next();
        }
    );

    middlewareConfigured = true;
}

// ============================================================================
// 9. ROUTE REGISTRATION
// ============================================================================

async function mountRequiredRoute(routePath, modulePath) {
    const namespace = await loadLocalModule(modulePath);

    const router = assertRouter(
        getDefaultExport(namespace),
        modulePath
    );

    app.use(routePath, router);

    mountedRoutes.push({
        path: routePath,
        module: modulePath,
        required: true
    });

    logInfo('Required API route mounted', {
        route: routePath,
        module: modulePath
    });
}

async function mountOptionalRoute(routePath, modulePath) {
    try {
        const namespace = await loadLocalModule(modulePath);

        const router = assertRouter(
            getDefaultExport(namespace),
            modulePath
        );

        app.use(routePath, router);

        mountedRoutes.push({
            path: routePath,
            module: modulePath,
            required: false
        });

        logInfo('Optional API route mounted', {
            route: routePath,
            module: modulePath
        });

        return true;
    } catch (error) {
        unavailableOptionalRoutes.push({
            path: routePath,
            module: modulePath,
            error: safeErrorMessage(error)
        });

        logWarn('Optional API route unavailable', {
            route: routePath,
            module: modulePath,
            error: safeErrorMessage(error)
        });

        return false;
    }
}

async function mountPublishingRoutes() {
    const modulePath = 'modules/publishing/routes.js';

    const namespace = await loadLocalModule(modulePath);

    const router = assertRouter(
        getDefaultExport(namespace),
        modulePath
    );

    app.use('/api/publishing', router);

    mountedRoutes.push({
        path: '/api/publishing',
        module: modulePath,
        required: true
    });

    logInfo('Publishing API mounted', {
        route: '/api/publishing'
    });
}

async function configureApiRoutes() {
    if (routesConfigured) {
        throw new Error(
            'API routes have already been configured'
        );
    }

    // Required routes: failure aborts startup.
    await mountRequiredRoute(
        '/api',
        'routes/chat.js'
    );

    await mountRequiredRoute(
        '/api',
        'routes/documents.js'
    );

    await mountRequiredRoute(
        '/api',
        'routes/enquiry.js'
    );

    // Optional routes: failure is logged and skipped.
    const optionalRoutes = [
        ['/api/auth', 'modules/auth/routes.js'],
        ['/api/payments', 'modules/payment/routes.js'],
        ['/api/subscriptions', 'modules/subscription/routes.js'],
        ['/api/cart', 'modules/cart/routes.js'],
        ['/api/wishlist', 'modules/wishlist/routes.js'],
        ['/api/referral', 'modules/referral/routes.js'],
        ['/api/notifications', 'modules/notifications/routes.js']
    ];

    for (const [routePath, modulePath] of optionalRoutes) {
        await mountOptionalRoute(
            routePath,
            modulePath
        );
    }

    await mountPublishingRoutes();

    routesConfigured = true;
}

// ============================================================================
// 10. PUBLIC STATIC FILE DELIVERY
// ============================================================================

function staticOptions() {
    return {
        maxAge: '1h',
        etag: true,
        fallthrough: true,
        index: false,
        dotfiles: 'deny',

        setHeaders(res, filePath) {
            const normalized = filePath
                .split(path.sep)
                .join('/')
                .toLowerCase();

            if (normalized.endsWith('.html')) {
                res.setHeader(
                    'Cache-Control',
                    'no-cache'
                );
            }

            res.setHeader(
                'X-Content-Type-Options',
                'nosniff'
            );
        }
    };
}

function staticDirectory(directory) {
    const absoluteDirectory = path.resolve(
        ROOT_DIR,
        directory
    );

    if (!isInsideDirectory(ROOT_DIR, absoluteDirectory)) {
        throw new Error(
            `Static directory escapes repository: ${directory}`
        );
    }

    return express.static(
        absoluteDirectory,
        staticOptions()
    );
}

function sendAllowedHtml(res, filename) {
    const allowedFiles = new Set([
        'index.html',
        'notifications.html',
        'offline.html'
    ]);

    if (!allowedFiles.has(filename)) {
        return res.status(404).json({
            success: false,
            message: 'Page not found'
        });
    }

    const absolutePath = path.resolve(
        ROOT_DIR,
        filename
    );

    if (!isInsideDirectory(ROOT_DIR, absolutePath)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid page path'
        });
    }

    return res.sendFile(
        absolutePath,
        {
            headers: {
                'Cache-Control': 'no-cache',
                'X-Content-Type-Options': 'nosniff'
            }
        },
        (error) => {
            if (error && !res.headersSent) {
                res.status(error.statusCode || 404).json({
                    success: false,
                    message: 'Page not found'
                });
            }
        }
    );
}

function configureStaticRoutes() {
    app.get('/', (req, res) => {
        sendAllowedHtml(res, 'index.html');
    });

    app.get('/index.html', (req, res) => {
        sendAllowedHtml(res, 'index.html');
    });

    app.get('/notifications.html', (req, res) => {
        sendAllowedHtml(res, 'notifications.html');
    });

    app.get('/offline.html', (req, res) => {
        sendAllowedHtml(res, 'offline.html');
    });

    // Only intentionally public directories are exposed.
    // Do not mount private documents, uploads, accounts, backups,
    // logs, secrets, or the complete data directory.

    const publicDirectories = [
        ['/public', 'public'],
        ['/assets', 'assets'],
        ['/pages', 'pages'],
        ['/education', 'education'],
        ['/career', 'career'],
        ['/support', 'support'],
        ['/legal', 'legal']
    ];

    for (const [mountPath, directory] of publicDirectories) {
        app.use(
            mountPath,
            staticDirectory(directory)
        );
    }
}

// ============================================================================
// 11. HEALTH AND READINESS ENDPOINTS
// ============================================================================

function configureHealthRoutes() {
    app.get('/health/live', (req, res) => {
        res.setHeader('Cache-Control', 'no-store');

        return res.status(200).json({
            success: true,
            service: APP_NAME,
            version: APP_VERSION,
            status: 'alive',
            timestamp: new Date().toISOString(),
            uptimeSeconds: Math.floor(process.uptime())
        });
    });

    app.get('/health/ready', (req, res) => {
        const db = readDatabaseStatus();

        const ready =
            startupCompleted &&
            databaseReady &&
            db.connected &&
            !shutdownStarted;

        res.setHeader('Cache-Control', 'no-store');

        return res.status(ready ? 200 : 503).json({
            success: ready,
            service: APP_NAME,
            version: APP_VERSION,
            status: ready ? 'ready' : 'not-ready',
            timestamp: new Date().toISOString(),

            database: {
                status: db.status,
                connected: db.connected,
                dialect: db.dialect
            },

            email: {
                ready: emailReady
            },

            optionalRoutesUnavailable:
                unavailableOptionalRoutes.length
        });
    });

    app.get('/health', (req, res) => {
        const db = readDatabaseStatus();

        const healthy =
            startupCompleted &&
            databaseReady &&
            db.connected &&
            !shutdownStarted;

        res.setHeader('Cache-Control', 'no-store');

        return res.status(healthy ? 200 : 503).json({
            success: healthy,
            service: APP_NAME,
            version: APP_VERSION,
            status: healthy ? 'ok' : 'degraded',
            timestamp: new Date().toISOString(),
            uptimeSeconds: Math.floor(process.uptime()),

            environment: normalizeString(
                config?.NODE_ENV ?? process.env.NODE_ENV,
                'development'
            ),

            database: {
                status: db.status,
                connected: db.connected,
                dialect: db.dialect
            },

            email: {
                ready: emailReady
            }
        });
    });
}

// ============================================================================
// 12. CENTRALIZED ERROR HANDLING
// ============================================================================

function configureErrorHandling() {
    app.use(
        assertMiddleware(
            notFoundHandler,
            'notFoundHandler'
        )
    );

    app.use(
        assertMiddleware(
            errorHandler,
            'errorHandler'
        )
    );
}

// ============================================================================
// 13. HTTP SERVER LIFECYCLE
// ============================================================================

function listen(port, host) {
    return new Promise((resolve, reject) => {
        const httpServer = app.listen(port, host);

        const onError = (error) => {
            httpServer.removeListener(
                'listening',
                onListening
            );

            reject(error);
        };

        const onListening = () => {
            httpServer.removeListener(
                'error',
                onError
            );

            resolve(httpServer);
        };

        httpServer.once('error', onError);
        httpServer.once('listening', onListening);
    });
}

function applyServerTimeouts(httpServer) {
    httpServer.requestTimeout =
        SERVER_TIMEOUTS.requestTimeout;

    httpServer.headersTimeout =
        SERVER_TIMEOUTS.headersTimeout;

    httpServer.keepAliveTimeout =
        SERVER_TIMEOUTS.keepAliveTimeout;

    if ('maxRequestsPerSocket' in httpServer) {
        httpServer.maxRequestsPerSocket = 1_000;
    }
}

async function closeHttpServer() {
    if (!server) {
        return;
    }

    const currentServer = server;

    await new Promise((resolve, reject) => {
        let settled = false;

        const finish = (error) => {
            if (settled) {
                return;
            }

            settled = true;

            clearTimeout(forceCloseTimer);

            if (error) {
                reject(error);
            } else {
                resolve();
            }
        };

        const forceCloseTimer = setTimeout(() => {
            logWarn(
                'HTTP graceful shutdown deadline reached; closing remaining connections'
            );

            if (
                typeof currentServer.closeAllConnections === 'function'
            ) {
                currentServer.closeAllConnections();
            }
        }, SHUTDOWN_TIMEOUT_MS);

        forceCloseTimer.unref?.();

        currentServer.close((error) => {
            finish(error);
        });

        if (
            typeof currentServer.closeIdleConnections === 'function'
        ) {
            currentServer.closeIdleConnections();
        }
    });

    if (server === currentServer) {
        server = null;
    }
}

// ============================================================================
// 14. GRACEFUL SHUTDOWN
// ============================================================================

async function performShutdown(signal) {
    shutdownStarted = true;
    startupCompleted = false;

    logInfo('Graceful shutdown started', {
        signal
    });

    // Wait for startup to settle before disconnecting the database.
    if (startPromise) {
        try {
            await startPromise;
        } catch {
            // Startup already logs its failure and performs cleanup.
        }
    }

    try {
        await closeHttpServer();

        logInfo('HTTP server closed');
    } catch (error) {
        logError('HTTP server shutdown failed', {
            error: safeErrorMessage(error)
        });

        process.exitCode = 1;
    }

    try {
        if (typeof database?.disconnect === 'function') {
            await database.disconnect();
        }

        databaseReady = false;

        logInfo('PostgreSQL connection closed');
    } catch (error) {
        databaseReady = false;

        logError('PostgreSQL shutdown failed', {
            error: safeErrorMessage(error)
        });

        process.exitCode = 1;
    }

    logInfo('Graceful shutdown completed', {
        signal
    });
}

function shutdown(signal = 'MANUAL') {
    if (shutdownPromise) {
        return shutdownPromise;
    }

    shutdownPromise = performShutdown(signal);

    return shutdownPromise;
}

// ============================================================================
// 15. STARTUP SEQUENCE
// ============================================================================

async function performStart() {
    if (server) {
        return server;
    }

    if (shutdownStarted) {
        throw new Error(
            'Cannot start the server after shutdown has begun'
        );
    }

    try {
        logInfo('MedOrbits startup initiated', {
            version: APP_VERSION,
            node: process.versions.node,
            environment: process.env.NODE_ENV || 'development',
            startedAt: startupTime.toISOString()
        });

        const modules = await loadRequiredModules();

        const { port, host } = await validateEnvironment();

        if (shutdownStarted) {
            throw new Error(
                'Shutdown was requested during startup'
            );
        }

        configureMiddleware(modules);

        await configureApiRoutes();

        configureHealthRoutes();
        configureStaticRoutes();

        await initializeDatabase();
        await initializeEmail();

        configureErrorHandling();

        if (shutdownStarted) {
            throw new Error(
                'Shutdown was requested during startup'
            );
        }

        server = await listen(port, host);

        applyServerTimeouts(server);

        startupCompleted = true;

        const address = server.address();

        const actualPort =
            address && typeof address === 'object'
                ? address.port
                : port;

        logInfo('MedOrbits server started', {
            version: APP_VERSION,
            host,
            port: actualPort,
            environment: process.env.NODE_ENV || 'development',
            databaseReady,
            databaseDialect: readDatabaseStatus().dialect,
            emailReady,
            mountedRouteCount: mountedRoutes.length,
            unavailableOptionalRoutes:
                unavailableOptionalRoutes.length
        });

        return server;
    } catch (error) {
        startupCompleted = false;

        logError('MedOrbits startup failed', {
            error: safeErrorMessage(error)
        });

        try {
            if (server) {
                await closeHttpServer();
            }
        } catch (closeError) {
            logError('HTTP startup cleanup failed', {
                error: safeErrorMessage(closeError)
            });
        }

        try {
            if (typeof database?.disconnect === 'function') {
                await database.disconnect();
            }
        } catch (disconnectError) {
            logError('Database startup cleanup failed', {
                error: safeErrorMessage(disconnectError)
            });
        }

        databaseReady = false;

        throw error;
    }
}

function start() {
    if (server) {
        return Promise.resolve(server);
    }

    if (startPromise) {
        return startPromise;
    }

    if (shutdownStarted) {
        return Promise.reject(
            new Error('Cannot start after shutdown has begun')
        );
    }

    startPromise = performStart();

    return startPromise;
}

// ============================================================================
// 16. PROCESS SIGNAL AND FATAL ERROR HANDLING
// ============================================================================

function registerProcessHandlers() {
    if (processHandlersRegistered) {
        return;
    }

    processHandlersRegistered = true;

    const handleSignal = (signal) => {
        void shutdown(signal).catch((error) => {
            console.error(
                `[FATAL] ${signal} shutdown failed:`,
                safeErrorMessage(error)
            );

            process.exitCode = 1;
        });
    };

    process.once('SIGINT', () => {
        handleSignal('SIGINT');
    });

    process.once('SIGTERM', () => {
        handleSignal('SIGTERM');
    });

    process.on('unhandledRejection', (reason) => {
        logError('Unhandled promise rejection', {
            error: safeErrorMessage(reason)
        });

        if (IS_PRODUCTION) {
            process.exitCode = 1;

            void shutdown('UNHANDLED_REJECTION').finally(() => {
                process.exit(1);
            });
        }
    });

    process.on('uncaughtException', (error) => {
        logError('Uncaught exception; process will terminate', {
            error: safeErrorMessage(error)
        });

        process.exitCode = 1;

        void shutdown('UNCAUGHT_EXCEPTION').finally(() => {
            process.exit(1);
        });
    });
}

// ============================================================================
// 17. EXPORTS
// ============================================================================

export {
    app,
    start,
    shutdown,
    readDatabaseStatus
};

export default app;

// ============================================================================
// 18. DIRECT EXECUTION
// ============================================================================

const isDirectExecution =
    Boolean(process.argv[1]) &&
    pathToFileURL(
        path.resolve(process.argv[1])
    ).href === import.meta.url;

if (isDirectExecution) {
    registerProcessHandlers();

    start().catch((error) => {
        console.error(
            '[FATAL] MedOrbits startup failed:',
            safeErrorMessage(error)
        );

        process.exitCode = 1;
    });
}

// =============================================================================
// END OF FILE
// =============================================================================
