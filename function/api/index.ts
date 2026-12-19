/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: function/api/index.ts
 * Version: 2.0.0
 *
 * Purpose:
 *   Central API router and entry point.
 *
 * Runtime:
 *   Node.js 20+
 *
 * Responsibilities:
 *   - API route registration.
 *   - HTTP method validation.
 *   - CORS handling.
 *   - Request ID generation.
 *   - Standard API responses.
 *   - Safe error handling.
 *
 * Routes:
 *   GET  /api                 API information
 *   GET  /api/health          Health check
 *   POST /api/lead            Lead submission
 *   POST /api/contact         Contact submission
 *   GET  /api/download        Secure download
 *
 * IMPORTANT:
 *   Adapt route mounting to the actual deployment provider.
 *   This file does not automatically create an Express application.
 * =============================================================================
 */

import type {
  IncomingMessage,
  ServerResponse,
} from 'node:http';

import healthHandler from './health.js';
import leadHandler from './lead.js';
import contactHandler from './contact.js';
import downloadHandler from './download.js';

/* =============================================================================
 * TYPES
 * =============================================================================
 */

type ApiMethod = 'GET' | 'HEAD' | 'POST' | 'OPTIONS';

type ApiRequest = IncomingMessage & {
  method?: string;
  url?: string;
  headers: IncomingMessage['headers'];
  query?: Record<string, unknown>;
  body?: unknown;
};

type ApiResponse = ServerResponse & {
  status?: (code: number) => ApiResponse;
  json?: (payload: unknown) => ApiResponse;
};

type ApiHandler = (
  req: ApiRequest,
  res: ApiResponse,
) => void | Promise<void>;

type RouteDefinition = {
  methods: readonly ApiMethod[];
  handler: ApiHandler;
};

type ApiErrorPayload = {
  success: false;
  error: string;
  message: string;
  requestId: string;
};

/* =============================================================================
 * CONSTANTS
 * =============================================================================
 */

const API_CONFIG = Object.freeze({
  NAME: 'MedOrbits Global API',
  VERSION: '2.0.0',
  MAX_REQUEST_ID_LENGTH: 128,
  JSON_CONTENT_TYPE: 'application/json; charset=utf-8',
});

const SECURITY_HEADERS: Readonly<Record<string, string>> =
  Object.freeze({
    'Content-Type': API_CONFIG.JSON_CONTENT_TYPE,
    'Cache-Control': 'no-store, no-cache, must-revalidate',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  });

/* =============================================================================
 * REQUEST UTILITIES
 * =============================================================================
 */

function createRequestId(): string {
  return globalThis.crypto?.randomUUID?.() ??
    `mo-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function getRequestId(req: ApiRequest): string {
  const value = req.headers['x-request-id'];

  if (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= API_CONFIG.MAX_REQUEST_ID_LENGTH &&
    /^[a-zA-Z0-9._:-]+$/.test(value)
  ) {
    return value;
  }

  return createRequestId();
}

function getPathname(req: ApiRequest): string {
  const requestUrl = req.url || '/';

  try {
    return new URL(
      requestUrl,
      'http://localhost',
    ).pathname.replace(/\/+$/, '') || '/';
  } catch {
    return '/';
  }
}

/* =============================================================================
 * RESPONSE UTILITIES
 * =============================================================================
 */

function setHeader(
  res: ApiResponse,
  name: string,
  value: string,
): void {
  res.setHeader(name, value);
}

function applySecurityHeaders(res: ApiResponse): void {
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    setHeader(res, name, value);
  }
}

function sendJson(
  res: ApiResponse,
  statusCode: number,
  payload: unknown,
): void {
  applySecurityHeaders(res);

  res.statusCode = statusCode;

  if (typeof res.status === 'function') {
    res.status(statusCode);
  }

  if (typeof res.json === 'function') {
    res.json(payload);
    return;
  }

  res.end(JSON.stringify(payload));
}

function sendError(
  res: ApiResponse,
  statusCode: number,
  error: string,
  message: string,
  requestId: string,
): void {
  const payload: ApiErrorPayload = {
    success: false,
    error,
    message,
    requestId,
  };

  sendJson(res, statusCode, payload);
}

/* =============================================================================
 * CORS
 * =============================================================================
 */

function getAllowedOrigins(): string[] {
  const configured =
    process.env.API_ALLOWED_ORIGINS ??
    process.env.ALLOWED_ORIGINS ??
    '';

  return configured
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
}

function isAllowedOrigin(origin: string): boolean {
  const allowedOrigins = getAllowedOrigins();

  if (!allowedOrigins.length) {
    return false;
  }

  let normalizedOrigin: string;

  try {
    normalizedOrigin = new URL(origin).origin;
  } catch {
    return false;
  }

  return allowedOrigins.some((allowed) => {
    try {
      return new URL(allowed).origin === normalizedOrigin;
    } catch {
      return false;
    }
  });
}

function applyCors(
  req: ApiRequest,
  res: ApiResponse,
): boolean {
  const origin = req.headers.origin;

  if (!origin) {
    return true;
  }

  if (typeof origin !== 'string' || !isAllowedOrigin(origin)) {
    return false;
  }

  setHeader(res, 'Access-Control-Allow-Origin', origin);
  setHeader(res, 'Vary', 'Origin');
  setHeader(
    res,
    'Access-Control-Allow-Methods',
    'GET, HEAD, POST, OPTIONS',
  );
  setHeader(
    res,
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, X-Request-ID',
  );

  return true;
}

/* =============================================================================
 * ROUTE REGISTRY
 * =============================================================================
 */

const ROUTES: Readonly<Record<string, RouteDefinition>> =
  Object.freeze({
    '/api/health': {
      methods: ['GET', 'HEAD', 'OPTIONS'],
      handler: healthHandler as ApiHandler,
    },

    '/api/lead': {
      methods: ['POST', 'OPTIONS'],
      handler: leadHandler as ApiHandler,
    },

    '/api/contact': {
      methods: ['POST', 'OPTIONS'],
      handler: contactHandler as ApiHandler,
    },

    '/api/download': {
      methods: ['GET', 'OPTIONS'],
      handler: downloadHandler as ApiHandler,
    },
  });

/* =============================================================================
 * API INFORMATION
 * =============================================================================
 */

function apiInformation(
  req: ApiRequest,
  res: ApiResponse,
  requestId: string,
): void {
  sendJson(res, 200, {
    success: true,
    service: API_CONFIG.NAME,
    version: API_CONFIG.VERSION,
    status: 'operational',
    timestamp: new Date().toISOString(),
    requestId,
    endpoints: [
      {
        path: '/api/health',
        methods: ['GET', 'HEAD'],
      },
      {
        path: '/api/lead',
        methods: ['POST'],
      },
      {
        path: '/api/contact',
        methods: ['POST'],
      },
      {
        path: '/api/download',
        methods: ['GET'],
      },
    ],
  });
}

/* =============================================================================
 * METHOD VALIDATION
 * =============================================================================
 */

function handleOptions(res: ApiResponse): void {
  res.statusCode = 204;
  res.end();
}

function handleMethodNotAllowed(
  res: ApiResponse,
  methods: readonly ApiMethod[],
  requestId: string,
): void {
  setHeader(res, 'Allow', methods.join(', '));

  sendError(
    res,
    405,
    'METHOD_NOT_ALLOWED',
    'The requested HTTP method is not supported for this endpoint.',
    requestId,
  );
}

/* =============================================================================
 * ROUTER
 * =============================================================================
 */

export const apiHandler: ApiHandler = async (req, res) => {
  const requestId = getRequestId(req);

  setHeader(res, 'X-Request-ID', requestId);
  applySecurityHeaders(res);

  try {
    if (!applyCors(req, res)) {
      sendError(
        res,
        403,
        'ORIGIN_NOT_ALLOWED',
        'This request origin is not permitted.',
        requestId,
      );
      return;
    }

    const method = (req.method || 'GET').toUpperCase();
    const pathname = getPathname(req);

    if (method === 'OPTIONS') {
      handleOptions(res);
      return;
    }

    if (pathname === '/api' || pathname === '/api/') {
      if (!['GET', 'HEAD'].includes(method)) {
        handleMethodNotAllowed(
          res,
          ['GET', 'HEAD', 'OPTIONS'],
          requestId,
        );
        return;
      }

      if (method === 'HEAD') {
        res.statusCode = 200;
        res.end();
        return;
      }

      apiInformation(req, res, requestId);
      return;
    }

    const route = ROUTES[pathname];

    if (!route) {
      sendError(
        res,
        404,
        'ROUTE_NOT_FOUND',
        'The requested API endpoint does not exist.',
        requestId,
      );
      return;
    }

    if (!route.methods.includes(method as ApiMethod)) {
      handleMethodNotAllowed(
        res,
        route.methods,
        requestId,
      );
      return;
    }

    await route.handler(req, res);
  } catch (error) {
    console.error('[MedOrbits API Router]', {
      requestId,
      path: getPathname(req),
      error: error instanceof Error
        ? error.message
        : 'Unknown API error',
    });

    if (res.headersSent) {
      res.destroy(
        error instanceof Error ? error : undefined,
      );
      return;
    }

    sendError(
      res,
      500,
      'INTERNAL_SERVER_ERROR',
      'An unexpected API error occurred.',
      requestId,
    );
  }
};

/* =============================================================================
 * EXPORTS
 * =============================================================================
 */

export const apiRoutes = ROUTES;

export const apiMetadata = Object.freeze({
  name: API_CONFIG.NAME,
  version: API_CONFIG.VERSION,
  runtime: 'nodejs20+',
});

export default apiHandler;
