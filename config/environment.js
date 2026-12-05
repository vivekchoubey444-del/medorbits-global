// Environment Configuration

const dotenv = require('dotenv');
dotenv.config();

const config = {
    // Server
    PORT: process.env.PORT || 3000,
    NODE_ENV: process.env.NODE_ENV || 'development',
    API_URL: process.env.API_URL || 'http://localhost:3000',
    FRONTEND_URL: process.env.FRONTEND_URL || 'http://localhost:3000',

    // Database
    MONGODB_URI: process.env.MONGODB_URI || 'mongodb://localhost:27017/medorbits',

    // JWT
    JWT_SECRET: process.env.JWT_SECRET || 'your-secret-key-change-in-production',
    JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || 'your-refresh-secret-key',
    JWT_EXPIRY: process.env.JWT_EXPIRY || '24h',
    JWT_REFRESH_EXPIRY: process.env.JWT_REFRESH_EXPIRY || '7d',

    // Payment
    RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID,
    RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET,

    // Email
    SMTP_HOST: process.env.SMTP_HOST,
    SMTP_PORT: process.env.SMTP_PORT || 587,
    SMTP_USER: process.env.SMTP_USER,
    SMTP_PASSWORD: process.env.SMTP_PASSWORD,
    SMTP_FROM: process.env.SMTP_FROM || 'noreply@medorbits.com',

    // Security
    SALT_ROUNDS: process.env.SALT_ROUNDS || 10,
    CORS_ORIGIN: process.env.CORS_ORIGIN || '*',
    RATE_LIMIT_WINDOW_MS: process.env.RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000,
    RATE_LIMIT_MAX_REQUESTS: process.env.RATE_LIMIT_MAX_REQUESTS || 100,

    // Encryption
    ENCRYPTION_KEY: process.env.ENCRYPTION_KEY || 'default-key-change-in-production',

    // Logging
    LOG_LEVEL: process.env.LOG_LEVEL || 'info',

    // Features
    ENABLE_2FA: process.env.ENABLE_2FA !== 'false',
    ENABLE_EMAIL_VERIFICATION: process.env.ENABLE_EMAIL_VERIFICATION !== 'false',
    ENABLE_MAINTENANCE_MODE: process.env.ENABLE_MAINTENANCE_MODE === 'true'
};

// Validate required variables
const required = ['JWT_SECRET', 'MONGODB_URI'];
for (const variable of required) {
    if (!config[variable]) {
        console.warn(`⚠️ Warning: ${variable} not set, using default value`);
    }
}

module.exports = config;
