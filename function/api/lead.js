/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: function/api/lead.js
 * Version: 2.0.0
 *
 * Purpose:
 *   Secure admission enquiry and lead submission handler.
 *
 * Runtime:
 *   Node.js 20+
 *
 * Handler contract:
 *   Node.js request/response (Vercel-style).
 *
 * Features:
 *   - POST-only submission endpoint.
 *   - JSON request validation.
 *   - Request-size enforcement.
 *   - Field normalization and validation.
 *   - Configurable origin restrictions.
 *   - Optional Cloudflare Turnstile verification.
 *   - Configured backend forwarding.
 *   - Bounded upstream timeout.
 *   - Safe error responses.
 *   - Request correlation IDs.
 *
 * Required configuration:
 *   LEAD_SUBMISSION_URL
 *
 * Optional configuration:
 *   LEAD_SUBMISSION_SECRET
 *   ALLOWED_ORIGINS
 *   MAX_BODY_BYTES
 *   MAX_MESSAGE_LENGTH
 *   TURNSTILE_SECRET_KEY
 *   LEAD_UPSTREAM_TIMEOUT_MS
 *
 * IMPORTANT:
 *   This handler does not store leads locally.
 *   A configured backend endpoint must persist accepted submissions.
 * =============================================================================
 */

const DEFAULTS = Object.freeze({
  MAX_BODY_BYTES: 20_000,
  MAX_MESSAGE_LENGTH: 5_000,
  MAX_NAME_LENGTH: 120,
  MAX_EMAIL_LENGTH: 254,
  MAX_PHONE_LENGTH: 30,
  MAX_COURSE_LENGTH: 160,
  MAX_SESSION_LENGTH: 40,
  UPSTREAM_TIMEOUT_MS: 8_000,
  TURNSTILE_TIMEOUT_MS: 5_000,
  MAX_ORIGIN_LENGTH: 2_048,
});

const ALLOWED_METHOD = 'POST';

const JSON_HEADERS = Object.freeze({
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
});

class LeadError extends Error {
  constructor(message, statusCode, code) {
    super(message);
    this.name = 'LeadError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

/* =============================================================================
 * GENERAL UTILITIES
 * =============================================================================
 */

function getEnv(name, fallback = '') {
  const value = process.env[name];

  return typeof value === 'string' && value.trim()
    ? value.trim()
    : fallback;
}

function getPositiveInteger(name, fallback) {
  const raw = getEnv(name);

  if (!raw) return fallback;

  const value = Number(raw);

  if (!Number.isSafeInteger(value) || value <= 0) {
    return fallback;
  }

  return value;
}

function createRequestId() {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }

  return `lead-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function normalizeString(value) {
  if (typeof value !== 'string') return '';

  return value.trim();
}

function isPlainObject(value) {
  if (value === null || typeof value !== 'object') {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
}

function setResponseHeader(res, name, value) {
  if (typeof res.setHeader === 'function') {
    res.setHeader(name, value);
  }
}

function sendJson(res, statusCode, payload) {
  for (const [name, value] of Object.entries(JSON_HEADERS)) {
    setResponseHeader(res, name, value);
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
 * ORIGIN VALIDATION
 * =============================================================================
 */

function getAllowedOrigins() {
  return getEnv('ALLOWED_ORIGINS')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function isAllowedOrigin(origin) {
  const allowedOrigins = getAllowedOrigins();

  // No Origin header is common for non-browser clients.
  // It must not be treated as authentication.
  if (!origin) return true;

  if (origin.length > DEFAULTS.MAX_ORIGIN_LENGTH) {
    return false;
  }

  if (allowedOrigins.length === 0) {
    return false;
  }

  try {
    const parsed = new URL(origin);

    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return false;
    }

    return allowedOrigins.some((allowed) => {
      try {
        return new URL(allowed).origin === parsed.origin;
      } catch {
        return false;
      }
    });
  } catch {
    return false;
  }
}

function applyCors(req, res) {
  const origin = normalizeString(req.headers?.origin);

  if (!origin) return;

  if (!isAllowedOrigin(origin)) {
    throw new LeadError(
      'This origin is not permitted.',
      403,
      'ORIGIN_NOT_ALLOWED',
    );
  }

  setResponseHeader(res, 'Access-Control-Allow-Origin', origin);
  setResponseHeader(res, 'Vary', 'Origin');
  setResponseHeader(
    res,
    'Access-Control-Allow-Methods',
    'POST, OPTIONS',
  );
  setResponseHeader(
    res,
    'Access-Control-Allow-Headers',
    'Content-Type, X-Request-ID',
  );
}

/* =============================================================================
 * REQUEST SIZE AND BODY VALIDATION
 * =============================================================================
 */

function validateContentLength(req) {
  const rawLength = req.headers?.['content-length'];

  if (rawLength === undefined) return;

  const length = Number(rawLength);

  if (!Number.isSafeInteger(length) || length < 0) {
    throw new LeadError(
      'Invalid request length.',
      400,
      'INVALID_CONTENT_LENGTH',
    );
  }

  const maximum = getPositiveInteger(
    'MAX_BODY_BYTES',
    DEFAULTS.MAX_BODY_BYTES,
  );

  if (length > maximum) {
    throw new LeadError(
      'Request body exceeds the allowed size.',
      413,
      'PAYLOAD_TOO_LARGE',
    );
  }
}

function parseRequestBody(req) {
  const body = req.body;

  if (body === undefined || body === null) {
    throw new LeadError(
      'A JSON request body is required.',
      400,
      'MISSING_REQUEST_BODY',
    );
  }

  if (typeof body === 'string') {
    const maximum = getPositiveInteger(
      'MAX_BODY_BYTES',
      DEFAULTS.MAX_BODY_BYTES,
    );

    if (Buffer.byteLength(body, 'utf8') > maximum) {
      throw new LeadError(
        'Request body exceeds the allowed size.',
        413,
        'PAYLOAD_TOO_LARGE',
      );
    }

    try {
      const parsed = JSON.parse(body);

      if (!isPlainObject(parsed)) {
        throw new Error('Invalid JSON object.');
      }

      return parsed;
    } catch {
      throw new LeadError(
        'Request body contains invalid JSON.',
        400,
        'INVALID_JSON',
      );
    }
  }

  if (!isPlainObject(body)) {
    throw new LeadError(
      'Request body must be a JSON object.',
      400,
      'INVALID_REQUEST_BODY',
    );
  }

  return body;
}

/* =============================================================================
 * FIELD VALIDATION
 * =============================================================================
 */

function requireString(value, field, maximumLength) {
  const normalized = normalizeString(value);

  if (!normalized) {
    throw new LeadError(
      `The ${field} field is required.`,
      422,
      'REQUIRED_FIELD',
    );
  }

  if (normalized.length > maximumLength) {
    throw new LeadError(
      `The ${field} field exceeds the allowed length.`,
      422,
      'FIELD_TOO_LONG',
    );
  }

  return normalized;
}

function optionalString(value, field, maximumLength) {
  if (value === undefined || value === null || value === '') {
    return '';
  }

  if (typeof value !== 'string') {
    throw new LeadError(
      `The ${field} field must be text.`,
      422,
      'INVALID_FIELD_TYPE',
    );
  }

  const normalized = value.trim();

  if (normalized.length > maximumLength) {
    throw new LeadError(
      `The ${field} field exceeds the allowed length.`,
      422,
      'FIELD_TOO_LONG',
    );
  }

  return normalized;
}

function validateEmail(value) {
  if (!value) return '';

  const email = value.toLowerCase();

  if (
    email.length > DEFAULTS.MAX_EMAIL_LENGTH ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    throw new LeadError(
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

  if (
    phone.length > DEFAULTS.MAX_PHONE_LENGTH ||
    !/^\+?[0-9\s().-]+$/.test(phone)
  ) {
    throw new LeadError(
      'Please provide a valid phone number.',
      422,
      'INVALID_PHONE',
    );
  }

  const digits = phone.replace(/\D/g, '');

  if (digits.length < 7 || digits.length > 15) {
    throw new LeadError(
      'Phone number must contain between 7 and 15 digits.',
      422,
      'INVALID_PHONE_LENGTH',
    );
  }

  return phone;
}

function validateConsent(value) {
  if (value !== true) {
    throw new LeadError(
      'Please provide consent before submitting your enquiry.',
      422,
      'CONSENT_REQUIRED',
    );
  }

  return true;
}

/* =============================================================================
 * LEAD NORMALIZATION
 * =============================================================================
 */

function normalizeLead(input) {
  const name = requireString(
    input.name ?? input.fullName,
    'name',
    DEFAULTS.MAX_NAME_LENGTH,
  );

  if (!/[\p{L}]/u.test(name)) {
    throw new LeadError(
      'Please provide a valid name.',
      422,
      'INVALID_NAME',
    );
  }

  const email = validateEmail(
    optionalString(
      input.email,
      'email',
      DEFAULTS.MAX_EMAIL_LENGTH,
    ),
  );

  const phone = validatePhone(
    optionalString(
      input.phone ?? input.mobile,
      'phone',
      DEFAULTS.MAX_PHONE_LENGTH,
    ),
  );

  if (!email && !phone) {
    throw new LeadError(
      'Provide at least one contact method: email or phone.',
      422,
      'CONTACT_REQUIRED',
    );
  }

  const course = optionalString(
    input.course ?? input.courseName,
    'course',
    DEFAULTS.MAX_COURSE_LENGTH,
  );

  const session = optionalString(
    input.session ?? input.admissionSession,
    'session',
    DEFAULTS.MAX_SESSION_LENGTH,
  );

  const message = optionalString(
    input.message ?? input.enquiry ?? input.notes,
    'message',
    getPositiveInteger(
      'MAX_MESSAGE_LENGTH',
      DEFAULTS.MAX_MESSAGE_LENGTH,
    ),
  );

  const source = optionalString(
    input.source,
    'source',
    100,
  );

  const consent = validateConsent(
    input.consent ?? input.consentGiven,
  );

  return Object.freeze({
    name,
    email,
    phone,
    course,
    session,
    message,
    source: source || 'website',
    consent,
    submittedAt: new Date().toISOString(),
  });
}

/* =============================================================================
 * OPTIONAL CLOUDFLARE TURNSTILE VERIFICATION
 * =============================================================================
 */

async function verifyTurnstile(token, remoteIp) {
  const secret = getEnv('TURNSTILE_SECRET_KEY');

  // Turnstile is optional until configured.
  if (!secret) return;

  if (typeof token !== 'string' || !token.trim()) {
    throw new LeadError(
      'Bot verification is required.',
      422,
      'BOT_VERIFICATION_REQUIRED',
    );
  }

  const controller = new AbortController();

  const timer = setTimeout(
    () => controller.abort(),
    DEFAULTS.TURNSTILE_TIMEOUT_MS,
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
      throw new LeadError(
        'Bot verification service is unavailable.',
        503,
        'BOT_VERIFICATION_UNAVAILABLE',
      );
    }

    const result = await response.json();

    if (result.success !== true) {
      throw new LeadError(
        'Bot verification failed. Please try again.',
        422,
        'BOT_VERIFICATION_FAILED',
      );
    }
  } catch (error) {
    if (error instanceof LeadError) throw error;

    throw new LeadError(
      'Bot verification could not be completed.',
      503,
      'BOT_VERIFICATION_UNAVAILABLE',
    );
  } finally {
    clearTimeout(timer);
  }
}

/* =============================================================================
 * BACKEND FORWARDING
 * =============================================================================
 */

function getSubmissionUrl() {
  const configuredUrl = getEnv('LEAD_SUBMISSION_URL');

  if (!configuredUrl) {
    throw new LeadError(
      'Lead submission service is not configured.',
      503,
      'LEAD_SERVICE_NOT_CONFIGURED',
    );
  }

  let parsed;

  try {
    parsed = new URL(configuredUrl);
  } catch {
    throw new LeadError(
      'Lead submission service configuration is invalid.',
      503,
      'INVALID_LEAD_SERVICE_CONFIGURATION',
    );
  }

  if (
    !['https:', 'http:'].includes(parsed.protocol) ||
    (process.env.NODE_ENV === 'production' && parsed.protocol !== 'https:')
  ) {
    throw new LeadError(
      'Lead submission service configuration is invalid.',
      503,
      'INVALID_LEAD_SERVICE_CONFIGURATION',
    );
  }

  return parsed.toString();
}

async function submitToBackend(lead, requestId) {
  const url = getSubmissionUrl();

  const timeout = getPositiveInteger(
    'LEAD_UPSTREAM_TIMEOUT_MS',
    DEFAULTS.UPSTREAM_TIMEOUT_MS,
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

  const secret = getEnv('LEAD_SUBMISSION_SECRET');

  if (secret) {
    headers.Authorization = `Bearer ${secret}`;
  }

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(lead),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new LeadError(
        'Your enquiry could not be submitted at this time.',
        response.status === 429 ? 429 : 502,
        response.status === 429
          ? 'LEAD_SERVICE_RATE_LIMITED'
          : 'LEAD_SERVICE_FAILURE',
      );
    }

    let result = null;

    const contentType = response.headers.get('content-type') || '';

    if (contentType.includes('application/json')) {
      result = await response.json();
    }

    return {
      accepted: true,
      reference: typeof result?.reference === 'string'
        ? result.reference
        : null,
    };
  } catch (error) {
    if (error instanceof LeadError) throw error;

    if (error.name === 'AbortError') {
      throw new LeadError(
        'Lead submission service timed out.',
        504,
        'LEAD_SERVICE_TIMEOUT',
      );
    }

    throw new LeadError(
      'Lead submission service is temporarily unavailable.',
      503,
      'LEAD_SERVICE_UNAVAILABLE',
    );
  } finally {
    clearTimeout(timer);
  }
}

/* =============================================================================
 * MAIN HANDLER
 * =============================================================================
 */

export default async function leadHandler(req, res) {
  const requestId = createRequestId();

  setResponseHeader(res, 'X-Request-ID', requestId);

  try {
    applyCors(req, res);

    if (req.method === 'OPTIONS') {
      res.statusCode = 204;

      if (typeof res.status === 'function') {
        return res.status(204).end();
      }

      return res.end();
    }

    if (req.method !== ALLOWED_METHOD) {
      setResponseHeader(res, 'Allow', 'POST, OPTIONS');

      return sendJson(res, 405, {
        success: false,
        error: 'method_not_allowed',
        message: 'Only POST requests are supported.',
        requestId,
      });
    }

    const contentType = normalizeString(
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

    const input = parseRequestBody(req);

    const lead = normalizeLead(input);

    await verifyTurnstile(
      input.turnstileToken ?? input['cf-turnstile-response'],
      req.headers?.['x-forwarded-for']?.split(',')[0]?.trim(),
    );

    const submission = await submitToBackend(lead, requestId);

    return sendJson(res, 201, {
      success: true,
      message: 'Your enquiry has been received.',
      data: {
        accepted: submission.accepted,
        reference: submission.reference,
      },
      requestId,
    });
  } catch (error) {
    if (error instanceof LeadError) {
      return sendJson(res, error.statusCode, {
        success: false,
        error: error.code,
        message: error.message,
        requestId,
      });
    }

    // Do not log submitted personal information or request bodies.
    console.error('[MedOrbits Lead API]', {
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
