/**
 * Email Service Configuration
 * Secure email configuration with nodemailer
 */

const nodemailer = require('nodemailer');
const logger = require('../../config/logger');

class EmailConfig {
  constructor() {
    this.transporter = null;
    this.initialize();
  }

  initialize() {
    try {
      const config = {
        host: process.env.SMTP_HOST || 'smtp.gmail.com',
        port: parseInt(process.env.SMTP_PORT || '587'),
        secure: process.env.SMTP_SECURE === 'true',
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASSWORD,
        },
        from: {
          name: 'MedOrbits',
          address: process.env.EMAIL_FROM || 'noreply@medorbits.com',
        },
      };

      this.transporter = nodemailer.createTransport(config);
      logger.info('Email service initialized');
    } catch (error) {
      logger.error('Email config initialization failed', { error: error.message });
      throw error;
    }
  }

  getTransporter() {
    return this.transporter;
  }

  async verifyConnection() {
    try {
      await this.transporter.verify();
      logger.info('Email service connection verified');
      return true;
    } catch (error) {
      logger.error('Email service verification failed', { error: error.message });
      return false;
    }
  }
}

module.exports = new EmailConfig();
