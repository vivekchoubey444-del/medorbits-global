/**
 * ============================================================
 * MEDORBITS -- MAIN APPLICATION SERVER
 * File: /server.js
 * Version: 4.0.0
 *
 * Runtime:
 *   Node.js >= 22.13
 *   npm >= 10.8
 *   package.json: "type": "module"
 *
 * Start:
 *   node server.js
 *
 * Core capabilities:
 *   - Centralized Express application bootstrap
 *   - Secure local ESM module loading
 *   - Required and optional API route registration
 *   - MongoDB connection and readiness management
 *   - Protected content publishing API
 *   - Public published-content read endpoints
 *   - Authenticated publishing write operations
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
import fs from 'node:fs';
import { promises as fsPromises } from 'node:fs';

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
const APP_VERSION = '4.0.0';

const IS_PRODUCTION =
    (process.env.NODE_ENV || 'development').toLowerCase() === 'production';

const JSON_BODY_LIMIT = '2mb';
const URLENCODED_BODY_LIMIT = '1mb';

const SERVER_TIMEOUTS = Object.freeze({
    requestTimeout: 120000,
    headersTimeout: 30000,
    keepAliveTimeout: 5000
});

const app = express();

app.disable('x-powered-by');
app.disable('etag');

// ============================================================
// 2. SERVER STATE
// ============================================================

let database;
let config;
let logger;
let emailService;

let errorHandler;
let notFoundHandler;

let server = null;

let startupCompleted = false;
let databaseReady = false;
let emailReady = false;

let shutdownStarted = false;

const startupTime = new Date();

// ============================================================
// 3. GENERAL UTILITIES
// ============================================================

function isPlainObject(value) {
    return (
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value)
    );
}

function safeErrorMessage(error) {
    return error instanceof Error
        ? error.message
        : String(error);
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

function normalizeEnvironment(value, fallback = '') {
    return typeof value === 'string' && value.trim()
        ? value.trim()
        : fallback;
}

// ============================================================
// 4. SECURE LOCAL MODULE LOADER
// ============================================================

/**
 * Resolve and import a local ESM module.
 *
 * Prevents:
 * - Parent-directory traversal
 * - Absolute-path escapes
 * - Symlink escapes outside the repository
 */
async function loadLocalModule(modulePath) {
    if (
        typeof modulePath !== 'string' ||
        !modulePath.trim()
    ) {
        throw new TypeError('A valid local module path is required');
    }

    const candidate = path.resolve(ROOT_DIR, modulePath);

    if (!isInsideDirectory(ROOT_DIR, candidate)) {
        throw new Error(
            `Module path is outside the repository: ${modulePath}`
        );
    }

    let realPath;

    try {
        realPath = await fsPromises.realpath(candidate);
    } catch {
        throw new Error(
            `Module does not exist or cannot be resolved: ${modulePath}`
        );
    }

    const realRoot = await fsPromises.realpath(ROOT_DIR);

    if (!isInsideDirectory(realRoot, realPath)) {
        throw new Error(
            `Module resolves outside the repository: ${modulePath}`
        );
    }

    const stat = await fsPromises.stat(realPath);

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
    ] = await Promise.all([
        loadLocalModule('modules/security/helmet.js'),
        loadLocalModule('modules/security/cors.js'),
        loadLocalModule('modules/security/rateLimiter.js'),
        loadLocalModule('config/database.js'),
        loadLocalModule('config/environment.js'),
        loadLocalModule('config/logger.js'),
        loadLocalModule('modules/email/service.js'),
        loadLocalModule('modules/error/handler.js'),
        loadLocalModule('modules/middleware/api.js')
    ]);

    database = getDefaultExport(databaseModule);
    config = getDefaultExport(configModule);
    logger = getDefaultExport(loggerModule);
    emailService = getDefaultExport(emailModule);

    const helmet = getDefaultExport(helmetModule);
    const cors = getDefaultExport(corsModule);
    const rateLimiter = getDefaultExport(rateLimiterModule);

    errorHandler = getExport(errorModule, 'errorHandler');
    notFoundHandler = getExport(errorModule, 'notFoundHandler');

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

    for (const [name, value] of Object.entries(requiredFunctions)) {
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
            'Database must provide connect(), disconnect() and getStatus()'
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
        throw new Error('Invalid PORT configuration');
    }

    return port;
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
    if (!process.env.JWT_SECRET &&
        !process.env.PUBLISHING_JWT_SECRET) {
        logWarn(
            'Publishing JWT secret is not configured. Publishing administration requests will be unavailable.'
        );
    }

    if (
        process.env.PUBLISHING_JWT_SECRET &&
        process.env.JWT_SECRET &&
        process.env.PUBLISHING_JWT_SECRET !== process.env.JWT_SECRET
    ) {
        logWarn(
            'Publishing JWT secret differs from JWT_SECRET. Verify the login token signing configuration.'
        );
    }
}

// ============================================================
// 8. REQUEST SECURITY
// ============================================================

function configureMiddleware(modules) {
    app.set('trust proxy', getTrustProxy());

    // Security headers.
    app.use(
        requireMiddleware(modules.helmet, 'helmet')
    );

    // CORS policy is defined by the existing security module.
    app.use(
        requireMiddleware(modules.cors, 'cors')
    );

    app.use(compression());

    // Request identification and logging.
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

    // API request throttling.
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

    // Existing request sanitation.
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

    // Deny caching for administrative and authentication APIs.
    app.use('/api/auth', (req, res, next) => {
        res.setHeader('Cache-Control', 'no-store');
        next();
    });

    app.use('/api/publishing/admin', (req, res, next) => {
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Pragma', 'no-cache');
        next();
    });
}

// ============================================================
// 9. REQUIRED API ROUTES
// ============================================================

async function mountRequiredRoute(routePath, modulePath) {
    const routeModule = await loadLocalModule(modulePath);
    const router = getDefaultExport(routeModule);

    requireRouter(router, modulePath);

    app.use(routePath, router);

    logInfo('Required API route mounted', {
        route: routePath,
        module: modulePath
    });
}

// ============================================================
// 10. OPTIONAL API ROUTES
// ============================================================

async function mountOptionalRoute(routePath, modulePath) {
    try {
        const routeModule = await loadLocalModule(modulePath);
        const router = getDefaultExport(routeModule);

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
// 11. PUBLISHING ROUTE REGISTRATION
// ============================================================

function mountPublishingRoutes() {
    const router = requireRouter(
        publishingRoutes,
        'modules/publishing/routes.js'
    );

    app.use('/api/publishing', router);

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
// 12. STATIC FILE HELPERS
// ============================================================

const staticOptions = {
    maxAge: '1h',
    etag: true,
    fallthrough: true,
    index: false,
    dotfiles: 'deny',

    setHeaders(res, filePath) {
        if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
        }

        if (
            filePath.endsWith('.json') &&
            (
                filePath.includes(`${path.sep}private${path.sep}`) ||
                filePath.includes(`${path.sep}admin${path.sep}`)
            )
        ) {
            res.setHeader('Cache-Control', 'no-store');
        }

        res.setHeader('X-Content-Type-Options', 'nosniff');
    }
};

function serveStatic(directory) {
    const absoluteDirectory = path.resolve(
        ROOT_DIR,
        directory
    );

    if (!isInsideDirectory(ROOT_DIR, absoluteDirectory)) {
        throw new Error(
            `Invalid static directory: ${directory}`
        );
    }

    return express.static(
        absoluteDirectory,
        staticOptions
    );
}

function sendHtmlFile(res, filename) {
    const absolutePath = path.resolve(
        ROOT_DIR,
        filename
    );

    if (!isInsideDirectory(ROOT_DIR, absolutePath)) {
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
                res.status(error.statusCode || 404).json({
                    success: false,
                    message: 'Page not found.'
                });
            }
        }
    );
}

// ============================================================
// 13. STATIC CONTENT AND FRONTEND ROUTES
// ============================================================

function configureStaticRoutes() {
    app.get('/', (req, res) => {
        sendHtmlFile(res, 'index.html');
    });

    app.get('/index.html', (req, res) => {
        sendHtmlFile(res, 'index.html');
    });

    // Public root directory.
    app.use(serveStatic('public'));

    // Frontend resource directories.
    app.use('/assets', serveStatic('assets'));
    app.use('/pages', serveStatic('pages'));
    app.use('/data', serveStatic('data'));

    app.use('/education', serveStatic('education'));
    app.use('/career', serveStatic('career'));
    app.use('/account', serveStatic('account'));
    app.use('/support', serveStatic('support'));
    app.use('/legal', serveStatic('legal'));

    app.use(
        '/official-documents',
        serveStatic('official-documents')
    );

    // Explicit root HTML page allowlist.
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

        return sendHtmlFile(res, filename);
    });
}

// ============================================================
// 14. DATABASE STATUS
// ============================================================

function readDatabaseStatus() {
    try {
        const result = database.getStatus();

        if (typeof result === 'string') {
            const connected =
                result.toLowerCase() === 'connected';

            return {
                status: result,
                connected
            };
        }

        if (isPlainObject(result)) {
            const status =
                typeof result.status === 'string'
                    ? result.status
                    : 'unknown';

            const connected =
                typeof result.connected === 'boolean'
                    ? result.connected
                    : status.toLowerCase() === 'connected';

            return {
                status,
                connected
            };
        }

        return {
            status: 'unknown',
            connected: false
        };
    } catch {
        return {
            status: 'unavailable',
            connected: false
        };
    }
}

// ============================================================
// 15. HEALTH AND READINESS ENDPOINTS
// ============================================================

function configureHealthRoutes() {
    // Liveness: process is running.
    app.get('/health/live', (req, res) => {
        return res.status(200).json({
            success: true,
            service: APP_NAME,
            version: APP_VERSION,
            status: 'alive',
            timestamp: new Date().toISOString(),
            uptimeSeconds: Math.floor(process.uptime())
        });
    });

    // Readiness: server and database are ready.
    app.get('/health/ready', (req, res) => {
        const db = readDatabaseStatus();

        const ready =
            startupCompleted &&
            databaseReady &&
            db.connected &&
            !shutdownStarted;

        return res.status(ready ? 200 : 503).json({
            success: ready,
            service: APP_NAME,
            version: APP_VERSION,
            status: ready ? 'ready' : 'not-ready',
            timestamp: new Date().toISOString(),
            database: db,
            publishing: {
                mounted: true,
                databaseReady: databaseReady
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

        return res.status(ready ? 200 : 503).json({
            success: ready,
            service: APP_NAME,
            version: APP_VERSION,
            status: ready ? 'ok' : 'degraded',
            timestamp: new Date().toISOString(),
            uptimeSeconds: Math.floor(process.uptime()),
            environment: normalizeEnvironment(
                config?.NODE_ENV,
                process.env.NODE_ENV || 'development'
            ),
            database: db,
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
    // 404 handler must be last among application routes.
    app.use(
        requireMiddleware(
            notFoundHandler,
            'notFoundHandler'
        )
    );

    // Express error middleware must be the final middleware.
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
    try {
        await database.connect();

        const status = readDatabaseStatus();

        if (!status.connected) {
            throw new Error(
                'Database connect() completed without a connected status'
            );
        }

        databaseReady = true;

        logInfo('Database connection established', {
            status: status.status
        });

        return true;
    } catch (error) {
        databaseReady = false;

        logError('Database initialization failed', {
            error: safeErrorMessage(error)
        });

        if (IS_PRODUCTION) {
            throw new Error(
                'Production startup requires a healthy database connection',
                { cause: error }
            );
        }

        logWarn(
            'Development server will start in limited mode. Database-backed APIs will remain unavailable.'
        );

        return false;
    }
}

// ============================================================
// 18. EMAIL INITIALIZATION
// ============================================================

async function initializeEmail() {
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

async function listen(port) {
    return new Promise((resolve, reject) => {
        const httpServer = app.listen(port);

        const onError = (error) => {
            httpServer.removeListener('listening', onListening);
            reject(error);
        };

        const onListening = () => {
            httpServer.removeListener('error', onError);
            resolve(httpServer);
        };

        httpServer.once('error', onError);
        httpServer.once('listening', onListening);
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
// 20. GRACEFUL HTTP SHUTDOWN
// ============================================================

function closeHttpServer() {
    if (!server) {
        return Promise.resolve();
    }

    const currentServer = server;

    return new Promise((resolve, reject) => {
        currentServer.close((error) => {
            if (error) {
                reject(error);
            } else {
                resolve();
            }
        });

        if (
            typeof currentServer.closeIdleConnections === 'function'
        ) {
            currentServer.closeIdleConnections();
        }
    });
}

// ============================================================
// 21. GRACEFUL SHUTDOWN
// ============================================================

async function shutdown(signal = 'MANUAL') {
    if (shutdownStarted) {
        return;
    }

    shutdownStarted = true;
    startupCompleted = false;

    logInfo('Graceful shutdown started', {
        signal
    });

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
        await database?.disconnect?.();

        databaseReady = false;

        logInfo('Database disconnected');
    } catch (error) {
        logError('Database shutdown failed', {
            error: safeErrorMessage(error)
        });

        process.exitCode = 1;
    }

    logInfo('Graceful shutdown completed');
}

// ============================================================
// 22. APPLICATION STARTUP
// ============================================================

async function start() {
    if (server) {
        return server;
    }

    if (shutdownStarted) {
        throw new Error(
            'Server cannot start after shutdown has begun'
        );
    }

    try {
        logInfo('MedOrbits server initialization started', {
            version: APP_VERSION,
            environment: process.env.NODE_ENV || 'development'
        });

        // A. Load and validate core modules.
        const modules = await loadRequiredModules();

        // B. Validate configuration.
        validatePublishingConfiguration();

        const PORT = getPort();

        // C. Configure middleware.
        configureMiddleware(modules);

        // D. Register required API routes.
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

        // E. Register optional API routes.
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

        // F. Register the publishing API.
        mountPublishingRoutes();

        // G. Register frontend/static routes.
        configureStaticRoutes();

        // H. Register health endpoints.
        configureHealthRoutes();

        // I. Initialize database before accepting requests.
        await initializeDatabase();

        // J. Initialize email service.
        await initializeEmail();

        // K. Register error handlers last.
        configureErrorHandling();

        // L. Start HTTP server.
        server = await listen(PORT);

        configureServerTimeouts(server);

        startupCompleted = true;

        logInfo('MedOrbits server started successfully', {
            version: APP_VERSION,
            port: PORT,
            environment: process.env.NODE_ENV || 'development',
            url: config?.API_URL || `http://localhost:${PORT}`,
            databaseReady,
            emailReady,
            publishingEnabled: databaseReady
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
                server = null;
            }
        } catch (closeError) {
            logError('HTTP cleanup failed', {
                error: safeErrorMessage(closeError)
            });
        }

        try {
            await database?.disconnect?.();
            databaseReady = false;
        } catch (disconnectError) {
            logError('Database cleanup failed', {
                error: safeErrorMessage(disconnectError)
            });
        }

        throw error;
    }
}

// ============================================================
// 23. PROCESS SIGNAL HANDLING
// ============================================================

function registerProcessHandlers() {
    process.once('SIGINT', () => {
        void shutdown('SIGINT');
    });

    process.once('SIGTERM', () => {
        void shutdown('SIGTERM');
    });

    process.on('unhandledRejection', (reason) => {
        logError('Unhandled promise rejection', {
            error: safeErrorMessage(reason)
        });

        if (IS_PRODUCTION) {
            process.exitCode = 1;
            void shutdown('UNHANDLED_REJECTION');
        }
    });

    process.on('uncaughtException', (error) => {
        logError('Uncaught exception', {
            error: safeErrorMessage(error)
        });

        process.exitCode = 1;
        void shutdown('UNCAUGHT_EXCEPTION');
    });
}

// ============================================================
// 24. APPLICATION EXPORTS
// ============================================================

export {
    app,
    start,
    shutdown,
    readDatabaseStatus
};

export default app;

// ============================================================
// 25. DIRECT EXECUTION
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
