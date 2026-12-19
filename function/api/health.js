/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: function/api/health.js
 * Version: 2.0.0
 *
 * Purpose:
 *   API health, liveness, and readiness monitoring.
 *
 * Runtime:
 *   Node.js 20+
 *
 * Handler contract:
 *   Node.js request/response (Vercel-style).
 *
 * Features:
 *   - GET and HEAD health requests.
 *   - OPTIONS preflight support.
 *   - Liveness checks.
 *   - Readiness checks.
 *   - Optional backend dependency verification.
 *   - Bounded dependency timeout.
 *   - Request correlation IDs.
 *   - Safe operational responses.
 *   - No sensitive environment information.
 *
 * Optional configuration:
 *   HEALTH_UPSTREAM_URL
 *   HEALTH_UPSTREAM_TIMEOUT_MS
 *   HEALTH_ALLOWED_ORIGINS
 *   ALLOWED_ORIGINS
 *
 * Query parameters:
 *   ?check=live
 *   ?check=ready
 *   ?check=full
 *
 * IMPORTANT:
 *   A successful liveness response does not prove that the database,
 *   storage, payment gateway, or other dependencies are operational.
 * =============================================================================
 */

const CONFIG = Object.freeze({
  DEFAULT_TIMEOUT_MS: 3_000,
  MAX_TIMEOUT_MS: 10_000,
  MAX_ORIGIN_LENGTH: 2_048,
  MAX_REQUEST_ID_LENGTH: 128,
  SERVICE_NAME: 'MedOrbits Global API',
  SERVICE_VERSION: '2.0.0',
});

const SECURITY_HEADERS = Object.freeze({
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store, no-cache, must-revalidate',
  'Pragma': 'no-cache',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
});

class HealthError extends Error {
  constructor(message, statusCode, code) {
    super(message);
    this.name = 'HealthError';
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

function positiveInteger(name, fallback, maximum) {
  const raw = env(name);

  if (!raw) return fallback;

  const value = Number(raw);

  if (!Number.isSafeInteger(value) || value <= 0) {
    return fallback;
  }

  return Math.min(value, maximum);
}

function createRequestId() {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }

  return `health-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function setHeader(res, name, value) {
  if (typeof res.setHeader === 'function') {
    res.setHeader(name, value);
  }
}

function applySecurityHeaders(res) {
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    setHeader(res, name, value);
  }
}

function sendJson(res, statusCode, payload, method) {
  applySecurityHeaders(res);

  res.statusCode = statusCode;

  if (typeof res.status === 'function') {
    res.status(statusCode);
  }

  if (method === 'HEAD') {
    if (typeof res.end === 'function') {
      return res.end();
    }

    return undefined;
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
 * REQUEST IDENTIFICATION
 * =============================================================================
 */

function getRequestId(req) {
  const supplied = req.headers?.['x-request-id'];

  if (
    typeof supplied === 'string' &&
    supplied.length > 0 &&
    supplied.length <= CONFIG.MAX_REQUEST_ID_LENGTH &&
    /^[a-zA-Z0-9._:-]+$/.test(supplied)
  ) {
    return supplied;
  }

  return createRequestId();
}

/* =============================================================================
 * ORIGIN VALIDATION
 * =============================================================================
 */

function getAllowedOrigins() {
  return env(
    'HEALTH_ALLOWED_ORIGINS',
    env('ALLOWED_ORIGINS'),
  )
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function isAllowedOrigin(origin) {
  if (!origin) return true;

  if (origin.length > CONFIG.MAX_ORIGIN_LENGTH) {
    return false;
  }

  const allowedOrigins = getAllowedOrigins();

  if (allowedOrigins.length === 0) {
    return false;
  }

  let requestOrigin;

  try {
    requestOrigin = new URL(origin).origin;
  } catch {
    return false;
  }

  return allowedOrigins.some((allowed) => {
    try {
      return new URL(allowed).origin === requestOrigin;
    } catch {
      return false;
    }
  });
}

function applyCors(req, res) {
  const origin = typeof req.headers?.origin === 'string'
    ? req.headers.origin.trim()
    : '';

  if (!origin) return;

  if (!isAllowedOrigin(origin)) {
    throw new HealthError(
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
    'GET, HEAD, OPTIONS',
  );
  setHeader(
    res,
    'Access-Control-Allow-Headers',
    'Content-Type, X-Request-ID',
  );
}

/* =============================================================================
 * HEALTH CHECK MODE
 * =============================================================================
 */

function getCheckMode(req) {
  const raw = req.query?.check;

  const mode = typeof raw === 'string'
    ? raw.trim().toLowerCase()
    : 'live';

  const allowedModes = new Set([
    'live',
    'ready',
    'full',
  ]);

  if (!allowedModes.has(mode)) {
    throw new HealthError(
      'Unsupported health check mode.',
      400,
      'INVALID_HEALTH_CHECK_MODE',
    );
  }

  return mode;
}

/* =============================================================================
 * LIVENESS CHECK
 * =============================================================================
 */

function checkLiveness() {
  return {
    status: 'healthy',
    check: 'liveness',
  };
}

/* =============================================================================
 * UPSTREAM READINESS CHECK
 * =============================================================================
 */

function getUpstreamUrl() {
  const configuredUrl = env('HEALTH_UPSTREAM_URL');

  if (!configuredUrl) {
    return null;
  }

  let parsed;

  try {
    parsed = new URL(configuredUrl);
  } catch {
    throw new HealthError(
      'Health dependency configuration is invalid.',
      503,
      'INVALID_HEALTH_CONFIGURATION',
    );
  }

  if (
    !['https:', 'http:'].includes(parsed.protocol) ||
    (
      process.env.NODE_ENV === 'production' &&
      parsed.protocol !== 'https:'
    ) ||
    parsed.username ||
    parsed.password
  ) {
    throw new HealthError(
      'Health dependency configuration is invalid.',
      503,
      'INVALID_HEALTH_CONFIGURATION',
    );
  }

  return parsed.toString();
}

async function checkUpstream() {
  const url = getUpstreamUrl();

  if (!url) {
    return {
      status: 'not_configured',
      check: 'upstream',
    };
  }

  const timeout = positiveInteger(
    'HEALTH_UPSTREAM_TIMEOUT_MS',
    CONFIG.DEFAULT_TIMEOUT_MS,
    CONFIG.MAX_TIMEOUT_MS,
  );

  const controller = new AbortController();

  const timer = setTimeout(
    () => controller.abort(),
    timeout,
  );

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
      redirect: 'error',
      signal: controller.signal,
    });

    if (!response.ok) {
      return {
        status: 'unhealthy',
        check: 'upstream',
      };
    }

    return {
      status: 'healthy',
      check: 'upstream',
    };
  } catch (error) {
    return {
      status: 'unhealthy',
      check: 'upstream',
    };
  } finally {
    clearTimeout(timer);
  }
}

/* =============================================================================
 * READINESS CHECK
 * =============================================================================
 */

async function checkReadiness() {
  const upstream = await checkUpstream();

  const ready = upstream.status !== 'unhealthy';

  return {
    status: ready ? 'ready' : 'not_ready',
    checks: {
      application: {
        status: 'healthy',
      },
      upstream,
    },
  };
}

/* =============================================================================
 * FULL HEALTH CHECK
 * =============================================================================
 */

async function checkFullHealth() {
  const readiness = await checkReadiness();

  return {
    status: readiness.status,
    checks: {
      liveness: checkLiveness(),
      ...readiness.checks,
    },
  };
}

/* =============================================================================
 * RESPONSE BUILDERS
 * =============================================================================
 */

function createHealthResponse(mode, result, requestId) {
  return {
    success: result.status === 'healthy' ||
      result.status === 'ready',
    service: CONFIG.SERVICE_NAME,
    version: CONFIG.SERVICE_VERSION,
    environment: process.env.NODE_ENV === 'production'
      ? 'production'
      : 'non-production',
    mode,
    status: result.status,
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    checks: result.checks ?? {
      application: result,
    },
    requestId,
  };
}

/* =============================================================================
 * MAIN HANDLER
 * =============================================================================
 */

export default async function healthHandler(req, res) {
  const requestId = getRequestId(req);

  setHeader(res, 'X-Request-ID', requestId);

  try {
    applySecurityHeaders(res);
    applyCors(req, res);

    if (req.method === 'OPTIONS') {
      res.statusCode = 204;

      if (typeof res.status === 'function') {
        return res.status(204).end();
      }

      return res.end();
    }

    if (!['GET', 'HEAD'].includes(req.method)) {
      setHeader(res, 'Allow', 'GET, HEAD, OPTIONS');

      return sendJson(
        res,
        405,
        {
          success: false,
          error: 'METHOD_NOT_ALLOWED',
          message: 'Only GET and HEAD requests are supported.',
          requestId,
        },
        req.method,
      );
    }

    const mode = getCheckMode(req);

    let result;

    switch (mode) {
      case 'live':
        result = checkLiveness();
        break;

      case 'ready':
        result = await checkReadiness();
        break;

      case 'full':
        result = await checkFullHealth();
        break;

      default:
        throw new HealthError(
          'Unsupported health check mode.',
          400,
          'INVALID_HEALTH_CHECK_MODE',
        );
    }

    const payload = createHealthResponse(
      mode,
      result,
      requestId,
    );

    const statusCode =
      result.status === 'healthy' || result.status === 'ready'
        ? 200
        : 503;

    return sendJson(
      res,
      statusCode,
      payload,
      req.method,
    );
  } catch (error) {
    if (error instanceof HealthError) {
      return sendJson(
        res,
        error.statusCode,
        {
          success: false,
          error: error.code,
          message: error.message,
          requestId,
        },
        req.method,
      );
    }

    console.error('[MedOrbits Health API]', {
      requestId,
      error: error instanceof Error
        ? error.message
        : 'Unknown health check error',
    });

    return sendJson(
      res,
      500,
      {
        success: false,
        error: 'HEALTH_CHECK_FAILED',
        message: 'Health check could not be completed.',
        requestId,
      },
      req.method,
    );
  }
}
