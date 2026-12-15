/**
 * ============================================================
 * MEDORBITS -- MAIN APPLICATION SERVER
 * File: /server.js
 * Version: 4.1.0
 *
 * Runtime:
 *   Node.js >= 22.13
 *   npm >= 10.8
 *   package.json: "type": "module"
 *
 * Start:
 *   node server.js
 *
 * Database:
 *   PostgreSQL through config/database.js (pg adapter).
 *
 * Core capabilities:
 *   - Centralized Express application bootstrap
 *   - Secure local ESM module loading
 *   - Required and optional API route registration
 *   - PostgreSQL connection and readiness management
 *   - Protected content publishing API
 *   - Request IDs, structured logging and API versioning
 *   - Security headers, CORS and API rate limiting
 *   - Static frontend and document delivery
 *   - Liveness and readiness health checks
 *   - Graceful HTTP and database shutdown
 *
 * Safety:
 *   - No automatic dependency installation
 *   - No automatic database migrations
 *   - No automatic administrator creation
 *   - No automatic deployment
 *   - No arbitrary filesystem write endpoints
 *   - Required route failures stop startup
 *   - Production database failure stops startup
 *   - Optional route failures are logged
 * ============================================================
 */

import 'dotenv/config';

import express from 'express';
import compression from 'compression';

import path from 'node:path';
import { promises as fs } from 'node:fs';

import {
    fileURLToPath,
    pathToFileURL
} from 'node:url';

import publishingRoutes from './modules/publishing/routes.js';

// ============================================================
// 1. APPLICATION CONSTANTS
// ============================================================

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ROOT_DIR = __dirname;

const APP_NAME = 'MedOrbits';
const APP_VERSION = '4.1.0';

const IS_PRODUCTION =
    (process.env.NODE_ENV || 'development').toLowerCase() ===
    'production';

const JSON_BODY_LIMIT = '2mb';
const URLENCODED_BODY_LIMIT = '1mb';

const SHUTDOWN_TIMEOUT_MS = 30000;

const SERVER_TIMEOUTS = Object.freeze({
    requestTimeout: 120000,
    headersTimeout: 30000,
    keepAliveTimeout: 5000
});

const app = express();

app.disable('x-powered-by');

// ============================================================
// 2. APPLICATION STATE
// ============================================================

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

// ============================================================
// 3. GENERAL UTILITIES
// ============================================================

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

function logInfo(message, metadata = {}) {
    logger?.info?.(message, metadata);
}

function logWarn(message, metadata = {}) {
    logger?.warn?.(message, metadata);
}

function logError(message, metadata = {}) {
    logger?.error?.(message, metadata);
}

function normalizeEnvironment(value, fallback = '') {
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

// ============================================================
// 4. SECURE LOCAL ESM MODULE LOADER
// ============================================================

/**
 * Resolve and import a local JavaScript ESM module.
 *
 * Prevents:
 * - Parent-directory traversal
 * - Absolute-path escapes
 * - Symlink escapes outside the repository
 * - Importing non-JavaScript files
 */
async function loadLocalModule(modulePath) {
    if (
        typeof modulePath !== 'string' ||
        !modulePath.trim()
    ) {
        throw new TypeError(
            'A valid local module path is required'
        );
    }

    const candidate = path.resolve(
        ROOT_DIR,
        modulePath
    );

    if (!isInsideDirectory(ROOT_DIR, candidate)) {
        throw new Error(
            `Module path is outside the repository: ${modulePath}`
        );
    }

    let realPath;
    let realRoot;

    try {
        [realPath, realRoot] = await Promise.all([
            fs.realpath(candidate),
            fs.realpath(ROOT_DIR)
        ]);
    } catch {
        throw new Error(
            `Module does not exist or cannot be resolved: ${modulePath}`
        );
    }

    if (!isInsideDirectory(realRoot, realPath)) {
        throw new Error(
            `Module resolves outside the repository: ${modulePath}`
        );
    }

    const stat = await fs.stat(realPath);

    if (!stat.isFile()) {
        throw new Error(
            `Module path is not a file: ${modulePath}`
        );
    }

    if (path.extname(realPath) !== '.js') {
        throw new Error(
            `Only local JavaScript ESM modules are supported: ${modulePath}`
        );
    }

    return import(pathToFileURL(realPath).href);
}

// ============================================================
// 5. MODULE EXPORT RESOLUTION
// ============================================================

function getExport(moduleNamespace, exportName) {
    if (
        moduleNamespace &&
        Object.prototype.hasOwnProperty.call(
            moduleNamespace,
            exportName
        )
    ) {
        return moduleNamespace[exportName];
    }

    const defaultExport = moduleNamespace?.default;

    if (
        defaultExport &&
        Object.prototype.hasOwnProperty.call(
            defaultExport,
            exportName
        )
    ) {
        return defaultExport[exportName];
    }

    return undefined;
}

function getDefaultExport(moduleNamespace) {
    if (moduleNamespace?.default !== undefined) {
        return moduleNamespace.default;
    }

    return moduleNamespace;
}

function requireMiddleware(value, name) {
    if (typeof value !== 'function') {
        throw new TypeError(
            `${name} must export an Express middleware function`
        );
    }

    return value;
}

function requireRouter(value, name) {
    if (typeof value !== 'function') {
        throw new TypeError(
            `${name} must export a valid Express router`
        );
    }

    return value;
}

// ============================================================
// 6. REQUIRED MODULE INITIALIZATION
// ============================================================

async function loadRequiredModules() {
    const modulePaths = [
        'modules/security/helmet.js',
        'modules/security/cors.js',
        'modules/security/rateLimiter.js',
        'config/database.js',
        'config/environment.js',
        'config/logger.js',
        'modules/email/service.js',
        'modules/error/handler.js',
        'modules/middleware/api.js'
    ];

    const loadedModules = await Promise.all(
        modulePaths.map(loadLocalModule)
    );

    const [
        helmetModule,
        corsModule,
        rateLimiterModule,
        databaseModule,
        configModule,
        loggerModule,
        emailModule,
        errorModule,
        apiMiddlewareModule
    ] = loadedModules;

    database = getDefaultExport(databaseModule);
    config = getDefaultExport(configModule);
    logger = getDefaultExport(loggerModule);
    emailService = getDefaultExport(emailModule);

    const helmet = getDefaultExport(helmetModule);
    const cors = getDefaultExport(corsModule);
    const rateLimiter = getDefaultExport(rateLimiterModule);

    errorHandler = getExport(
        errorModule,
        'errorHandler'
    );

    notFoundHandler = getExport(
        errorModule,
        'notFoundHandler'
    );

    const requestIdTracker = getExport(
        apiMiddlewareModule,
        'requestIdTracker'
    );

    const requestLogger = getExport(
        apiMiddlewareModule,
        'requestLogger'
    );

    const responseFormatter = getExport(
        apiMiddlewareModule,
        'responseFormatter'
    );

    const sanitizeRequest = getExport(
        apiMiddlewareModule,
        'sanitizeRequest'
    );

    const apiVersion = getExport(
        apiMiddlewareModule,
        'apiVersion'
    );

    const requiredFunctions = {
        helmet,
        cors,
        requestIdTracker,
        requestLogger,
        responseFormatter,
        sanitizeRequest,
        errorHandler,
        notFoundHandler
    };

    for (const [name, value] of Object.entries(
        requiredFunctions
    )) {
        requireMiddleware(value, name);
    }

    if (typeof rateLimiter?.middleware !== 'function') {
        throw new TypeError(
            'rateLimiter must provide middleware()'
        );
    }

    if (typeof apiVersion !== 'function') {
        throw new TypeError(
            'apiVersion must be a function'
        );
    }

    if (
        typeof database?.connect !== 'function' ||
        typeof database?.disconnect !== 'function' ||
        typeof database?.getStatus !== 'function'
    ) {
        throw new TypeError(
            'PostgreSQL adapter must provide connect(), disconnect() and getStatus()'
        );
    }

    if (typeof emailService?.initialize !== 'function') {
        throw new TypeError(
            'Email service must provide initialize()'
        );
    }

    if (
        typeof logger?.info !== 'function' ||
        typeof logger?.warn !== 'function' ||
        typeof logger?.error !== 'function'
    ) {
        throw new TypeError(
            'Logger must provide info(), warn() and error()'
        );
    }

    return {
        helmet,
        cors,
        rateLimiter,
        requestIdTracker,
        requestLogger,
        responseFormatter,
        sanitizeRequest,
        apiVersion
    };
}

// ============================================================
// 7. CONFIGURATION VALIDATION
// ============================================================

function getPort() {
    const rawPort =
        config?.PORT ??
        process.env.PORT ??
        3000;

    const port = Number(rawPort);

    if (
        !Number.isInteger(port) ||
        port < 1 ||
        port > 65535
    ) {
        throw new Error(
            'Invalid PORT configuration'
        );
    }

    return port;
}

function getHost() {
    return normalizeEnvironment(
        config?.HOST ?? process.env.HOST,
        '0.0.0.0'
    );
}

function getTrustProxy() {
    const value =
        config?.TRUST_PROXY ??
        process.env.TRUST_PROXY ??
        false;

    if (
        typeof value === 'boolean' ||
        typeof value === 'number' ||
        typeof value === 'string'
    ) {
        return value;
    }

    throw new TypeError(
        'TRUST_PROXY must be a boolean, number or string'
    );
}

function validatePublishingConfiguration() {
    const publishingSecret =
        process.env.PUBLISHING_JWT_SECRET;

    const jwtSecret =
        process.env.JWT_SECRET;

    if (!publishingSecret && !jwtSecret) {
        logWarn(
            'Publishing JWT secret is not configured. Protected publishing operations may be unavailable.'
        );
    }

    if (
        publishingSecret &&
        jwtSecret &&
        publishingSecret !== jwtSecret
    ) {
        logWarn(
            'Publishing JWT secret differs from JWT_SECRET. Confirm that the publishing authentication middleware uses the correct signing secret.'
        );
    }
}

function validateDatabaseEnvironment() {
    if (
        IS_PRODUCTION &&
        !normalizeEnvironment(
            process.env.DATABASE_URL
        )
    ) {
        throw new Error(
            'DATABASE_URL is required in production'
        );
    }
}

// ============================================================
// 8. POSTGRESQL STATUS AND DIALECT VALIDATION
// ============================================================

function readDatabaseStatus() {
    try {
        const result = database?.getStatus?.();

        if (typeof result === 'string') {
            return {
                status: result,
                connected:
                    result.toLowerCase() === 'connected',
                dialect: database?.dialect || 'unknown'
            };
        }

        if (!isPlainObject(result)) {
            return {
                status: 'unknown',
                connected: false,
                dialect: database?.dialect || 'unknown'
            };
        }

        const status =
            typeof result.status === 'string'
                ? result.status
                : 'unknown';

        const dialect =
            typeof result.dialect === 'string'
                ? result.dialect
                : database?.dialect || 'unknown';

        const connected =
            typeof result.connected === 'boolean'
                ? result.connected
                : status.toLowerCase() === 'connected';

        return {
            status,
            connected,
            dialect
        };
    } catch {
        return {
            status: 'unavailable',
            connected: false,
            dialect: 'unknown'
        };
    }
}

function assertPostgreSQLAdapter() {
    const status = readDatabaseStatus();

    const dialect = String(
        status.dialect || ''
    ).toLowerCase();

    const acceptedDialects = new Set([
        'postgres',
        'postgresql',
        'pg'
    ]);

    if (!acceptedDialects.has(dialect)) {
        throw new Error(
            'Database adapter must explicitly identify its dialect as postgresql. Update config/database.js before starting this server.'
        );
    }
}

// ============================================================
// 9. REQUEST SECURITY AND MIDDLEWARE
// ============================================================

function configureMiddleware(modules) {
    if (middlewareConfigured) {
        throw new Error(
            'Application middleware has already been configured'
        );
    }

    app.set('trust proxy', getTrustProxy());

    // Security headers.
    app.use(
        requireMiddleware(
            modules.helmet,
            'helmet'
        )
    );

    // CORS policy is controlled by the security module.
    app.use(
        requireMiddleware(
            modules.cors,
            'cors'
        )
    );

    app.use(compression());

    // Request identification and structured logging.
    app.use(
        requireMiddleware(
            modules.requestIdTracker,
            'requestIdTracker'
        )
    );

    app.use(
        requireMiddleware(
            modules.requestLogger,
            'requestLogger'
        )
    );

    // API rate limiting.
    app.use(
        '/api',
        modules.rateLimiter.middleware()
    );

    // Request body limits.
    app.use(express.json({
        limit: JSON_BODY_LIMIT,
        strict: true,
        type: 'application/json'
    }));

    app.use(express.urlencoded({
        limit: URLENCODED_BODY_LIMIT,
        extended: true,
        parameterLimit: 500
    }));

    // Request sanitation.
    app.use(
        requireMiddleware(
            modules.sanitizeRequest,
            'sanitizeRequest'
        )
    );

    // API version metadata.
    app.use(
        requireMiddleware(
            modules.apiVersion('v1'),
            'apiVersion'
        )
    );

    // Prevent sensitive API responses from being cached.
    app.use(
        [
            '/api/auth',
            '/api/publishing/admin',
            '/api/payments',
            '/api/subscriptions',
            '/api/account',
            '/api/applications'
        ],
        (req, res, next) => {
            res.setHeader(
                'Cache-Control',
                'no-store, no-cache, must-revalidate, private'
            );

            res.setHeader(
                'Pragma',
                'no-cache'
            );

            res.setHeader(
                'Expires',
                '0'
            );

            next();
        }
    );

    middlewareConfigured = true;
}

// ============================================================
// 10. REQUIRED API ROUTES
// ============================================================

async function mountRequiredRoute(
    routePath,
    modulePath
) {
    const routeModule = await loadLocalModule(
        modulePath
    );

    const router = getDefaultExport(
        routeModule
    );

    requireRouter(router, modulePath);

    app.use(routePath, router);

    logInfo('Required API route mounted', {
        route: routePath,
        module: modulePath
    });
}

// ============================================================
// 11. OPTIONAL API ROUTES
// ============================================================

async function mountOptionalRoute(
    routePath,
    modulePath
) {
    try {
        const routeModule = await loadLocalModule(
            modulePath
        );

        const router = getDefaultExport(
            routeModule
        );

        requireRouter(router, modulePath);

        app.use(routePath, router);

        logInfo('Optional API route mounted', {
            route: routePath,
            module: modulePath
        });

        return true;
    } catch (error) {
        logWarn('Optional API route unavailable', {
            route: routePath,
            module: modulePath,
            error: safeErrorMessage(error)
        });

        return false;
    }
}

// ============================================================
// 12. PUBLISHING ROUTE REGISTRATION
// ============================================================

function mountPublishingRoutes() {
    const router = requireRouter(
        publishingRoutes,
        'modules/publishing/routes.js'
    );

    app.use(
        '/api/publishing',
        router
    );

    logInfo('Publishing API mounted', {
        route: '/api/publishing',
        capabilities: [
            'public-read',
            'authenticated-read',
            'authenticated-create',
            'authenticated-update',
            'publish',
            'unpublish',
            'archive',
            'revision-history',
            'audit-records'
        ]
    });
}

// ============================================================
// 13. STATIC FILE HELPERS
// ============================================================

function createStaticOptions() {
    return {
        maxAge: '1h',
        etag: true,
        fallthrough: true,
        index: false,
        dotfiles: 'deny',

        setHeaders(res, filePath) {
            const normalizedPath = filePath
                .split(path.sep)
                .join('/')
                .toLowerCase();

            if (filePath.endsWith('.html')) {
                res.setHeader(
                    'Cache-Control',
                    'no-cache'
                );
            }

            if (
                normalizedPath.includes('/private/') ||
                normalizedPath.includes('/admin/')
            ) {
                res.setHeader(
                    'Cache-Control',
                    'no-store'
                );
            }

            if (
                normalizedPath.includes('/official-documents/')
            ) {
                res.setHeader(
                    'Cache-Control',
                    'private, no-store'
                );
            }

            res.setHeader(
                'X-Content-Type-Options',
                'nosniff'
            );
        }
    };
}

function serveStatic(directory) {
    const absoluteDirectory = path.resolve(
        ROOT_DIR,
        directory
    );

    if (
        !isInsideDirectory(
            ROOT_DIR,
            absoluteDirectory
        )
    ) {
        throw new Error(
            `Invalid static directory: ${directory}`
        );
    }

    return express.static(
        absoluteDirectory,
        createStaticOptions()
    );
}

function sendHtmlFile(res, filename) {
    const absolutePath = path.resolve(
        ROOT_DIR,
        filename
    );

    if (
        !isInsideDirectory(
            ROOT_DIR,
            absolutePath
        )
    ) {
        return res.status(400).json({
            success: false,
            message: 'Invalid file path.'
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
                res.status(
                    error.statusCode || 404
                ).json({
                    success: false,
                    message: 'Page not found.'
                });
            }
        }
    );
}

// ============================================================
// 14. STATIC CONTENT AND FRONTEND ROUTES
// ============================================================

function configureStaticRoutes() {
    app.get('/', (req, res) => {
        return sendHtmlFile(
            res,
            'index.html'
        );
    });

    app.get('/index.html', (req, res) => {
        return sendHtmlFile(
            res,
            'index.html'
        );
    });

    // Public directory.
    app.use(
        serveStatic('public')
    );

    // Frontend resource directories.
    const staticDirectories = [
        ['/assets', 'assets'],
        ['/pages', 'pages'],
        ['/data', 'data'],
        ['/education', 'education'],
        ['/career', 'career'],
        ['/account', 'account'],
        ['/support', 'support'],
        ['/legal', 'legal'],
        ['/official-documents', 'official-documents']
    ];

    for (const [mountPath, directory] of staticDirectories) {
        app.use(
            mountPath,
            serveStatic(directory)
        );
    }

    // Explicit root-level HTML allowlist.
    const rootHtmlPages = new Set([
        'index.html',
        'notifications.html',
        'official-document.html',
        'offline.html'
    ]);

    app.get('/:page.html', (req, res) => {
        const filename = `${req.params.page}.html`;

        if (!rootHtmlPages.has(filename)) {
            return res.status(404).json({
                success: false,
                message: 'Page not found.'
            });
        }

        return sendHtmlFile(
            res,
            filename
        );
    });
}

// ============================================================
// 15. HEALTH AND READINESS ENDPOINTS
// ============================================================

function configureHealthRoutes() {
    // Liveness: confirms the process is running.
    app.get('/health/live', (req, res) => {
        return res.status(200).json({
            success: true,
            service: APP_NAME,
            version: APP_VERSION,
            status: 'alive',
            timestamp: new Date().toISOString(),
            uptimeSeconds: Math.floor(
                process.uptime()
            )
        });
    });

    // Readiness: confirms startup and PostgreSQL availability.
    app.get('/health/ready', (req, res) => {
        const db = readDatabaseStatus();

        const ready =
            startupCompleted &&
            databaseReady &&
            db.connected &&
            !shutdownStarted;

        return res.status(
            ready ? 200 : 503
        ).json({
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
            publishing: {
                mounted: true,
                databaseReady
            }
        });
    });

    // Backward-compatible health endpoint.
    app.get('/health', (req, res) => {
        const db = readDatabaseStatus();

        const ready =
            startupCompleted &&
            databaseReady &&
            db.connected &&
            !shutdownStarted;

        return res.status(
            ready ? 200 : 503
        ).json({
            success: ready,
            service: APP_NAME,
            version: APP_VERSION,
            status: ready ? 'ok' : 'degraded',
            timestamp: new Date().toISOString(),
            uptimeSeconds: Math.floor(
                process.uptime()
            ),
            environment: normalizeEnvironment(
                config?.NODE_ENV,
                process.env.NODE_ENV || 'development'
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

// ============================================================
// 16. ERROR HANDLING
// ============================================================

function configureErrorHandling() {
    // 404 handler must follow all application routes.
    app.use(
        requireMiddleware(
            notFoundHandler,
            'notFoundHandler'
        )
    );

    // Express error middleware must be last.
    app.use(
        requireMiddleware(
            errorHandler,
            'errorHandler'
        )
    );
}

// ============================================================
// 17. DATABASE INITIALIZATION
// ============================================================

async function initializeDatabase() {
    databaseReady = false;

    try {
        // The adapter must establish a PostgreSQL connection.
        await database.connect();

        const status = readDatabaseStatus();

        if (!status.connected) {
            throw new Error(
                'PostgreSQL connect() completed without a healthy connection status'
            );
        }

        const dialect = String(
            status.dialect || ''
        ).toLowerCase();

        if (
            !['postgres', 'postgresql', 'pg'].includes(dialect)
        ) {
            throw new Error(
                `Unsupported database dialect: ${status.dialect}`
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
            'Development server will start in limited mode. Database-backed APIs must handle database unavailability.'
        );

        return false;
    }
}

// ============================================================
// 18. EMAIL INITIALIZATION
// ============================================================

async function initializeEmail() {
    emailReady = false;

    try {
        await emailService.initialize();

        emailReady = true;

        logInfo('Email service initialized');

        return true;
    } catch (error) {
        emailReady = false;

        logWarn('Email service unavailable', {
            error: safeErrorMessage(error)
        });

        return false;
    }
}

// ============================================================
// 19. HTTP SERVER INITIALIZATION
// ============================================================

async function listen(port, host) {
    return new Promise((resolve, reject) => {
        const httpServer = app.listen(
            port,
            host
        );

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

        httpServer.once(
            'error',
            onError
        );

        httpServer.once(
            'listening',
            onListening
        );
    });
}

function configureServerTimeouts(httpServer) {
    httpServer.requestTimeout =
        SERVER_TIMEOUTS.requestTimeout;

    httpServer.headersTimeout =
        SERVER_TIMEOUTS.headersTimeout;

    httpServer.keepAliveTimeout =
        SERVER_TIMEOUTS.keepAliveTimeout;

    if ('maxRequestsPerSocket' in httpServer) {
        httpServer.maxRequestsPerSocket = 1000;
    }
}

// ============================================================
// 20. HTTP SERVER CLOSURE
// ============================================================

function closeHttpServer() {
    if (!server) {
        return Promise.resolve();
    }

    const currentServer = server;

    return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
            logWarn(
                'HTTP shutdown timeout reached; closing remaining connections'
            );

            if (
                typeof currentServer.closeAllConnections ===
                'function'
            ) {
                currentServer.closeAllConnections();
            }
        }, SHUTDOWN_TIMEOUT_MS);

        timeout.unref?.();

        currentServer.close((error) => {
            clearTimeout(timeout);

            if (error) {
                reject(error);
                return;
            }

            resolve();
        });

        if (
            typeof currentServer.closeIdleConnections ===
            'function'
        ) {
            currentServer.closeIdleConnections();
        }
    });
}

// ============================================================
// 21. GRACEFUL SHUTDOWN
// ============================================================

async function performShutdown(signal) {
    shutdownStarted = true;
    startupCompleted = false;

    logInfo('Graceful shutdown started', {
        signal
    });

    try {
        await closeHttpServer();

        server = null;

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

// ============================================================
// 22. APPLICATION ROUTE REGISTRATION
// ============================================================

async function configureRoutes() {
    if (routesConfigured) {
        throw new Error(
            'Application routes have already been configured'
        );
    }

    // Required API routes.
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

    // Optional API routes.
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

    mountPublishingRoutes();

    configureHealthRoutes();

    configureStaticRoutes();

    routesConfigured = true;
}

// ============================================================
// 23. APPLICATION STARTUP
// ============================================================

async function performStart() {
    if (server) {
        return server;
    }

    if (shutdownStarted) {
        throw new Error(
            'Server cannot start after shutdown has begun'
        );
    }

    try {
        logInfo(
            'MedOrbits server initialization started',
            {
                version: APP_VERSION,
                environment: process.env.NODE_ENV || 'development',
                startedAt: startupTime.toISOString()
            }
        );

        // A. Load required modules.
        const modules = await loadRequiredModules();

        // B. Validate configuration and database requirements.
        validatePublishingConfiguration();
        validateDatabaseEnvironment();

        const port = getPort();
        const host = getHost();

        // C. Validate that the adapter identifies PostgreSQL.
        assertPostgreSQLAdapter();

        // D. Configure security and request middleware.
        configureMiddleware(modules);

        // E. Register application routes.
        await configureRoutes();

        // F. Initialize PostgreSQL before accepting requests.
        await initializeDatabase();

        // G. Initialize email service.
        await initializeEmail();

        // H. Register error handlers last.
        configureErrorHandling();

        // I. Start HTTP server.
        server = await listen(
            port,
            host
        );

        configureServerTimeouts(server);

        startupCompleted = true;

        const address = server.address();

        logInfo(
            'MedOrbits server started successfully',
            {
                version: APP_VERSION,
                host,
                port:
                    typeof address === 'object' && address
                        ? address.port
                        : port,
                environment:
                    process.env.NODE_ENV || 'development',
                databaseReady,
                databaseDialect: readDatabaseStatus().dialect,
                emailReady,
                publishingMounted: true,
                publishingEnabled: databaseReady
            }
        );

        return server;
    } catch (error) {
        startupCompleted = false;

        logError('MedOrbits startup failed', {
            error: safeErrorMessage(error)
        });

        // Close any partially started HTTP server.
        try {
            if (server) {
                await closeHttpServer();
                server = null;
            }
        } catch (closeError) {
            logError('HTTP startup cleanup failed', {
                error: safeErrorMessage(closeError)
            });
        }

        // Release any partially initialized database connection.
        try {
            if (typeof database?.disconnect === 'function') {
                await database.disconnect();
            }

            databaseReady = false;
        } catch (disconnectError) {
            logError('Database startup cleanup failed', {
                error: safeErrorMessage(disconnectError)
            });
        }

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

    startPromise = performStart();

    return startPromise;
}

// ============================================================
// 24. PROCESS SIGNAL AND FATAL ERROR HANDLING
// ============================================================

function registerProcessHandlers() {
    if (processHandlersRegistered) {
        return;
    }

    processHandlersRegistered = true;

    process.once('SIGINT', () => {
        void shutdown('SIGINT').catch((error) => {
            console.error(
                '[FATAL] SIGINT shutdown failed:',
                safeErrorMessage(error)
            );

            process.exitCode = 1;
        });
    });

    process.once('SIGTERM', () => {
        void shutdown('SIGTERM').catch((error) => {
            console.error(
                '[FATAL] SIGTERM shutdown failed:',
                safeErrorMessage(error)
            );

            process.exitCode = 1;
        });
    });

    process.on('unhandledRejection', (reason) => {
        logError('Unhandled promise rejection', {
            error: safeErrorMessage(reason)
        });

        if (IS_PRODUCTION) {
            process.exitCode = 1;

            void shutdown(
                'UNHANDLED_REJECTION'
            ).finally(() => {
                process.exit(1);
            });
        }
    });

    process.on('uncaughtException', (error) => {
        logError('Uncaught exception', {
            error: safeErrorMessage(error)
        });

        process.exitCode = 1;

        void shutdown(
            'UNCAUGHT_EXCEPTION'
        ).finally(() => {
            process.exit(1);
        });
    });
}

// ============================================================
// 25. APPLICATION EXPORTS
// ============================================================

export {
    app,
    start,
    shutdown,
    readDatabaseStatus
};

export default app;

// ============================================================
// 26. DIRECT EXECUTION
// ============================================================

const isDirectExecution =
    process.argv[1] &&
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
