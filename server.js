
/**
 * ============================================================
 * MEDORBITS -- MAIN APPLICATION SERVER
 * File: /server.js
 * Version: 3.0.4
 *
 * Runtime:
 *   Node.js >= 22
 *   npm >= 10.8
 *   package.json: "type": "module"
 *
 * Start:
 *   node server.js
 *
 * Safety:
 *   - No automatic dependency installation.
 *   - No automatic database migrations.
 *   - No automatic deployment.
 *   - Required route failures stop startup.
 *   - Optional route failures are logged.
 *   - Graceful shutdown on SIGINT and SIGTERM.
 * ============================================================
 */

import 'dotenv/config';

import express from 'express';
import compression from 'compression';

import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import fs from 'node:fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ROOT_DIR = __dirname;

// ============================================================
// 1. APPLICATION INITIALIZATION
// ============================================================

const app = express();

app.disable('x-powered-by');

// ============================================================
// 2. LOCAL MODULE LOADER
// ============================================================

/**
 * Import a local JavaScript module.
 *
 * This loader supports ESM modules and normalizes default exports.
 * Local .js modules must follow the package.json module type.
 */
async function loadLocalModule(modulePath) {
    const absolutePath = path.resolve(ROOT_DIR, modulePath);

    if (!absolutePath.startsWith(`${ROOT_DIR}${path.sep}`)) {
        throw new Error(`Module path is outside the repository: ${modulePath}`);
    }

    if (!fs.existsSync(absolutePath)) {
        throw new Error(`Module does not exist: ${modulePath}`);
    }

    return import(pathToFileURL(absolutePath).href);
}

/**
 * Retrieve a named export or a property from the default export.
 */
function getExport(moduleNamespace, exportName) {
    if (
        moduleNamespace &&
        Object.prototype.hasOwnProperty.call(moduleNamespace, exportName)
    ) {
        return moduleNamespace[exportName];
    }

    const defaultExport = moduleNamespace?.default;

    if (
        defaultExport &&
        Object.prototype.hasOwnProperty.call(defaultExport, exportName)
    ) {
        return defaultExport[exportName];
    }

    return undefined;
}

/**
 * Resolve a module's primary export.
 */
function getDefaultExport(moduleNamespace) {
    if (moduleNamespace?.default !== undefined) {
        return moduleNamespace.default;
    }

    return moduleNamespace;
}

/**
 * Validate Express middleware.
 */
function requireMiddleware(value, name) {
    if (typeof value !== 'function') {
        throw new TypeError(`${name} must export an Express middleware function`);
    }

    return value;
}

// ============================================================
// 3. REQUIRED MODULES
// ============================================================

let database;
let config;
let logger;
let emailService;

let errorHandler;
let notFoundHandler;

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

    const modules = {
        helmet,
        cors,
        rateLimiter,
        requestIdTracker,
        requestLogger,
        responseFormatter,
        sanitizeRequest,
        errorHandler,
        notFoundHandler
    };

    for (const [name, value] of Object.entries(modules)) {
        if (typeof value !== 'function' && name !== 'rateLimiter') {
            throw new TypeError(`Required module export is invalid: ${name}`);
        }
    }

    if (typeof rateLimiter?.middleware !== 'function') {
        throw new TypeError(
            'rateLimiter must provide a middleware() function'
        );
    }

    if (typeof apiVersion !== 'function') {
        throw new TypeError('apiVersion must be a function');
    }

    if (typeof database?.connect !== 'function') {
        throw new TypeError('database.connect() is required');
    }

    if (typeof database?.disconnect !== 'function') {
        throw new TypeError('database.disconnect() is required');
    }

    if (typeof database?.getStatus !== 'function') {
        throw new TypeError('database.getStatus() is required');
    }

    if (typeof emailService?.initialize !== 'function') {
        throw new TypeError('emailService.initialize() is required');
    }

    if (typeof logger?.info !== 'function' ||
        typeof logger?.warn !== 'function' ||
        typeof logger?.error !== 'function') {
        throw new TypeError('Logger must provide info(), warn(), and error()');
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
// 4. CONFIGURATION VALIDATION
// ============================================================

function getPort() {
    const rawPort = config.PORT ?? process.env.PORT ?? 3000;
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
    return config.TRUST_PROXY ?? 1;
}

// ============================================================
// 5. STATIC FILE HELPERS
// ============================================================

const staticOptions = {
    maxAge: '1h',
    etag: true,
    fallthrough: true,

    setHeaders(res, filePath) {
        if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
        }
    }
};

function serveStatic(directory) {
    const absoluteDirectory = path.resolve(ROOT_DIR, directory);

    if (!absoluteDirectory.startsWith(`${ROOT_DIR}${path.sep}`)) {
        throw new Error(`Invalid static directory: ${directory}`);
    }

    return express.static(absoluteDirectory, staticOptions);
}

function sendHtmlFile(res, filename) {
    const absolutePath = path.resolve(ROOT_DIR, filename);

    if (!absolutePath.startsWith(`${ROOT_DIR}${path.sep}`)) {
        return res.status(400).json({
            error: 'Invalid file path'
        });
    }

    return res.sendFile(
        absolutePath,
        {
            headers: {
                'Cache-Control': 'no-cache'
            }
        },
        (error) => {
            if (error && !res.headersSent) {
                res.status(error.statusCode || 404).json({
                    error: 'Page not found'
                });
            }
        }
    );
}

// ============================================================
// 6. CORE MIDDLEWARE
// ============================================================

function configureMiddleware(modules) {
    app.set('trust proxy', getTrustProxy());

    app.use(requireMiddleware(modules.helmet, 'helmet'));
    app.use(requireMiddleware(modules.cors, 'cors'));

    app.use(compression());

    // API-only rate limiting.
    // Static assets are not throttled by the API limiter.
    app.use(
        '/api',
        modules.rateLimiter.middleware()
    );

    app.use(express.json({
        limit: '10mb',
        strict: true
    }));

    app.use(express.urlencoded({
        limit: '10mb',
        extended: true,
        parameterLimit: 1000
    }));

    app.use(requireMiddleware(
        modules.requestIdTracker,
        'requestIdTracker'
    ));

    app.use(requireMiddleware(
        modules.requestLogger,
        'requestLogger'
    ));

    app.use(requireMiddleware(
        modules.responseFormatter,
        'responseFormatter'
    ));

    app.use(requireMiddleware(
        modules.sanitizeRequest,
        'sanitizeRequest'
    ));

    app.use(
        requireMiddleware(
            modules.apiVersion('v1'),
            'apiVersion'
        )
    );
}

// ============================================================
// 7. REQUIRED API ROUTES
// ============================================================

async function mountRequiredRoute(routePath, modulePath) {
    const routeModule = await loadLocalModule(modulePath);
    const router = getDefaultExport(routeModule);

    if (typeof router !== 'function') {
        throw new TypeError(
            `Route module must export an Express router: ${modulePath}`
        );
    }

    app.use(routePath, router);

    logger.info('Required API route mounted', {
        route: routePath,
        module: modulePath
    });
}

// ============================================================
// 8. OPTIONAL API ROUTES
// ============================================================

async function mountOptionalRoute(routePath, modulePath) {
    try {
        const routeModule = await loadLocalModule(modulePath);
        const router = getDefaultExport(routeModule);

        if (typeof router !== 'function') {
            throw new TypeError(
                `Module does not provide a valid Express router: ${modulePath}`
            );
        }

        app.use(routePath, router);

        logger.info('Optional API route mounted', {
            route: routePath,
            module: modulePath
        });

        return true;
    } catch (error) {
        logger.warn('Optional API route unavailable', {
            route: routePath,
            module: modulePath,
            error: error.message
        });

        return false;
    }
}

// ============================================================
// 9. STATIC CONTENT AND FRONTEND ROUTES
// ============================================================

function configureStaticRoutes() {
    app.get('/', (req, res) => {
        sendHtmlFile(res, 'index.html');
    });

    app.get('/index.html', (req, res) => {
        sendHtmlFile(res, 'index.html');
    });

    app.use(serveStatic('public'));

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

    app.get('/pages/:page', (req, res) => {
        const pageName = req.params.page;

        // Restrict page names to a safe filename pattern.
        if (!/^[a-zA-Z0-9_-]{1,100}$/.test(pageName)) {
            return res.status(400).json({
                error: 'Invalid page name'
            });
        }

        const pagesDirectory = path.resolve(ROOT_DIR, 'pages');
        const filePath = path.resolve(
            pagesDirectory,
            `${pageName}.html`
        );

        if (!filePath.startsWith(`${pagesDirectory}${path.sep}`)) {
            return res.status(400).json({
                error: 'Invalid page path'
            });
        }

        if (!fs.existsSync(filePath)) {
            return res.status(404).json({
                error: 'Page not found'
            });
        }

        return res.sendFile(filePath, {
            headers: {
                'Cache-Control': 'no-cache'
            }
        });
    });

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
                error: 'Page not found'
            });
        }

        return sendHtmlFile(res, filename);
    });
}

// ============================================================
// 10. HEALTH CHECK
// ============================================================

function configureHealthRoute() {
    app.get('/health', (req, res) => {
        let databaseStatus = {
            status: 'unknown',
            connected: false
        };

        try {
            const result = database.getStatus();

            if (typeof result === 'string') {
                databaseStatus.status = result;
                databaseStatus.connected =
                    result.toLowerCase() === 'connected';
            } else if (result && typeof result === 'object') {
                databaseStatus.status =
                    typeof result.status === 'string'
                        ? result.status
                        : 'unknown';

                databaseStatus.connected =
                    typeof result.connected === 'boolean'
                        ? result.connected
                        : databaseStatus.status.toLowerCase() === 'connected';
            }
        } catch {
            databaseStatus.status = 'unavailable';
        }

        res.status(200).json({
            status: 'ok',
            timestamp: new Date().toISOString(),
            database: databaseStatus
        });
    });
}

// ============================================================
// 11. ERROR HANDLING
// ============================================================

function configureErrorHandling() {
    app.use(
        requireMiddleware(notFoundHandler, 'notFoundHandler')
    );

    app.use(
        requireMiddleware(errorHandler, 'errorHandler')
    );
}

// ============================================================
// 12. SERVER STATE
// ============================================================

let server = null;
let shutdownStarted = false;

function closeHttpServer() {
    if (!server) {
        return Promise.resolve();
    }

    return new Promise((resolve, reject) => {
        server.close((error) => {
            if (error) {
                reject(error);
            } else {
                resolve();
            }
        });

        if (typeof server.closeIdleConnections === 'function') {
            server.closeIdleConnections();
        }
    });
}

// ============================================================
// 13. GRACEFUL SHUTDOWN
// ============================================================

async function shutdown(signal) {
    if (shutdownStarted) {
        return;
    }

    shutdownStarted = true;

    logger.info('Graceful shutdown started', {
        signal
    });

    try {
        await closeHttpServer();

        logger.info('HTTP server closed');

    } catch (error) {
        logger.error('HTTP server shutdown error', {
            error: error.message
        });

        process.exitCode = 1;
    }

    try {
        await database.disconnect();

        logger.info('Database disconnected');

    } catch (error) {
        logger.error('Database shutdown error', {
            error: error.message
        });

        process.exitCode = 1;
    }

    logger.info('Graceful shutdown completed');
}

process.once('SIGINT', () => {
    void shutdown('SIGINT');
});

process.once('SIGTERM', () => {
    void shutdown('SIGTERM');
});

// ============================================================
// 14. APPLICATION STARTUP
// ============================================================

async function start() {
    try {
        logger?.info?.('MedOrbits server initialization started');

        const modules = await loadRequiredModules();

        configureMiddleware(modules);

        configureStaticRoutes();

        // Required routes: failure stops application startup.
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
            await mountOptionalRoute(routePath, modulePath);
        }

        configureHealthRoute();

        configureErrorHandling();

        // Database connection is allowed to fail in static/API mode.
        try {
            await database.connect();

            logger.info('Database connected');
        } catch (error) {
            logger.warn(
                'Database unavailable; continuing in limited mode',
                {
                    error: error.message
                }
            );
        }

        // Email is optional at startup.
        try {
            await emailService.initialize();

            logger.info('Email service initialized');
        } catch (error) {
            logger.warn('Email service unavailable', {
                error: error.message
            });
        }

        const PORT = getPort();

        await new Promise((resolve, reject) => {
            const httpServer = app.listen(PORT);

            httpServer.once('listening', () => {
                server = httpServer;
                resolve();
            });

            httpServer.once('error', reject);
        });

        logger.info('MedOrbits server started', {
            port: PORT,
            env: config.NODE_ENV || 'development',
            url: config.API_URL || `http://localhost:${PORT}`
        });

        return server;

    } catch (error) {
        logger?.error?.('MedOrbits startup failed', {
            error: error.message
        });

        try {
            await database?.disconnect?.();
        } catch (disconnectError) {
            logger?.error?.('Database cleanup failed', {
                error: disconnectError.message
            });
        }

        throw error;
    }
}

// ============================================================
// 15. EXPORTS AND DIRECT EXECUTION
// ============================================================

export { app, start, shutdown };

export default app;

// Start only when executed directly:
// node server.js
const isDirectExecution =
    process.argv[1] &&
    pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isDirectExecution) {
    start().catch((error) => {
        console.error('[FATAL] MedOrbits startup failed:', error.message);
        process.exitCode = 1;
    });
}
