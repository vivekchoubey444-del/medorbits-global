// MedOrbits Main Server File

require('dotenv').config();
const express = require('express');
const compression = require('compression');
const path = require('path');
const helmet = require('./modules/security/helmet');
const cors = require('./modules/security/cors');
const rateLimiter = require('./modules/security/rateLimiter');
const database = require('./config/database');
const config = require('./config/environment');
const logger = require('./config/logger');
const emailService = require('./modules/email/service');
const { 
  errorHandler, 
  asyncHandler, 
  notFoundHandler 
} = require('./modules/error/handler');
const {
  requestLogger,
  responseFormatter,
  sanitizeRequest,
  requestIdTracker,
  apiVersion,
} = require('./modules/middleware/api');

// Initialize Express app
const app = express();

// Trust proxy
app.set('trust proxy', 1);

// Security middleware
app.use(helmet);
app.use(cors);
app.use(compression());

// Rate limit API calls only. Pages, styles, scripts and images are not
// throttled: one page view fetches dozens of files and must never be blocked.
app.use('/api', rateLimiter.middleware());

// Body parser middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// API middleware
app.use(requestIdTracker);
app.use(requestLogger);
app.use(responseFormatter);
app.use(sanitizeRequest);
app.use(apiVersion('v1'));

// Static files. HTML is always revalidated so updates appear immediately;
// styles, scripts, images and documents are cached for an hour and
// revalidated cheaply with ETags afterwards.
const staticOptions = {
    maxAge: '1h',
    etag: true,
    setHeaders(res, filePath) {
        if (filePath.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache');
    }
};
const serveStatic = (directory) => express.static(path.join(__dirname, directory), staticOptions);

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'), { headers: { 'Cache-Control': 'no-cache' } });
});
app.get('/index.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'), { headers: { 'Cache-Control': 'no-cache' } });
});

app.use(serveStatic('public'));
app.use('/assets', serveStatic('assets'));
app.use('/pages', serveStatic('pages'));
app.use('/data', serveStatic('data'));
app.use('/api', require('./routes/chat'));
app.use('/api', require('./routes/documents'));
app.use('/education', serveStatic('education'));
app.use('/career', serveStatic('career'));
app.use('/account', serveStatic('account'));
app.use('/support', serveStatic('support'));
app.use('/legal', serveStatic('legal'));
app.use('/official-documents', serveStatic('official-documents'));
app.use('/api', require('./routes/enquiry'));

// Health check endpoint
app.get('/health', (req, res) => {
    const dbStatus = database.getStatus();
    res.json({
        status: 'ok',
        timestamp: new Date().toISOString(),
        database: dbStatus
    });
});

// API Routes
function mountOptionalRoute(routePath, modulePath) {
    try {
        app.use(routePath, require(modulePath));
    } catch (error) {
        logger.warn(`Optional API route unavailable: ${routePath}`, {
            error: error.message
        });
    }
}

mountOptionalRoute('/api/auth', './modules/auth/routes');
mountOptionalRoute('/api/payments', './modules/payment/routes');
mountOptionalRoute('/api/subscriptions', './modules/subscription/routes');
mountOptionalRoute('/api/cart', './modules/cart/routes');
mountOptionalRoute('/api/wishlist', './modules/wishlist/routes');
mountOptionalRoute('/api/referral', './modules/referral/routes');
mountOptionalRoute('/api/notifications', './modules/notifications/routes');

// Frontend routes
app.get('/pages/:page', (req, res) => {
    const pageName = req.params.page.replace(/\.\./, '').replace(/\//g, '');
    const filePath = path.join(__dirname, 'pages', pageName + '.html');
    res.sendFile(filePath, (err) => {
        if (err) {
            res.status(404).json({ error: 'Page not found' });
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
    const pageName = `${req.params.page}.html`;
    if (!rootHtmlPages.has(pageName)) {
        return res.status(404).json({ error: 'Page not found' });
    }
    res.sendFile(path.join(__dirname, pageName));
});

// 404 handler
app.use(notFoundHandler);

// Error handling middleware (must be last)
app.use(errorHandler);

// Database connection and server start
async function start() {
    try {
        // Database and external services are optional in static deployment mode.
        try {
            await database.connect();
            logger.info('Database connected');
        } catch (databaseError) {
            logger.warn('Database unavailable; continuing in static/API mode', {
                error: databaseError.message
            });
        }

        // Initialize email service
        await emailService.initialize();

        // Start server
        const PORT = config.PORT;
        const server = app.listen(PORT, () => {
            logger.info(`Server running on port ${PORT}`, { 
                env: config.NODE_ENV,
                url: config.API_URL
            });
        });

        // Store server instance for graceful shutdown
        global.server = server;
    } catch (error) {
        logger.error('Failed to start server', { error: error.message });
        throw error;
    }
}

// Graceful shutdown
process.on('SIGINT', async () => {
    logger.info('Shutting down gracefully...');
    await database.disconnect();
    process.exit(0);
});

process.on('SIGTERM', async () => {
    logger.info('Shutting down gracefully...');
    await database.disconnect();
    process.exit(0);
});

start();

module.exports = app;
