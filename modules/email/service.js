/**
 * Email Service
 * Handle all email operations securely
 */

const nodemailer = require('nodemailer');
const logger = require('../../config/logger');

class EmailService {
  constructor() {
    this.transporter = null;
    this.templates = {
      welcome: 'welcome',
      verification: 'verify-email',
      passwordReset: 'reset-password',
      paymentConfirm: 'payment-confirmation',
      subscriptionAlert: 'subscription-alert',
    };
  }

  async initialize() {
    try {
      this.transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST || 'localhost',
        port: parseInt(process.env.SMTP_PORT || '587'),
        secure: process.env.SMTP_SECURE === 'true',
        auth: process.env.SMTP_USER ? {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASSWORD,
        } : null,
      });

      if (this.transporter) {
        await this.transporter.verify();
        logger.info('Email service initialized successfully');
      }
    } catch (error) {
      logger.warn('Email service initialization warning', { error: error.message });
    }
  }

  async sendEmail(to, subject, htmlContent, textContent) {
    if (!this.transporter) {
      logger.warn('Email not sent: service not initialized', { to, subject });
      return { success: false, message: 'Email service unavailable' };
    }

    try {
      const mailOptions = {
        from: process.env.EMAIL_FROM || 'noreply@medorbits.com',
        to,
        subject,
        html: htmlContent,
        text: textContent,
        priority: 'high',
      };

      const info = await this.transporter.sendMail(mailOptions);
      logger.info('Email sent successfully', { messageId: info.messageId, to });
      return { success: true, messageId: info.messageId };
    } catch (error) {
      logger.error('Email sending failed', { error: error.message, to });
      return { success: false, error: error.message };
    }
  }

  async sendWelcomeEmail(user) {
    const { email, firstName } = user;
    const subject = 'Welcome to MedOrbits!';
    const html = `
      <h1>Welcome to MedOrbits, ${firstName || 'User'}!</h1>
      <p>We're excited to have you on board.</p>
      <p>Start exploring medical education opportunities today!</p>
      <a href="${process.env.APP_URL || 'https://medorbits.com'}/dashboard" style="display:inline-block; padding:10px 20px; background-color:#007bff; color:white; text-decoration:none; border-radius:5px;">
        Go to Dashboard
      </a>
    `;
    const text = `Welcome to MedOrbits! Start exploring at ${process.env.APP_URL || 'https://medorbits.com'}/dashboard`;
    
    return this.sendEmail(email, subject, html, text);
  }

  async sendVerificationEmail(user, verificationCode) {
    const { email, firstName } = user;
    const subject = 'Verify Your Email - MedOrbits';
    const verificationLink = `${process.env.APP_URL || 'https://medorbits.com'}/verify?code=${verificationCode}`;
    
    const html = `
      <h2>Email Verification</h2>
      <p>Hi ${firstName || 'User'},</p>
      <p>Please verify your email to complete your registration:</p>
      <a href="${verificationLink}" style="display:inline-block; padding:10px 20px; background-color:#28a745; color:white; text-decoration:none; border-radius:5px;">
        Verify Email
      </a>
      <p>Or use this code: <code>${verificationCode}</code></p>
    `;
    const text = `Verify your email: ${verificationLink}`;
    
    return this.sendEmail(email, subject, html, text);
  }

  async sendPasswordResetEmail(user, resetToken) {
    const { email, firstName } = user;
    const subject = 'Reset Your Password - MedOrbits';
    const resetLink = `${process.env.APP_URL || 'https://medorbits.com'}/reset-password?token=${resetToken}`;
    
    const html = `
      <h2>Password Reset Request</h2>
      <p>Hi ${firstName || 'User'},</p>
      <p>Click the link below to reset your password:</p>
      <a href="${resetLink}" style="display:inline-block; padding:10px 20px; background-color:#ff9800; color:white; text-decoration:none; border-radius:5px;">
        Reset Password
      </a>
      <p>Link expires in 1 hour. If you didn't request this, ignore this email.</p>
    `;
    const text = `Reset your password: ${resetLink}`;
    
    return this.sendEmail(email, subject, html, text);
  }

  async sendPaymentConfirmationEmail(user, paymentDetails) {
    const { email, firstName } = user;
    const { amount, planName, transactionId } = paymentDetails;
    const subject = 'Payment Confirmation - MedOrbits';
    
    const html = `
      <h2>Payment Confirmed</h2>
      <p>Hi ${firstName || 'User'},</p>
      <p>Your payment has been successfully processed:</p>
      <ul>
        <li>Plan: ${planName}</li>
        <li>Amount: ₹${amount}</li>
        <li>Transaction ID: ${transactionId}</li>
      </ul>
      <a href="${process.env.APP_URL || 'https://medorbits.com'}/dashboard" style="display:inline-block; padding:10px 20px; background-color:#007bff; color:white; text-decoration:none; border-radius:5px;">
        View Your Subscription
      </a>
    `;
    const text = `Payment confirmed for ${planName}: ₹${amount}`;
    
    return this.sendEmail(email, subject, html, text);
  }

  async sendSubscriptionAlertEmail(user, alertType, details) {
    const { email, firstName } = user;
    let subject, html, text;
    
    if (alertType === 'expiring') {
      subject = 'Your Subscription is Expiring Soon - MedOrbits';
      html = `
        <h2>Subscription Expiring Soon</h2>
        <p>Hi ${firstName || 'User'},</p>
        <p>Your subscription expires on ${details.expiryDate}</p>
        <a href="${process.env.APP_URL || 'https://medorbits.com'}/renew" style="display:inline-block; padding:10px 20px; background-color:#ff9800; color:white; text-decoration:none; border-radius:5px;">
          Renew Subscription
        </a>
      `;
      text = `Your subscription expires on ${details.expiryDate}`;
    } else if (alertType === 'renewed') {
      subject = 'Subscription Renewed - MedOrbits';
      html = `
        <h2>Subscription Renewed</h2>
        <p>Hi ${firstName || 'User'},</p>
        <p>Your subscription has been successfully renewed until ${details.newExpiryDate}</p>
        <a href="${process.env.APP_URL || 'https://medorbits.com'}/dashboard" style="display:inline-block; padding:10px 20px; background-color:#28a745; color:white; text-decoration:none; border-radius:5px;">
          View Details
        </a>
      `;
      text = `Subscription renewed until ${details.newExpiryDate}`;
    } else {
      return { success: false, message: 'Unknown alert type' };
    }
    
    return this.sendEmail(email, subject, html, text);
  }
}

module.exports = new EmailService();
