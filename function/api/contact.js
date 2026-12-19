/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: function/api/contact.js
 * Version: 2.0.0
 *
 * Purpose:
 *   Secure contact form submission handler.
 *
 * Runtime:
 *   Node.js 20+
 *
 * Handler contract:
 *   Node.js request/response (Vercel-style).
 *
 * Features:
 *   - POST-only submission.
 *   - JSON content validation.
 *   - Request-size enforcement.
 *   - Name, email, phone and message validation.
 *   - Optional subject and enquiry category.
 *   - Origin restrictions.
 *   - Optional Cloudflare Turnstile verification.
 *   - Configurable backend forwarding.
 *   - Bounded upstream timeout.
 *   - Safe JSON responses.
 *   - Request correlation IDs.
 *
 * Required configuration:
 *   CONTACT_SUBMISSION_URL
 *
 * Optional configuration:
 *   CONTACT_SUBMISSION_SECRET
 *   ALLOWED_ORIGINS
 *   MAX_BODY_BYTES
 *   MAX_MESSAGE_LENGTH
 *   TURNSTILE_SECRET_KEY
 *   CONTACT_UPSTREAM_TIMEOUT_MS
 *
 * IMPORTANT:
 *   This handler does not persist contact messages locally.
 *   The configured backend must store and process submissions.
 * =============================================================================
 */

const CONFIG = Object.freeze({
  MAX_BODY_BYTES: 20_000,
  MAX_NAME_LENGTH: 120,
  MAX_EMAIL_LENGTH: 254,
  MAX_PHONE_LENGTH: 30,
  MAX_SUBJECT_LENGTH: 180,
  MAX_CATEGORY_LENGTH: 100,
  MAX_MESSAGE_LENGTH: 5_000,
  MAX_ORIGIN_LENGTH: 2_048,
  UPSTREAM_TIMEOUT_MS: 8_000,
  TURNSTILE_TIMEOUT_MS: 5_000,
});

const JSON_HEADERS = Object.freeze({
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
});

class ContactError extends Error {
  constructor(message, statusCode, code) {
    super(message);
    this.name = 'ContactError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

/* =============================================================================
 * GENERAL UTILITIES
 * =============================================================================
 */

function env(name, fallback = '') {
  const value = process.env[name];

  return typeof value === 'string' && value.trim()
    ? value.trim()
    : fallback;
}

function positiveInteger(name, fallback) {
  const raw = env(name);

  if (!raw) return fallback;

  const value = Number(raw);

  return Number.isSafeInteger(value) && value > 0
    ? value
    : fallback;
}

function createRequestId() {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }

  return `contact-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function normalizeText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function isPlainObject(value) {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
}

function setHeader(res, name, value) {
  if (typeof res.setHeader === 'function') {
    res.setHeader(name, value);
  }
}

function sendJson(res, statusCode, payload) {
  for (const [name, value] of Object.entries(JSON_HEADERS)) {
    setHeader(res, name, value);
  }

  res.statusCode = statusCode;

  if (typeof res.status === 'function') {
    res.status(statusCode);
  }

  if (typeof res.json === 'function') {
    return res.json(payload);
  }

  if (typeof res.end === 'function') {
    return res.end(JSON.stringify(payload));
  }

  return undefined;
}

/* =============================================================================
 * CORS AND ORIGIN VALIDATION
 * =============================================================================
 */

function allowedOrigins() {
  return env('ALLOWED_ORIGINS')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function originIsAllowed(origin) {
  if (!origin) return true;

  if (origin.length > CONFIG.MAX_ORIGIN_LENGTH) {
    return false;
  }

  const configuredOrigins = allowedOrigins();

  if (configuredOrigins.length === 0) {
    return false;
  }

  let requestOrigin;

  try {
    requestOrigin = new URL(origin).origin;
  } catch {
    return false;
  }

  return configuredOrigins.some((allowed) => {
    try {
      return new URL(allowed).origin === requestOrigin;
    } catch {
      return false;
    }
  });
}

function applyCors(req, res) {
  const origin = normalizeText(req.headers?.origin);

  if (!origin) return;

  if (!originIsAllowed(origin)) {
    throw new ContactError(
      'This origin is not permitted.',
      403,
      'ORIGIN_NOT_ALLOWED',
    );
  }

  setHeader(res, 'Access-Control-Allow-Origin', origin);
  setHeader(res, 'Vary', 'Origin');
  setHeader(
    res,
    'Access-Control-Allow-Methods',
    'POST, OPTIONS',
  );
  setHeader(
    res,
    'Access-Control-Allow-Headers',
    'Content-Type, X-Request-ID',
  );
}

/* =============================================================================
 * REQUEST VALIDATION
 * =============================================================================
 */

function validateContentLength(req) {
  const raw = req.headers?.['content-length'];

  if (raw === undefined) return;

  const length = Number(raw);

  if (!Number.isSafeInteger(length) || length < 0) {
    throw new ContactError(
      'Invalid request length.',
      400,
      'INVALID_CONTENT_LENGTH',
    );
  }

  const maximum = positiveInteger(
    'MAX_BODY_BYTES',
    CONFIG.MAX_BODY_BYTES,
  );

  if (length > maximum) {
    throw new ContactError(
      'Request body exceeds the allowed size.',
      413,
      'PAYLOAD_TOO_LARGE',
    );
  }
}

function parseBody(req) {
  if (req.body === undefined || req.body === null) {
    throw new ContactError(
      'A JSON request body is required.',
      400,
      'MISSING_REQUEST_BODY',
    );
  }

  if (typeof req.body === 'string') {
    const maximum = positiveInteger(
      'MAX_BODY_BYTES',
      CONFIG.MAX_BODY_BYTES,
    );

    if (Buffer.byteLength(req.body, 'utf8') > maximum) {
      throw new ContactError(
        'Request body exceeds the allowed size.',
        413,
        'PAYLOAD_TOO_LARGE',
      );
    }

    try {
      const parsed = JSON.parse(req.body);

      if (!isPlainObject(parsed)) {
        throw new Error('Invalid body.');
      }

      return parsed;
    } catch {
      throw new ContactError(
        'Request body contains invalid JSON.',
        400,
        'INVALID_JSON',
      );
    }
  }

  if (!isPlainObject(req.body)) {
    throw new ContactError(
      'Request body must be a JSON object.',
      400,
      'INVALID_REQUEST_BODY',
    );
  }

  return req.body;
}

/* =============================================================================
 * FIELD VALIDATION
 * =============================================================================
 */

function requiredText(value, field, maximumLength) {
  if (typeof value !== 'string') {
    throw new ContactError(
      `The ${field} field is required.`,
      422,
      'REQUIRED_FIELD',
    );
  }

  const normalized = value.trim();

  if (!normalized) {
    throw new ContactError(
      `The ${field} field is required.`,
      422,
      'REQUIRED_FIELD',
    );
  }

  if (normalized.length > maximumLength) {
    throw new ContactError(
      `The ${field} field exceeds the allowed length.`,
      422,
      'FIELD_TOO_LONG',
    );
  }

  return normalized;
}

function optionalText(value, field, maximumLength) {
  if (value === undefined || value === null || value === '') {
    return '';
  }

  if (typeof value !== 'string') {
    throw new ContactError(
      `The ${field} field must be text.`,
      422,
      'INVALID_FIELD_TYPE',
    );
  }

  const normalized = value.trim();

  if (normalized.length > maximumLength) {
    throw new ContactError(
      `The ${field} field exceeds the allowed length.`,
      422,
      'FIELD_TOO_LONG',
    );
  }

  return normalized;
}

function validateEmail(value) {
  const email = requiredText(
    value,
    'email',
    CONFIG.MAX_EMAIL_LENGTH,
  ).toLowerCase();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ContactError(
      'Please provide a valid email address.',
      422,
      'INVALID_EMAIL',
    );
  }

  return email;
}

function validatePhone(value) {
  if (!value) return '';

  const phone = value.trim();

  if (!/^\+?[0-9\s().-]+$/.test(phone)) {
    throw new ContactError(
      'Please provide a valid phone number.',
      422,
      'INVALID_PHONE',
    );
  }

  const digits = phone.replace(/\D/g, '');

  if (digits.length < 7 || digits.length > 15) {
    throw new ContactError(
      'Phone number must contain between 7 and 15 digits.',
      422,
      'INVALID_PHONE_LENGTH',
    );
  }

  return phone;
}

function validateConsent(value) {
  if (value !== true) {
    throw new ContactError(
      'Please provide consent before submitting the form.',
      422,
      'CONSENT_REQUIRED',
    );
  }

  return true;
}

/* =============================================================================
 * CONTACT MESSAGE NORMALIZATION
 * =============================================================================
 */

function normalizeContact(input) {
  const name = requiredText(
    input.name ?? input.fullName,
    'name',
    CONFIG.MAX_NAME_LENGTH,
  );

  if (!/\p{L}/u.test(name)) {
    throw new ContactError(
      'Please provide a valid name.',
      422,
      'INVALID_NAME',
    );
  }

  const email = validateEmail(input.email);

  const phone = validatePhone(
    optionalText(
      input.phone ?? input.mobile,
      'phone',
      CONFIG.MAX_PHONE_LENGTH,
    ),
  );

  const subject = requiredText(
    input.subject,
    'subject',
    CONFIG.MAX_SUBJECT_LENGTH,
  );

  const message = requiredText(
    input.message,
    'message',
    positiveInteger(
      'MAX_MESSAGE_LENGTH',
      CONFIG.MAX_MESSAGE_LENGTH,
    ),
  );

  const category = optionalText(
    input.category ?? input.enquiryType,
    'category',
    CONFIG.MAX_CATEGORY_LENGTH,
  );

  const consent = validateConsent(
    input.consent ?? input.consentGiven,
  );

  return Object.freeze({
    name,
    email,
    phone,
    subject,
    category: category || 'general',
    message,
    consent,
    source: 'website-contact-form',
    submittedAt: new Date().toISOString(),
  });
}

/* =============================================================================
 * CLOUDFLARE TURNSTILE
 * =============================================================================
 */

async function verifyTurnstile(token, remoteIp) {
  const secret = env('TURNSTILE_SECRET_KEY');

  // Bot protection is optional until a secret is configured.
  if (!secret) return;

  if (typeof token !== 'string' || !token.trim()) {
    throw new ContactError(
      'Bot verification is required.',
      422,
      'BOT_VERIFICATION_REQUIRED',
    );
  }

  const controller = new AbortController();

  const timer = setTimeout(
    () => controller.abort(),
    CONFIG.TURNSTILE_TIMEOUT_MS,
  );

  try {
    const form = new URLSearchParams({
      secret,
      response: token.trim(),
    });

    if (remoteIp) {
      form.set('remoteip', remoteIp);
    }

    const response = await fetch(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form,
        signal: controller.signal,
      },
    );

    if (!response.ok) {
      throw new ContactError(
        'Bot verification service is unavailable.',
        503,
        'BOT_VERIFICATION_UNAVAILABLE',
      );
    }

    const result = await response.json();

    if (result.success !== true) {
      throw new ContactError(
        'Bot verification failed. Please try again.',
        422,
        'BOT_VERIFICATION_FAILED',
      );
    }
  } catch (error) {
    if (error instanceof ContactError) throw error;

    throw new ContactError(
      'Bot verification could not be completed.',
      503,
      'BOT_VERIFICATION_UNAVAILABLE',
    );
  } finally {
    clearTimeout(timer);
  }
}

/* =============================================================================
 * BACKEND SUBMISSION
 * =============================================================================
 */

function getBackendUrl() {
  const configuredUrl = env('CONTACT_SUBMISSION_URL');

  if (!configuredUrl) {
    throw new ContactError(
      'Contact submission service is not configured.',
      503,
      'CONTACT_SERVICE_NOT_CONFIGURED',
    );
  }

  let parsed;

  try {
    parsed = new URL(configuredUrl);
  } catch {
    throw new ContactError(
      'Contact service configuration is invalid.',
      503,
      'INVALID_CONTACT_SERVICE_CONFIGURATION',
    );
  }

  if (
    !['https:', 'http:'].includes(parsed.protocol) ||
    (
      process.env.NODE_ENV === 'production' &&
      parsed.protocol !== 'https:'
    )
  ) {
    throw new ContactError(
      'Contact service configuration is invalid.',
      503,
      'INVALID_CONTACT_SERVICE_CONFIGURATION',
    );
  }

  return parsed.toString();
}

async function forwardContact(contact, requestId) {
  const url = getBackendUrl();

  const timeout = positiveInteger(
    'CONTACT_UPSTREAM_TIMEOUT_MS',
    CONFIG.UPSTREAM_TIMEOUT_MS,
  );

  const controller = new AbortController();

  const timer = setTimeout(
    () => controller.abort(),
    timeout,
  );

  const headers = {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
    'X-Request-ID': requestId,
  };

  const secret = env('CONTACT_SUBMISSION_SECRET');

  if (secret) {
    headers.Authorization = `Bearer ${secret}`;
  }

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(contact),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new ContactError(
        'Your message could not be submitted at this time.',
        response.status === 429 ? 429 : 502,
        response.status === 429
          ? 'CONTACT_SERVICE_RATE_LIMITED'
          : 'CONTACT_SERVICE_FAILURE',
      );
    }

    let result = null;

    if (
      (response.headers.get('content-type') || '')
        .includes('application/json')
    ) {
      result = await response.json();
    }

    return {
      accepted: true,
      reference: typeof result?.reference === 'string'
        ? result.reference
        : null,
    };
  } catch (error) {
    if (error instanceof ContactError) throw error;

    if (error.name === 'AbortError') {
      throw new ContactError(
        'Contact submission service timed out.',
        504,
        'CONTACT_SERVICE_TIMEOUT',
      );
    }

    throw new ContactError(
      'Contact submission service is temporarily unavailable.',
      503,
      'CONTACT_SERVICE_UNAVAILABLE',
    );
  } finally {
    clearTimeout(timer);
  }
}

/* =============================================================================
 * MAIN HANDLER
 * =============================================================================
 */

export default async function contactHandler(req, res) {
  const requestId = createRequestId();

  setHeader(res, 'X-Request-ID', requestId);

  try {
    applyCors(req, res);

    if (req.method === 'OPTIONS') {
      res.statusCode = 204;

      if (typeof res.status === 'function') {
        return res.status(204).end();
      }

      return res.end();
    }

    if (req.method !== 'POST') {
      setHeader(res, 'Allow', 'POST, OPTIONS');

      return sendJson(res, 405, {
        success: false,
        error: 'method_not_allowed',
        message: 'Only POST requests are supported.',
        requestId,
      });
    }

    const contentType = normalizeText(
      req.headers?.['content-type'],
    ).toLowerCase();

    if (!contentType.startsWith('application/json')) {
      return sendJson(res, 415, {
        success: false,
        error: 'unsupported_media_type',
        message: 'Content-Type must be application/json.',
        requestId,
      });
    }

    validateContentLength(req);

    const input = parseBody(req);

    const contact = normalizeContact(input);

    await verifyTurnstile(
      input.turnstileToken ?? input['cf-turnstile-response'],
      req.headers?.['x-forwarded-for']?.split(',')[0]?.trim(),
    );

    const submission = await forwardContact(
      contact,
      requestId,
    );

    return sendJson(res, 201, {
      success: true,
      message: 'Your message has been received.',
      data: {
        accepted: submission.accepted,
        reference: submission.reference,
      },
      requestId,
    });
  } catch (error) {
    if (error instanceof ContactError) {
      return sendJson(res, error.statusCode, {
        success: false,
        error: error.code,
        message: error.message,
        requestId,
      });
    }

    // Never log contact form contents or personal information.
    console.error('[MedOrbits Contact API]', {
      requestId,
      error: error instanceof Error
        ? error.message
        : 'Unknown internal error',
    });

    return sendJson(res, 500, {
      success: false,
      error: 'internal_server_error',
      message: 'An unexpected error occurred. Please try again later.',
      requestId,
    });
  }
}
