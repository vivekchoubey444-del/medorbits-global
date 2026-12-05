// MedOrbits Main Server File

require('dotenv').config();
const express = require('express');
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
app.use(rateLimiter.middleware());

// Body parser middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// API middleware
app.use(requestIdTracker);
app.use(requestLogger);
app.use(responseFormatter);
app.use(sanitizeRequest);
app.use(apiVersion('v1'));

// Static files
app.use(express.static(path.join(__dirname, 'public')));
app.use('/assets', express.static(path.join(__dirname, 'assets')));
app.use('/pages', express.static(path.join(__dirname, 'pages')));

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
app.use('/api/auth', require('./modules/auth/routes'));
app.use('/api/payments', require('./modules/payment/routes'));
app.use('/api/subscriptions', require('./modules/subscription/routes'));
app.use('/api/cart', require('./modules/cart/routes'));
app.use('/api/wishlist', require('./modules/wishlist/routes'));
app.use('/api/referral', require('./modules/referral/routes'));
app.use('/api/notifications', require('./modules/notifications/routes'));

// Frontend routes
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

app.get('/pages/:page', (req, res) => {
    const pageName = req.params.page.replace(/\.\./, '').replace(/\//g, '');
    const filePath = path.join(__dirname, 'pages', pageName + '.html');
    res.sendFile(filePath, (err) => {
        if (err) {
            res.status(404).json({ error: 'Page not found' });
        }
    });
});

// 404 handler
app.use(notFoundHandler);

// Error handling middleware (must be last)
app.use(errorHandler);

// Database connection and server start
async function start() {
    try {
        // Connect to database
        await database.connect();
        logger.info('Database connected');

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
        process.exit(1);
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
