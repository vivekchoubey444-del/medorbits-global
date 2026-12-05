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

// Static files
app.use(express.static(path.join(__dirname, 'public')));
app.use('/assets', express.static(path.join(__dirname, 'assets')));
app.use('/pages', express.static(path.join(__dirname, 'pages')));

// Request logging middleware
app.use((req, res, next) => {
    logger.info(`${req.method} ${req.path}`, { ip: req.ip });
    next();
});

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
app.use((req, res) => {
    res.status(404).json({ error: 'Not found' });
});

// Error handling middleware
app.use((err, req, res, next) => {
    logger.error('Error', { 
        message: err.message, 
        stack: err.stack,
        url: req.url
    });

    const statusCode = err.statusCode || 500;
    const message = err.message || 'Internal server error';

    res.status(statusCode).json({ 
        error: message,
        code: err.code || 'INTERNAL_ERROR'
    });
});

// Database connection and server start
async function start() {
    try {
        // Connect to database
        await database.connect();
        logger.info('Database connected');

        // Start server
        const PORT = config.PORT;
        app.listen(PORT, () => {
            logger.info(`Server running on port ${PORT}`, { 
                env: config.NODE_ENV,
                url: config.API_URL
            });
        });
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
