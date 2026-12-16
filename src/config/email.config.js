/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /src/config/email.config.js
 * Version: 3.2.2
 *
 * PURPOSE
 *   - Centralized email and notification configuration.
 *   - Frontend email validation.
 *   - Email API endpoint contracts.
 *   - Transactional email template identifiers.
 *   - Notification preferences and request limits.
 *
 * SECURITY
 *   - No SMTP credentials or provider API keys.
 *   - No direct SMTP connections from the browser.
 *   - All email delivery must be handled by the backend.
 * =============================================================================
 */

import { API_ENDPOINTS, getApiUrl } from './api.config.js';

/* ---------------------------------------------------------------------------
 * Email identity
 * ------------------------------------------------------------------------- */

export const EMAIL_IDENTITY = Object.freeze({
  name: 'MedOrbits Global',
  version: '3.2.2',
  service: 'Transactional Email and Notifications',
  deliveryMode: 'backend-api',
  directSMTPAccess: false,
});

/* ---------------------------------------------------------------------------
 * Email provider configuration
 * ------------------------------------------------------------------------- */

export const EMAIL_PROVIDER = Object.freeze({
  type: 'backend-managed',
  deliveryEnabled: true,

  providers: Object.freeze({
    smtp: 'backend',
    sendgrid: 'backend',
    ses: 'backend',
    mailgun: 'backend',
    resend: 'backend',
  }),

  credentialsLocation: 'server-environment',
  exposeCredentialsToFrontend: false,
});

/* ---------------------------------------------------------------------------
 * Email API configuration
 * ------------------------------------------------------------------------- */

const EMAIL_API_BASE = '/email';

export const EMAIL_ENDPOINTS = Object.freeze({
  base: EMAIL_API_BASE,

  send: `${EMAIL_API_BASE}/send`,
  verify: `${EMAIL_API_BASE}/verify`,
  resendVerification: `${EMAIL_API_BASE}/verification/resend`,

  passwordReset: `${EMAIL_API_BASE}/password/reset`,
  passwordResetConfirmation: `${EMAIL_API_BASE}/password/reset/confirm`,

  admissionEnquiry: `${EMAIL_API_BASE}/admission-enquiry`,
  applicationConfirmation: `${EMAIL_API_BASE}/application/confirmation`,

  documentNotification: `${EMAIL_API_BASE}/document/notification`,
  paymentConfirmation: `${EMAIL_API_BASE}/payment/confirmation`,

  contactEnquiry: `${EMAIL_API_BASE}/contact-enquiry`,
  supportRequest: `${EMAIL_API_BASE}/support`,

  preferences: `${EMAIL_API_BASE}/preferences`,
  templates: `${EMAIL_API_BASE}/templates`,
  status: `${EMAIL_API_BASE}/status`,
});

export const EMAIL_API_CONFIG = Object.freeze({
  baseUrl: getApiUrl(EMAIL_API_BASE),

  timeout: 30000,

  withCredentials: true,

  headers: Object.freeze({
    Accept: 'application/json',
  }),

  retry: Object.freeze({
    enabled: false,
    attempts: 0,
  }),
});

/* ---------------------------------------------------------------------------
 * Email categories
 * ------------------------------------------------------------------------- */

export const EMAIL_CATEGORIES = Object.freeze({
  AUTHENTICATION: 'authentication',
  ACCOUNT: 'account',
  ADMISSION: 'admission',
  APPLICATION: 'application',
  DOCUMENT: 'document',
  PAYMENT: 'payment',
  EDUCATION: 'education',
  CAREER: 'career',
  SUPPORT: 'support',
  MARKETING: 'marketing',
  SYSTEM: 'system',
});

/* ---------------------------------------------------------------------------
 * Transactional email templates
 *
 * These are frontend template identifiers only.
 * Actual templates must be registered and rendered by the backend.
 * ------------------------------------------------------------------------- */

export const EMAIL_TEMPLATES = Object.freeze({
  WELCOME: 'welcome',

  EMAIL_VERIFICATION: 'email-verification',
  EMAIL_VERIFIED: 'email-verified',

  PASSWORD_RESET: 'password-reset',
  PASSWORD_CHANGED: 'password-changed',

  ACCOUNT_ACTIVATED: 'account-activated',
  ACCOUNT_SECURITY_ALERT: 'account-security-alert',

  ADMISSION_ENQUIRY: 'admission-enquiry',
  ADMISSION_GUIDANCE: 'admission-guidance',

  APPLICATION_RECEIVED: 'application-received',
  APPLICATION_STATUS_UPDATED: 'application-status-updated',

  DOCUMENT_UPLOADED: 'document-uploaded',
  DOCUMENT_VERIFIED: 'document-verified',
  DOCUMENT_REJECTED: 'document-rejected',

  PAYMENT_RECEIVED: 'payment-received',
  PAYMENT_FAILED: 'payment-failed',
  PAYMENT_REFUNDED: 'payment-refunded',

  COUNSELLING_REMINDER: 'counselling-reminder',
  DEADLINE_REMINDER: 'deadline-reminder',

  CAREER_ENQUIRY: 'career-enquiry',
  JOB_APPLICATION: 'job-application',

  SUPPORT_TICKET_CREATED: 'support-ticket-created',
  SUPPORT_TICKET_UPDATED: 'support-ticket-updated',

  CONTACT_ENQUIRY: 'contact-enquiry',
  SYSTEM_NOTIFICATION: 'system-notification',
});

/* ---------------------------------------------------------------------------
 * Email validation
 * ------------------------------------------------------------------------- */

export const EMAIL_VALIDATION = Object.freeze({
  maxLength: 254,
  localPartMaxLength: 64,
  domainMaxLength: 253,

  allowDisplayName: false,
  allowInternationalizedDomain: true,

  pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,

  blockedDomains: Object.freeze([
    'example.com',
    'example.org',
    'example.net',
  ]),
});

export const normalizeEmail = (email) => {
  if (typeof email !== 'string') return '';

  return email.trim().toLowerCase();
};

export const validateEmail = (email) => {
  const normalized = normalizeEmail(email);

  if (!normalized) {
    return {
      valid: false,
      normalized,
      reason: 'Email address is required.',
    };
  }

  if (normalized.length > EMAIL_VALIDATION.maxLength) {
    return {
      valid: false,
      normalized,
      reason: 'Email address exceeds the maximum length.',
    };
  }

  if (!EMAIL_VALIDATION.pattern.test(normalized)) {
    return {
      valid: false,
      normalized,
      reason: 'Enter a valid email address.',
    };
  }

  const [localPart, domain] = normalized.split('@');

  if (
    !localPart ||
    localPart.length > EMAIL_VALIDATION.localPartMaxLength
  ) {
    return {
      valid: false,
      normalized,
      reason: 'Email local part is invalid.',
    };
  }

  if (
    !domain ||
    domain.length > EMAIL_VALIDATION.domainMaxLength
  ) {
    return {
      valid: false,
      normalized,
      reason: 'Email domain is invalid.',
    };
  }

  if (EMAIL_VALIDATION.blockedDomains.includes(domain)) {
    return {
      valid: false,
      normalized,
      reason: 'Example domains are not accepted.',
    };
  }

  return {
    valid: true,
    normalized,
    reason: null,
  };
};

/* ---------------------------------------------------------------------------
 * Email request limits
 * ------------------------------------------------------------------------- */

export const EMAIL_LIMITS = Object.freeze({
  maxRecipients: 5,
  maxAttachments: 5,

  maxAttachmentSizeBytes: 10 * 1024 * 1024,
  maxTotalAttachmentSizeBytes: 20 * 1024 * 1024,

  maxSubjectLength: 200,
  maxMessageLength: 20000,

  verificationCodeLength: 6,
  verificationExpiryMinutes: 15,

  passwordResetExpiryMinutes: 15,

  resendCooldownSeconds: 60,
});

/* ---------------------------------------------------------------------------
 * Attachment policy
 * ------------------------------------------------------------------------- */

export const EMAIL_ATTACHMENT_CONFIG = Object.freeze({
  enabled: true,

  maxFiles: EMAIL_LIMITS.maxAttachments,

  maxFileSize: EMAIL_LIMITS.maxAttachmentSizeBytes,
  maxTotalSize: EMAIL_LIMITS.maxTotalAttachmentSizeBytes,

  allowedMimeTypes: Object.freeze([
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
  ]),

  blockedExtensions: Object.freeze([
    '.exe',
    '.bat',
    '.cmd',
    '.com',
    '.msi',
    '.sh',
    '.js',
    '.mjs',
    '.html',
    '.htm',
    '.php',
  ]),
});

/* ---------------------------------------------------------------------------
 * Email notification preferences
 * ------------------------------------------------------------------------- */

export const EMAIL_NOTIFICATION_DEFAULTS = Object.freeze({
  transactional: true,
  authentication: true,
  accountSecurity: true,

  admissionUpdates: true,
  applicationUpdates: true,
  documentUpdates: true,
  paymentUpdates: true,

  counsellingReminders: true,
  deadlineReminders: true,

  careerUpdates: true,
  supportUpdates: true,

  marketing: false,
  promotional: false,
});

/* ---------------------------------------------------------------------------
 * Email delivery status
 * ------------------------------------------------------------------------- */

export const EMAIL_STATUS = Object.freeze({
  PENDING: 'pending',
  QUEUED: 'queued',
  PROCESSING: 'processing',
  SENT: 'sent',
  DELIVERED: 'delivered',
  FAILED: 'failed',
  BOUNCED: 'bounced',
  REJECTED: 'rejected',
});

/* ---------------------------------------------------------------------------
 * Email security
 * ------------------------------------------------------------------------- */

export const EMAIL_SECURITY_CONFIG = Object.freeze({
  requireAuthenticatedRequests: true,

  requireCSRFProtection: true,

  enforceBackendAuthorization: true,

  preventClientSideSMTP: true,

  preventCredentialExposure: true,

  requireServerSideValidation: true,

  requireRateLimiting: true,

  requireTemplateAllowlist: true,

  preventArbitraryTemplateExecution: true,

  attachmentsRequireServerInspection: true,
});

/* ---------------------------------------------------------------------------
 * Email messages
 * ------------------------------------------------------------------------- */

export const EMAIL_MESSAGES = Object.freeze({
  INVALID_EMAIL: 'Please enter a valid email address.',
  EMAIL_REQUIRED: 'Email address is required.',

  VERIFICATION_SENT: 'Verification email has been requested.',
  VERIFICATION_FAILED: 'Unable to request email verification.',

  PASSWORD_RESET_SENT: 'Password reset instructions have been requested.',

  MESSAGE_SENT: 'Your message has been submitted.',
  MESSAGE_FAILED: 'Unable to submit your message.',

  ATTACHMENT_TOO_LARGE: 'Email attachment exceeds the permitted size.',
  ATTACHMENT_NOT_ALLOWED: 'This attachment type is not permitted.',

  RATE_LIMITED: 'Too many email requests. Please try again later.',
});

/* ---------------------------------------------------------------------------
 * Email utilities
 * ------------------------------------------------------------------------- */

export const isEmailTemplate = (template) =>
  Object.values(EMAIL_TEMPLATES).includes(template);

export const isEmailCategory = (category) =>
  Object.values(EMAIL_CATEGORIES).includes(category);

export const isEmailStatus = (status) =>
  Object.values(EMAIL_STATUS).includes(status);

export const getEmailEndpoint = (action) => {
  if (
    typeof action !== 'string' ||
    !Object.hasOwn(EMAIL_ENDPOINTS, action)
  ) {
    return null;
  }

  return EMAIL_ENDPOINTS[action];
};

export const getEmailUrl = (action) => {
  const endpoint = getEmailEndpoint(action);

  return endpoint ? getApiUrl(endpoint) : null;
};

export const createEmailRequestConfig = (action, options = {}) => {
  const endpoint = getEmailEndpoint(action);

  if (!endpoint) {
    throw new Error(`Unknown email action: ${action}`);
  }

  return {
    url: getApiUrl(endpoint),
    method: options.method || 'POST',
    timeout: EMAIL_API_CONFIG.timeout,
    withCredentials: EMAIL_API_CONFIG.withCredentials,
    headers: {
      ...EMAIL_API_CONFIG.headers,
      ...(options.headers || {}),
    },
    ...(options.data !== undefined ? { data: options.data } : {}),
  };
};

/* ---------------------------------------------------------------------------
 * Configuration validation
 * ------------------------------------------------------------------------- */

export const validateEmailConfig = () => {
  const errors = [];

  if (!EMAIL_API_CONFIG.baseUrl) {
    errors.push('Email API base URL is not configured.');
  }

  if (EMAIL_LIMITS.maxRecipients < 1) {
    errors.push('Email recipient limit must be at least one.');
  }

  if (EMAIL_LIMITS.maxAttachments < 0) {
    errors.push('Email attachment limit cannot be negative.');
  }

  if (EMAIL_LIMITS.maxAttachmentSizeBytes <= 0) {
    errors.push('Email attachment size must be positive.');
  }

  if (!EMAIL_VALIDATION.pattern) {
    errors.push('Email validation pattern is missing.');
  }

  return Object.freeze({
    valid: errors.length === 0,
    errors: Object.freeze(errors),
  });
};

/* ---------------------------------------------------------------------------
 * Central email configuration
 * ------------------------------------------------------------------------- */

export const EMAIL_CONFIG = Object.freeze({
  identity: EMAIL_IDENTITY,
  provider: EMAIL_PROVIDER,

  api: EMAIL_API_CONFIG,
  endpoints: EMAIL_ENDPOINTS,

  categories: EMAIL_CATEGORIES,
  templates: EMAIL_TEMPLATES,

  validation: EMAIL_VALIDATION,
  limits: EMAIL_LIMITS,
  attachments: EMAIL_ATTACHMENT_CONFIG,

  notifications: EMAIL_NOTIFICATION_DEFAULTS,
  statuses: EMAIL_STATUS,

  security: EMAIL_SECURITY_CONFIG,
  messages: EMAIL_MESSAGES,

  validate: validateEmailConfig,
  normalizeEmail,
  validateEmail,

  isTemplate: isEmailTemplate,
  isCategory: isEmailCategory,
  isStatus: isEmailStatus,

  getEndpoint: getEmailEndpoint,
  getUrl: getEmailUrl,
  createRequestConfig: createEmailRequestConfig,
});

export default EMAIL_CONFIG;
