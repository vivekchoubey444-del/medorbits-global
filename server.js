'use strict';

/**
 * ============================================================================
 * MEDORBITS GLOBAL
 * File: /server.js
 * Version: 10.0.0
 * Project Version: 3.2.3
 * Policy: MO-SERVER-BOOTSTRAP-001
 * Parent Policy: MO-APPLICATION-SECURITY-001
 *
 * Runtime: Node.js >= 22.19.0
 * Package Manager: npm >= 10.9.0
 * Module System: ESM
 * Framework: Express 4
 * Database: PostgreSQL
 *
 * START:
 *   node server.js
 *
 * PRINCIPLES:
 *   - Validate runtime, configuration and module contracts before listening.
 *   - Never install packages, run migrations or create admin accounts at boot.
 *   - Required module failures abort startup.
 *   - Optional route failures are recorded and skipped.
 *   - Production requires a healthy PostgreSQL connection.
 *   - Private uploads, documents and account data are never public static files.
 *   - Request context is initialized before request logging and routes.
 *   - Errors are normalized without leaking secrets or stack traces.
 *   - Readiness is distinct from liveness.
 *   - Shutdown stops HTTP traffic before closing database connections.
 *   - Startup and shutdown are single-flight operations.
 *   - Unexpected process failures result in a non-zero exit.
 *
 * ============================================================================
 */

// =============================================================================
// 1. IMPORTS
// =============================================================================

import 'dotenv/config';

import express from 'express';
import compression from 'compression';

import http from 'node:http';
import path from 'node:path';
import process from 'node:process';

import {
    promises as fs
} from 'node:fs';

import {
    pathToFileURL,
    fileURLToPath
} from 'node:url';

import {
    requestContextMiddleware
} from './openai/clients/middleware/request-context.js';

import {
    createErrorNormalizer
} from './openai/clients/middleware/error-normalizer.js';

// =============================================================================
// 2. CONSTANTS
// =============================================================================

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));

const APP_NAME = 'MedOrbits';
const APP_VERSION = '10.0.0';
const PROJECT_VERSION = '3.2.3';

const REQUIRED_NODE = Object.freeze({
    major: 22,
    minor: 19
});

const DEFAULT_PORT = 3000;
const DEFAULT_HOST = '0.0.0.0';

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
    keepAliveTimeout: 5_000,
    maxRequestsPerSocket: 1_000
});

const SHUTDOWN_TIMEOUT_MS = 30_000;
const DATABASE_STATUS_REFRESH_MS = 15_000;

const ERROR_NORMALIZER_OPTIONS = Object.freeze({
    environment: IS_PRODUCTION ? 'production' : 'development',
    includeStack: false,
    includeDetails: false,
    includeRequestId: true,
    logServerErrors: true,
    logClientErrors: false
});

const PUBLIC_DIRECTORIES = Object.freeze([
    ['/public', 'public'],
    ['/assets', 'assets'],
    ['/pages', 'pages'],
    ['/education', 'education'],
    ['/career', 'career'],
    ['/support', 'support'],
    ['/legal', 'legal']
]);

const PUBLIC_HTML_FILES = new Set([
    'index.html',
    'notifications.html',
    'offline.html'
]);

const SENSITIVE_PATH_SEGMENTS = new Set([
    'storage',
    'uploads',
    'documents',
    'private',
    'secrets',
    'backups',
    'database',
    'config',
    'logs',
    'sessions',
    'certificates',
    'keys',
    'node_modules',
    '.git',
    '.github'
]);

const app = express();

app.disable('x-powered-by');
app.set('env', IS_PRODUCTION ? 'production' : 'development');

// =============================================================================
// 3. APPLICATION STATE
// =============================================================================

let database = null;
let config = null;
let logger = null;
let emailService = null;

let errorHandler = null;
let notFoundHandler = null;

let server = null;

let startPromise = null;
let shutdownPromise = null;
let databaseRefreshTimer = null;

let startupCompleted = false;
let startupAttempted = false;
let databaseReady = false;
let emailReady = false;
let shutdownStarted = false;
let processHandlersRegistered = false;

let middlewareConfigured = false;
let routesConfigured = false;
let staticConfigured = false;
let healthConfigured = false;
let errorHandlingConfigured = false;

let startupState = 'idle';
let lastStartupError = null;
let lastDatabaseCheckAt = null;

let databaseStatusCache = Object.freeze({
    status: 'not-initialized',
    connected: false,
    dialect: 'unknown'
});

const startupTime = new Date();

const mountedRoutes = [];
const unavailableOptionalRoutes = [];

const runtimeDiagnostics = {
    node: process.versions.node,
    environment: IS_PRODUCTION ? 'production' : 'development',
    startedAt: startupTime.toISOString()
};

// =============================================================================
// 4. GENERAL UTILITIES
// =============================================================================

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

function normalizeString(value, fallback = '') {
    if (typeof value !== 'string') {
        return fallback;
    }

    const normalized = value.trim();

    return normalized || fallback;
}

function safeErrorMessage(error) {
    if (error instanceof Error) {
        return normalizeString(error.message, 'Unknown error');
    }

    if (typeof error === 'string') {
        return error.slice(0, 1_000);
    }

    return 'Unknown error';
}

function createError(message, cause) {
    return new Error(message, { cause });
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

function positiveInteger(value, fallback, name) {
    if (value === undefined || value === null || value === '') {
        return fallback;
    }

    const parsed = Number(value);

    if (!Number.isSafeInteger(parsed) || parsed <= 0) {
        throw new TypeError(
            `${name} must be a positive safe integer`
        );
    }

    return parsed;
}

function logInfo(message, metadata = {}) {
    if (typeof logger?.info === 'function') {
        logger.info(message, metadata);
        return;
    }

    console.info(`[INFO] ${message}`, metadata);
}

function logWarn(message, metadata = {}) {
    if (typeof logger?.warn === 'function') {
        logger.warn(message, metadata);
        return;
    }

    console.warn(`[WARN] ${message}`, metadata);
}

function logError(message, metadata = {}) {
    if (typeof logger?.error === 'function') {
        logger.error(message, metadata);
        return;
    }

    console.error(`[ERROR] ${message}`, metadata);
}

function logFatal(message, error) {
    logError(message, {
        error: safeErrorMessage(error)
    });
}

function assertSupportedNodeVersion() {
    const [major, minor] = process.versions.node
        .split('.')
        .map(Number);

    if (!Number.isInteger(major) || !Number.isInteger(minor)) {
        throw new Error('Unable to determine Node.js version');
    }

    if (
        major < REQUIRED_NODE.major ||
        (
            major === REQUIRED_NODE.major &&
            minor < REQUIRED_NODE.minor
        )
    ) {
        throw new Error(
            `Node.js >= ${REQUIRED_NODE.major}.${REQUIRED_NODE.minor} is required; found ${process.versions.node}`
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
    const raw = getConfiguredValue('PORT', DEFAULT_PORT);

    if (
        typeof raw === 'string' &&
        !/^\d+$/.test(raw.trim())
    ) {
        throw new TypeError('PORT must contain only digits');
    }

    const port = Number(raw);

    if (
        !Number.isInteger(port) ||
        port < 1 ||
        port > 65_535
    ) {
        throw new TypeError('PORT must be between 1 and 65535');
    }

    return port;
}

function getHost() {
    const host = getConfiguredValue('HOST', DEFAULT_HOST);

    if (typeof host !== 'string' || !host.trim()) {
        throw new TypeError('HOST must be a non-empty string');
    }

    return host.trim();
}

function getTrustProxy() {
    const value = getConfiguredValue('TRUST_PROXY', false);

    if (typeof value === 'boolean') {
        return value;
    }

    if (
        typeof value === 'number' &&
        Number.isSafeInteger(value) &&
        value >= 0
    ) {
        return value;
    }

    if (typeof value === 'string' && value.trim()) {
        const normalized = value.trim().toLowerCase();

        if (normalized === 'true') return true;
        if (normalized === 'false') return false;

        if (/^\d+$/.test(normalized)) {
            const hops = Number(normalized);

            if (Number.isSafeInteger(hops)) {
                return hops;
            }
        }

        return value.trim();
    }

    throw new TypeError(
        'TRUST_PROXY must be a boolean, non-negative hop count, or trusted proxy value'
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

function isPostgreSQLDialect(value) {
    return ['postgres', 'postgresql', 'pg'].includes(
        normalizeString(value).toLowerCase()
    );
}

function isDatabaseConnected(status) {
    return (
        status?.connected === true ||
        normalizeString(status?.status).toLowerCase() === 'connected'
    );
}

function sanitizeLogMetadata(metadata = {}) {
    if (!isPlainObject(metadata)) {
        return {};
    }

    const output = {};

    for (const [key, value] of Object.entries(metadata)) {
        if (
            /password|secret|token|authorization|cookie|api.?key|credential/i.test(key)
        ) {
            output[key] = '[REDACTED]';
            continue;
        }

        if (
            value === null ||
            ['string', 'number', 'boolean'].includes(typeof value)
        ) {
            output[key] = typeof value === 'string'
                ? value.slice(0, 1_000)
                : value;
        }
    }

    return output;
}

// =============================================================================
// 5. LOCAL ESM MODULE LOADER
// =============================================================================

async function loadLocalModule(modulePath) {
    if (typeof modulePath !== 'string' || !modulePath.trim()) {
        throw new TypeError('A module path is required');
    }

    const candidate = path.resolve(ROOT_DIR, modulePath);

    if (!isInsideDirectory(ROOT_DIR, candidate)) {
        throw new Error(`Module path escapes project root: ${modulePath}`);
    }

    let realRoot;
    let realPath;

    try {
        [realRoot, realPath] = await Promise.all([
            fs.realpath(ROOT_DIR),
            fs.realpath(candidate)
        ]);
    } catch (error) {
        throw createError(`Cannot resolve module: ${modulePath}`, error);
    }

    if (!isInsideDirectory(realRoot, realPath)) {
        throw new Error(
            `Module resolves outside project root: ${modulePath}`
        );
    }

    const stat = await fs.stat(realPath);

    if (!stat.isFile()) {
        throw new Error(`Module is not a regular file: ${modulePath}`);
    }

    if (path.extname(realPath).toLowerCase() !== '.js') {
        throw new Error(`Only .js ESM modules are supported: ${modulePath}`);
    }

    return import(pathToFileURL(realPath).href);
}

function getDefaultExport(namespace) {
    return namespace?.default !== undefined
        ? namespace.default
        : namespace;
}

function getNamedOrDefaultProperty(namespace, property) {
    if (
        namespace &&
        Object.prototype.hasOwnProperty.call(namespace, property)
    ) {
        return namespace[property];
    }

    const defaultExport = namespace?.default;

    if (
        defaultExport &&
        Object.prototype.hasOwnProperty.call(defaultExport, property)
    ) {
        return defaultExport[property];
    }

    return undefined;
}

// =============================================================================
// 6. REQUIRED MODULE INITIALIZATION
// =============================================================================

async function loadRequiredModules() {
    const modulePaths = [
        'modules/security/helmet.js',
        'modules/security/cors.js',
        'modules/security/rateLimiter.js',

        'config/database.config.js',
        'config/environment.config.js',
        'config/logger.config.js',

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
            'Database adapter must expose connect(), disconnect(), and getStatus()'
        );
    }

    if (
        typeof modules.database.dialect !== 'string' ||
        !modules.database.dialect.trim()
    ) {
        throw new TypeError(
            'Database adapter must declare its dialect'
        );
    }

    if (typeof modules.emailService?.initialize !== 'function') {
        throw new TypeError(
            'Email service must expose initialize()'
        );
    }

    for (const method of ['info', 'warn', 'error']) {
        if (typeof modules.logger?.[method] !== 'function') {
            throw new TypeError(`Logger must expose ${method}()`);
        }
    }

    if (
        modules.config !== undefined &&
        modules.config !== null &&
        !isPlainObject(modules.config)
    ) {
        throw new TypeError(
            'Environment configuration must default-export a plain object'
        );
    }

    if (typeof modules.apiVersion !== 'function') {
        throw new TypeError('API middleware must expose apiVersion()');
    }

    if (
        modules.responseFormatter !== undefined &&
        typeof modules.responseFormatter !== 'function'
    ) {
        throw new TypeError(
            'responseFormatter must be middleware when provided'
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

// =============================================================================
// 7. ENVIRONMENT VALIDATION
// =============================================================================

async function validateEnvironment() {
    assertSupportedNodeVersion();

    if (typeof config?.validate === 'function') {
        const result = await config.validate();

        if (result === false) {
            throw new Error('Environment configuration validation failed');
        }
    }

    const port = getPort();
    const host = getHost();
    const trustProxy = getTrustProxy();

    if (
        IS_PRODUCTION &&
        !normalizeString(
            getConfiguredValue('DATABASE_URL', process.env.DATABASE_URL)
        )
    ) {
        throw new Error('DATABASE_URL is required in production');
    }

    if (
        typeof BODY_LIMITS.json !== 'string' ||
        !BODY_LIMITS.json.trim() ||
        typeof BODY_LIMITS.urlencoded !== 'string' ||
        !BODY_LIMITS.urlencoded.trim()
    ) {
        throw new TypeError('Invalid HTTP body size configuration');
    }

    positiveInteger(
        BODY_LIMITS.parameterLimit,
        500,
        'URL-encoded parameter limit'
    );

    return {
        port,
        host,
        trustProxy
    };
}

// =============================================================================
// 8. DATABASE STATUS AND HEALTH
// =============================================================================

function readDatabaseStatus() {
    return { ...databaseStatusCache };
}

async function refreshDatabaseStatus() {
    if (!database) {
        databaseReady = false;

        databaseStatusCache = Object.freeze({
            status: 'unavailable',
            connected: false,
            dialect: 'unknown'
        });

        return readDatabaseStatus();
    }

    try {
        const rawStatus = await database.getStatus();

        let normalized;

        if (typeof rawStatus === 'string') {
            normalized = {
                status: rawStatus,
                connected: rawStatus.toLowerCase() === 'connected',
                dialect: database.dialect
            };
        } else if (isPlainObject(rawStatus)) {
            normalized = {
                status: normalizeString(rawStatus.status, 'unknown'),
                connected: isDatabaseConnected(rawStatus),
                dialect: normalizeString(
                    rawStatus.dialect,
                    database.dialect
                )
            };
        } else {
            normalized = {
                status: 'unknown',
                connected: false,
                dialect: database.dialect
            };
        }

        databaseStatusCache = Object.freeze(normalized);

        databaseReady =
            normalized.connected &&
            isPostgreSQLDialect(normalized.dialect);

        lastDatabaseCheckAt = new Date().toISOString();

        return readDatabaseStatus();
    } catch (error) {
        databaseReady = false;

        databaseStatusCache = Object.freeze({
            status: 'unavailable',
            connected: false,
            dialect: normalizeString(database.dialect, 'unknown')
        });

        lastDatabaseCheckAt = new Date().toISOString();

        logWarn('Unable to read PostgreSQL status', {
            error: safeErrorMessage(error)
        });

        return readDatabaseStatus();
    }
}

function assertPostgreSQLDialect() {
    if (!isPostgreSQLDialect(database?.dialect)) {
        throw new Error('Database adapter must declare PostgreSQL dialect');
    }
}

async function initializeDatabase() {
    databaseReady = false;

    assertPostgreSQLDialect();

    try {
        await database.connect();

        const status = await refreshDatabaseStatus();

        if (!status.connected) {
            throw new Error(
                'PostgreSQL adapter did not report a healthy connection'
            );
        }

        if (!isPostgreSQLDialect(status.dialect)) {
            throw new Error(`Unexpected database dialect: ${status.dialect}`);
        }

        databaseReady = true;

        logInfo('PostgreSQL connection established', {
            status: status.status,
            dialect: status.dialect
        });

        return true;
    } catch (error) {
        databaseReady = false;

        databaseStatusCache = Object.freeze({
            status: 'unavailable',
            connected: false,
            dialect: normalizeString(database?.dialect, 'unknown')
        });

        logError('PostgreSQL initialization failed', {
            error: safeErrorMessage(error)
        });

        if (IS_PRODUCTION) {
            throw createError(
                'Production startup requires a healthy PostgreSQL connection',
                error
            );
        }

        logWarn('Development mode will continue without PostgreSQL');

        return false;
    }
}

function startDatabaseMonitor() {
    stopDatabaseMonitor();

    databaseRefreshTimer = setInterval(() => {
        void refreshDatabaseStatus().catch((error) => {
            logWarn('Database monitor failed', {
                error: safeErrorMessage(error)
            });
        });
    }, DATABASE_STATUS_REFRESH_MS);

    databaseRefreshTimer.unref?.();
}

function stopDatabaseMonitor() {
    if (databaseRefreshTimer) {
        clearInterval(databaseRefreshTimer);
        databaseRefreshTimer = null;
    }
}

// =============================================================================
// 9. EMAIL INITIALIZATION
// =============================================================================

async function initializeEmail() {
    emailReady = false;

    try {
        await emailService.initialize();
        emailReady = true;

        logInfo('Email service initialized');

        return true;
    } catch (error) {
        emailReady = false;

        logWarn('Email service is unavailable', {
            error: safeErrorMessage(error)
        });

        return false;
    }
}

// =============================================================================
// 10. GLOBAL MIDDLEWARE
// =============================================================================

function configureMiddleware(modules, trustProxy) {
    if (middlewareConfigured) {
        throw new Error('Middleware already configured');
    }

    app.set('trust proxy', trustProxy);

    // Security headers.
    app.use(modules.helmet);

    // CORS policy.
    app.use(modules.cors);

    // Compression.
    app.use(compression());

    // Request context must precede request logging, parsers and routes.
    app.use(assertMiddleware(
        requestContextMiddleware,
        'requestContextMiddleware'
    ));

    // Request logging.
    app.use(modules.requestLogger);

    // API rate limiting.
    app.use('/api', modules.rateLimiter);

    // Body parsing.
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
        extended: false,
        parameterLimit: BODY_LIMITS.parameterLimit
    }));

    // Request sanitization.
    app.use(modules.sanitizeRequest);

    // Optional response formatter.
    if (modules.responseFormatter) {
        app.use(modules.responseFormatter);
    }

    // API versioning.
    const versionMiddleware = modules.apiVersion('v1');

    app.use(
        '/api',
        assertMiddleware(versionMiddleware, 'apiVersion("v1")')
    );

    // No-store protection for sensitive API responses.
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

    logInfo('Global middleware configured', {
        requestContext: true,
        requestLogging: true,
        rateLimiting: true,
        bodyParsing: true,
        requestSanitization: true
    });
}

// =============================================================================
// 11. ROUTE REGISTRATION
// =============================================================================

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

    logInfo('Required route mounted', {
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

        logInfo('Optional route mounted', {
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

        logWarn('Optional route skipped', {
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

    logInfo('Publishing routes mounted');
}

async function configureApiRoutes() {
    if (routesConfigured) {
        throw new Error('API routes already configured');
    }

    await mountRequiredRoute('/api', 'routes/chat.js');
    await mountRequiredRoute('/api', 'routes/documents.js');
    await mountRequiredRoute('/api', 'routes/enquiry.js');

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
        await mountOptionalRoute(routePath, modulePath);
    }

    await mountPublishingRoutes();

    routesConfigured = true;
}

// =============================================================================
// 12. PUBLIC STATIC FILES
// =============================================================================

function containsSensitivePathSegment(relativePath) {
    const segments = relativePath
        .split(/[\\/]+/)
        .filter(Boolean)
        .map((segment) => segment.toLowerCase());

    return segments.some((segment) => (
        SENSITIVE_PATH_SEGMENTS.has(segment) ||
        segment.startsWith('.env') ||
        segment.endsWith('.pem') ||
        segment.endsWith('.key')
    ));
}

function staticOptions() {
    return {
        maxAge: '1h',
        etag: true,
        fallthrough: true,
        index: false,
        dotfiles: 'deny',
        redirect: false,

        setHeaders(res, filePath) {
            const normalized = filePath
                .split(path.sep)
                .join('/')
                .toLowerCase();

            if (normalized.endsWith('.html')) {
                res.setHeader('Cache-Control', 'no-cache');
            }

            res.setHeader('X-Content-Type-Options', 'nosniff');
            res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
        }
    };
}

async function resolvePublicDirectory(directory) {
    const candidate = path.resolve(ROOT_DIR, directory);

    if (!isInsideDirectory(ROOT_DIR, candidate)) {
        throw new Error(
            `Public directory escapes project root: ${directory}`
        );
    }

    let realRoot;
    let realDirectory;

    try {
        [realRoot, realDirectory] = await Promise.all([
            fs.realpath(ROOT_DIR),
            fs.realpath(candidate)
        ]);
    } catch (error) {
        if (error?.code === 'ENOENT') {
            return null;
        }

        throw createError(
            `Cannot resolve public directory: ${directory}`,
            error
        );
    }

    if (!isInsideDirectory(realRoot, realDirectory)) {
        throw new Error(
            `Public directory resolves outside project root: ${directory}`
        );
    }

    const stat = await fs.stat(realDirectory);

    if (!stat.isDirectory()) {
        throw new Error(`Public path is not a directory: ${directory}`);
    }

    return realDirectory;
}

function createStaticContainmentMiddleware(rootDirectory) {
    return async function staticContainment(req, res, next) {
        try {
            let decodedPath;

            try {
                decodedPath = decodeURIComponent(req.path);
            } catch {
                return res.status(400).end();
            }

            if (
                decodedPath.includes('\0') ||
                decodedPath.includes('\\') ||
                decodedPath.split('/').some((part) => part === '..')
            ) {
                return res.status(400).end();
            }

            const relativePath = decodedPath.replace(/^\/+/, '');

            if (containsSensitivePathSegment(relativePath)) {
                return res.status(404).end();
            }

            const candidate = path.resolve(
                rootDirectory,
                relativePath
            );

            if (!isInsideDirectory(rootDirectory, candidate)) {
                return res.status(404).end();
            }

            let realPath;

            try {
                realPath = await fs.realpath(candidate);
            } catch (error) {
                if (error?.code === 'ENOENT') {
                    return next();
                }

                throw error;
            }

            if (!isInsideDirectory(rootDirectory, realPath)) {
                return res.status(404).end();
            }

            const stat = await fs.stat(realPath);

            if (!stat.isFile() && !stat.isDirectory()) {
                return res.status(404).end();
            }

            return next();
        } catch (error) {
            logWarn('Static path validation failed', {
                error: safeErrorMessage(error)
            });

            return res.status(400).end();
        }
    };
}

async function sendAllowedHtml(res, filename) {
    if (!PUBLIC_HTML_FILES.has(filename)) {
        return res.status(404).json({
            success: false,
            message: 'Page not found'
        });
    }

    const candidate = path.resolve(ROOT_DIR, filename);

    if (!isInsideDirectory(ROOT_DIR, candidate)) {
        return res.status(404).end();
    }

    try {
        const [realRoot, realFile] = await Promise.all([
            fs.realpath(ROOT_DIR),
            fs.realpath(candidate)
        ]);

        if (!isInsideDirectory(realRoot, realFile)) {
            return res.status(404).end();
        }

        const stat = await fs.stat(realFile);

        if (!stat.isFile()) {
            return res.status(404).end();
        }

        return res.sendFile(realFile, {
            headers: {
                'Cache-Control': 'no-cache',
                'X-Content-Type-Options': 'nosniff'
            }
        });
    } catch (error) {
        if (error?.code !== 'ENOENT') {
            logWarn('HTML delivery failed', {
                filename,
                error: safeErrorMessage(error)
            });
        }

        if (!res.headersSent) {
            return res.status(404).json({
                success: false,
                message: 'Page not found'
            });
        }

        return undefined;
    }
}

async function configureStaticRoutes() {
    if (staticConfigured) {
        throw new Error('Static routes already configured');
    }

    app.get('/', (req, res) => {
        void sendAllowedHtml(res, 'index.html');
    });

    for (const filename of PUBLIC_HTML_FILES) {
        app.get(`/${filename}`, (req, res) => {
            void sendAllowedHtml(res, filename);
        });
    }

    for (const [mountPath, directory] of PUBLIC_DIRECTORIES) {
        const resolvedDirectory = await resolvePublicDirectory(directory);

        if (!resolvedDirectory) {
            logWarn('Public directory does not exist', {
                directory,
                mountPath
            });

            continue;
        }

        app.use(
            mountPath,
            createStaticContainmentMiddleware(resolvedDirectory),
            express.static(resolvedDirectory, staticOptions())
        );

        logInfo('Static directory mounted', {
            directory,
            mountPath
        });
    }

    staticConfigured = true;
}

// =============================================================================
// 13. HEALTH AND READINESS
// =============================================================================

function getReadinessState() {
    const ready =
        startupCompleted &&
        databaseReady &&
        databaseStatusCache.connected &&
        isPostgreSQLDialect(databaseStatusCache.dialect) &&
        !shutdownStarted;

    return {
        ready,
        database: readDatabaseStatus(),
        emailReady,
        startupState,
        shutdownStarted
    };
}

function configureHealthRoutes() {
    if (healthConfigured) {
        throw new Error('Health routes already configured');
    }

    app.get('/health/live', (req, res) => {
        res.setHeader('Cache-Control', 'no-store');

        return res.status(200).json({
            success: true,
            service: APP_NAME,
            version: APP_VERSION,
            projectVersion: PROJECT_VERSION,
            status: 'alive',
            timestamp: new Date().toISOString(),
            uptimeSeconds: Math.floor(process.uptime())
        });
    });

    const readinessHandler = (req, res) => {
        const state = getReadinessState();

        res.setHeader('Cache-Control', 'no-store');

        return res.status(state.ready ? 200 : 503).json({
            success: state.ready,
            service: APP_NAME,
            version: APP_VERSION,
            status: state.ready ? 'ready' : 'not-ready',
            timestamp: new Date().toISOString(),

            database: {
                status: state.database.status,
                connected: state.database.connected,
                dialect: state.database.dialect,
                lastCheckedAt: lastDatabaseCheckAt
            },

            email: {
                ready: state.emailReady
            },

            startupState: state.startupState,
            unavailableOptionalRoutes: unavailableOptionalRoutes.length
        });
    };

    app.get('/health/ready', readinessHandler);
    app.get('/api/health', readinessHandler);

    app.get('/health', (req, res) => {
        const state = getReadinessState();

        res.setHeader('Cache-Control', 'no-store');

        return res.status(state.ready ? 200 : 503).json({
            success: state.ready,
            service: APP_NAME,
            version: APP_VERSION,
            status: state.ready ? 'ok' : 'degraded',
            timestamp: new Date().toISOString(),
            uptimeSeconds: Math.floor(process.uptime()),

            database: {
                status: state.database.status,
                connected: state.database.connected,
                dialect: state.database.dialect
            },

            email: {
                ready: state.emailReady
            }
        });
    });

    healthConfigured = true;
}

// =============================================================================
// 14. CENTRAL ERROR HANDLING
// =============================================================================

function configureErrorHandling() {
    if (errorHandlingConfigured) {
        throw new Error('Error handling already configured');
    }

    const normalizer = createErrorNormalizer({
        ...ERROR_NORMALIZER_OPTIONS
    });

    errorNormalizer = assertMiddleware(
        normalizer,
        'createErrorNormalizer()'
    );

    // Order matters: 404 middleware, normalizer, then fallback handler.
    app.use(assertMiddleware(notFoundHandler, 'notFoundHandler'));
    app.use(errorNormalizer);
    app.use(assertMiddleware(errorHandler, 'errorHandler'));

    errorHandlingConfigured = true;

    logInfo('Central error handling configured', {
        normalizer: true,
        includeRequestId: true,
        includeStack: false,
        includeDetails: false
    });
}

// =============================================================================
// 15. HTTP SERVER
// =============================================================================

function listen(port, host) {
    return new Promise((resolve, reject) => {
        const httpServer = http.createServer(app);

        let settled = false;

        const onError = (error) => {
            if (!settled) {
                settled = true;
                httpServer.removeListener('listening', onListening);
                reject(error);
            } else {
                logError('HTTP server runtime error', {
                    error: safeErrorMessage(error)
                });

                process.exitCode = 1;
                void shutdown('HTTP_SERVER_ERROR');
            }
        };

        const onListening = () => {
            if (settled) return;

            settled = true;
            httpServer.removeListener('error', onError);
            resolve(httpServer);
        };

        httpServer.once('error', onError);
        httpServer.once('listening', onListening);

        httpServer.listen(port, host);
    });
}

function applyServerTimeouts(httpServer) {
    httpServer.requestTimeout = SERVER_TIMEOUTS.requestTimeout;
    httpServer.headersTimeout = SERVER_TIMEOUTS.headersTimeout;
    httpServer.keepAliveTimeout = SERVER_TIMEOUTS.keepAliveTimeout;
    httpServer.maxRequestsPerSocket =
        SERVER_TIMEOUTS.maxRequestsPerSocket;
}

async function closeHttpServer() {
    if (!server) return;

    const currentServer = server;

    if (!currentServer.listening) {
        server = null;
        return;
    }

    await new Promise((resolve, reject) => {
        let settled = false;

        const finish = (error) => {
            if (settled) return;

            settled = true;
            clearTimeout(forceCloseTimer);

            if (error) reject(error);
            else resolve();
        };

        const forceCloseTimer = setTimeout(() => {
            logWarn(
                'HTTP shutdown deadline reached; closing remaining connections'
            );

            currentServer.closeAllConnections?.();
        }, SHUTDOWN_TIMEOUT_MS);

        forceCloseTimer.unref?.();

        currentServer.close((error) => {
            finish(error);
        });

        currentServer.closeIdleConnections?.();
    });

    if (server === currentServer) {
        server = null;
    }
}

// =============================================================================
// 16. RESOURCE CLEANUP
// =============================================================================

async function disconnectDatabase() {
    stopDatabaseMonitor();

    if (!database || typeof database.disconnect !== 'function') {
        databaseReady = false;
        return;
    }

    try {
        await database.disconnect();
    } finally {
        databaseReady = false;

        databaseStatusCache = Object.freeze({
            status: 'disconnected',
            connected: false,
            dialect: normalizeString(database.dialect, 'unknown')
        });
    }
}

async function cleanupAfterStartupFailure() {
    startupCompleted = false;
    startupState = 'failed';

    const cleanupErrors = [];

    try {
        await closeHttpServer();
    } catch (error) {
        cleanupErrors.push({
            resource: 'http',
            error: safeErrorMessage(error)
        });
    }

    try {
        await disconnectDatabase();
    } catch (error) {
        cleanupErrors.push({
            resource: 'database',
            error: safeErrorMessage(error)
        });
    }

    emailReady = false;

    for (const item of cleanupErrors) {
        logError('Startup cleanup failed', item);
    }
}

// =============================================================================
// 17. GRACEFUL SHUTDOWN
// =============================================================================

async function performShutdown(signal) {
    shutdownStarted = true;
    startupCompleted = false;
    startupState = 'shutting-down';

    logInfo('Shutdown initiated', { signal });

    // Wait for an in-progress startup to settle before closing resources.
    if (startPromise) {
        try {
            await startPromise;
        } catch {
            // Startup failure is logged by the startup path.
        }
    }

    stopDatabaseMonitor();

    try {
        await closeHttpServer();
        logInfo('HTTP server stopped');
    } catch (error) {
        logError('HTTP shutdown failed', {
            error: safeErrorMessage(error)
        });

        process.exitCode = 1;
    }

    try {
        await disconnectDatabase();
        logInfo('PostgreSQL disconnected');
    } catch (error) {
        logError('Database shutdown failed', {
            error: safeErrorMessage(error)
        });

        process.exitCode = 1;
    }

    emailReady = false;
    startupState = 'stopped';

    logInfo('Shutdown completed', { signal });
}

function shutdown(signal = 'MANUAL') {
    if (shutdownPromise) {
        return shutdownPromise;
    }

    shutdownStarted = true;
    shutdownPromise = performShutdown(signal);

    return shutdownPromise;
}

// =============================================================================
// 18. STARTUP SEQUENCE
// =============================================================================

async function performStart() {
    if (server?.listening) {
        return server;
    }

    if (shutdownStarted) {
        throw new Error('Cannot start after shutdown has begun');
    }

    if (startupAttempted) {
        throw new Error(
            'Startup has already been attempted; restart the process after a startup failure'
        );
    }

    startupAttempted = true;
    startupState = 'starting';
    lastStartupError = null;

    try {
        logInfo('MedOrbits startup initiated', {
            version: APP_VERSION,
            projectVersion: PROJECT_VERSION,
            node: process.versions.node,
            environment: runtimeDiagnostics.environment,
            startedAt: startupTime.toISOString()
        });

        const modules = await loadRequiredModules();

        const {
            port,
            host,
            trustProxy
        } = await validateEnvironment();

        if (shutdownStarted) {
            throw new Error('Shutdown requested during startup');
        }

        // 1. Global middleware.
        configureMiddleware(modules, trustProxy);

        // 2. Application routes.
        await configureApiRoutes();

        // 3. Health endpoints.
        configureHealthRoutes();

        // 4. Public static directories.
        await configureStaticRoutes();

        // 5. Database.
        await initializeDatabase();

        if (shutdownStarted) {
            throw new Error('Shutdown requested during startup');
        }

        // 6. Email service.
        await initializeEmail();

        // 7. Not-found and error handlers.
        configureErrorHandling();

        if (shutdownStarted) {
            throw new Error('Shutdown requested during startup');
        }

        // 8. HTTP listener.
        server = await listen(port, host);

        applyServerTimeouts(server);

        if (shutdownStarted) {
            throw new Error(
                'Shutdown requested while HTTP server was starting'
            );
        }

        startupCompleted = true;
        startupState = 'running';

        startDatabaseMonitor();

        const address = server.address();

        const actualPort =
            address && typeof address === 'object'
                ? address.port
                : port;

        logInfo('MedOrbits server started', {
            version: APP_VERSION,
            projectVersion: PROJECT_VERSION,
            host,
            port: actualPort,
            environment: runtimeDiagnostics.environment,
            databaseReady,
            databaseDialect: databaseStatusCache.dialect,
            emailReady,
            requestContextEnabled: true,
            errorNormalizerEnabled: true,
            mountedRouteCount: mountedRoutes.length,
            unavailableOptionalRoutes: unavailableOptionalRoutes.length
        });

        return server;
    } catch (error) {
        startupCompleted = false;
        startupState = 'failed';
        lastStartupError = safeErrorMessage(error);

        logError('MedOrbits startup failed', {
            error: lastStartupError
        });

        await cleanupAfterStartupFailure();

        throw error;
    }
}

function start() {
    if (server?.listening) {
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

// =============================================================================
// 19. PROCESS SIGNAL HANDLERS
// =============================================================================

function registerProcessHandlers() {
    if (processHandlersRegistered) return;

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

    process.once('SIGINT', () => handleSignal('SIGINT'));
    process.once('SIGTERM', () => handleSignal('SIGTERM'));

    process.on('unhandledRejection', (reason) => {
        logFatal('Unhandled promise rejection', reason);
        process.exitCode = 1;

        void shutdown('UNHANDLED_REJECTION')
            .finally(() => {
                process.exit(1);
            });
    });

    process.on('uncaughtException', (error) => {
        logFatal('Uncaught exception', error);
        process.exitCode = 1;

        // The process may be in an undefined state. Attempt bounded cleanup,
        // then terminate instead of continuing to serve traffic.
        void shutdown('UNCAUGHT_EXCEPTION')
            .finally(() => {
                process.exit(1);
            });
    });
}

// =============================================================================
// 20. DIAGNOSTICS
// =============================================================================

function getServerDiagnostics() {
    return {
        service: APP_NAME,
        version: APP_VERSION,
        projectVersion: PROJECT_VERSION,
        state: startupState,
        startupCompleted,
        shutdownStarted,
        databaseReady,
        emailReady,
        database: readDatabaseStatus(),
        lastDatabaseCheckAt,
        lastStartupError,
        mountedRoutes: mountedRoutes.map((route) => ({ ...route })),
        unavailableOptionalRoutes:
            unavailableOptionalRoutes.map((route) => ({ ...route }))
    };
}

// =============================================================================
// 21. EXPORTS
// =============================================================================

export {
    app,
    start,
    shutdown,
    readDatabaseStatus,
    getServerDiagnostics
};

export default app;

// =============================================================================
// 22. DIRECT EXECUTION
// =============================================================================

const isDirectExecution =
    Boolean(process.argv[1]) &&
    pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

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
