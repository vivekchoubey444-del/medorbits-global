'use strict';
const nodemailer = require('nodemailer');
let transport;
function getTransport() {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASSWORD || !process.env.EMAIL_FROM) {
    const error = new Error('Email delivery is not configured.'); error.statusCode=503; error.code='EMAIL_NOT_CONFIGURED'; throw error;
  }
  if (!transport) transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000
  });
  return transport;
}
async function sendVerificationEmail({ to, name, verificationUrl }) {
  return getTransport().sendMail({
    from: process.env.EMAIL_FROM,
    to,
    subject: 'Verify your MedOrbits account',
    text: `Hello ${name},\n\nVerify your MedOrbits account using this link:\n${verificationUrl}\n\nIf you did not create this account, ignore this message.`,
    html: `<p>Hello ${escapeHtml(name)},</p><p>Verify your MedOrbits account:</p><p><a href="${escapeHtml(verificationUrl)}">Verify email address</a></p><p>If you did not create this account, ignore this message.</p>`
  });
}

async function sendPasswordResetEmail({ to, name, resetUrl }) {
  return getTransport().sendMail({
    from: process.env.EMAIL_FROM,
    to,
    subject: 'Reset your MedOrbits password',
    text: `Hello ${name},\n\nUse this one-time link to reset your MedOrbits password (valid for 20 minutes):\n${resetUrl}\n\nIf you did not request this, ignore this message.`,
    html: `<p>Hello ${escapeHtml(name)},</p><p>Use this one-time link to reset your MedOrbits password. It expires in 20 minutes.</p><p><a href="${escapeHtml(resetUrl)}">Reset password</a></p><p>If you did not request this, ignore this message.</p>`
  });
}
function escapeHtml(value) { return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
module.exports = { sendVerificationEmail, sendPasswordResetEmail };
