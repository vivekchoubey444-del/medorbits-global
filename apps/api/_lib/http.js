/**
 * MedOrbits Global | HTTP Security & Response Engine
 * File: apps/api/_lib/http.js
 * Version: 3.0.0
 * Policy: MO-HTTP-001
 * Runtime: Node.js >=22.13.0 | ESM
 */

import { randomUUID } from "node:crypto";

import {
  BadRequestError,
  AppError,
  sendError,
  sendSuccess,
} from "./errors.js";

const MAX_BODY_SIZE = Number(
  process.env.HTTP_MAX_BODY_SIZE || 1_048_576,
);

const ALLOWED_ORIGINS = new Set(
  (process.env.CORS_ALLOWED_ORIGINS || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
);

const DEFAULT_HEADERS = Object.freeze({
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Cache-Control": "no-store",
});

const METHODS = new Set([
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "OPTIONS",
]);

/**
 * Apply standard security headers.
 */
export function setSecurityHeaders(res) {
  for (const [name, value] of Object.entries(DEFAULT_HEADERS)) {
    res.setHeader?.(name, value);
  }

  if (process.env.NODE_ENV === "production") {
    res.setHeader?.(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains",
    );
  }
}

/**
 * Configure strict CORS.
 */
export function applyCors(req, res, {
  methods = ["GET", "POST", "OPTIONS"],
  headers = ["Content-Type", "Authorization", "X-Request-ID"],
  credentials = false,
} = {}) {
  const origin = req.headers?.origin;

  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader?.("Access-Control-Allow-Origin", origin);
    res.setHeader?.("Vary", "Origin");
  }

  if (credentials && origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader?.("Access-Control-Allow-Credentials", "true");
  }

  res.setHeader?.(
    "Access-Control-Allow-Methods",
    methods.join(", "),
  );

  res.setHeader?.(
    "Access-Control-Allow-Headers",
    headers.join(", "),
  );

  res.setHeader?.("Access-Control-Max-Age", "600");

  return !origin || ALLOWED_ORIGINS.has(origin);
}

/**
 * Handle CORS preflight requests.
 */
export function handlePreflight(req, res, options = {}) {
  if (req.method !== "OPTIONS") return false;

  const allowed = applyCors(req, res, options);

  if (!allowed) {
    return sendError(
      res,
      new AppError("Origin is not allowed.", {
        statusCode: 403,
        code: "CORS_ORIGIN_DENIED",
      }),
    );
  }

  res.statusCode = 204;
  res.end();

  return true;
}

/**
 * Validate HTTP method.
 */
export function requireMethod(req, res, allowedMethods = []) {
  const allowed = allowedMethods
    .map((method) => method.toUpperCase());

  if (!allowed.every((method) => METHODS.has(method))) {
    throw new TypeError("Invalid HTTP method configuration.");
  }

  if (!allowed.includes(req.method?.toUpperCase())) {
    res.setHeader?.("Allow", allowed.join(", "));

    sendError(
      res,
      new AppError("HTTP method not allowed.", {
        statusCode: 405,
        code: "METHOD_NOT_ALLOWED",
      }),
    );

    return false;
  }

  return true;
}

/**
 * Read request body safely.
 * Supports pre-parsed serverless JSON bodies and Node.js streams.
 */
export async function readJson(req, {
  maxBytes = MAX_BODY_SIZE,
  required = true,
} = {}) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) {
    throw new TypeError("Invalid request body size limit.");
  }

  const contentType = req.headers?.["content-type"] || "";

  if (
    !contentType.toLowerCase().startsWith("application/json")
  ) {
    throw new AppError("Content-Type must be application/json.", {
      statusCode: 415,
      code: "UNSUPPORTED_MEDIA_TYPE",
    });
  }

  if (req.body !== undefined) {
    if (
      typeof req.body === "string" ||
      Buffer.isBuffer(req.body)
    ) {
      const raw = Buffer.isBuffer(req.body)
        ? req.body
        : Buffer.from(req.body);

      if (raw.length > maxBytes) {
        throw new AppError("Request body is too large.", {
          statusCode: 413,
          code: "PAYLOAD_TOO_LARGE",
        });
      }

      if (!raw.length && !required) return {};

      try {
        return JSON.parse(raw.toString("utf8"));
      } catch {
        throw new BadRequestError("Invalid JSON request body.");
      }
    }

    if (
      typeof req.body === "object" &&
      !Array.isArray(req.body)
    ) {
      const serialized = JSON.stringify(req.body);

      if (Buffer.byteLength(serialized, "utf8") > maxBytes) {
        throw new AppError("Request body is too large.", {
          statusCode: 413,
          code: "PAYLOAD_TOO_LARGE",
        });
      }

      return req.body;
    }

    throw new BadRequestError("Invalid JSON request body.");
  }

  const chunks = [];
  let total = 0;

  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk)
      ? chunk
      : Buffer.from(chunk);

    total += buffer.length;

    if (total > maxBytes) {
      throw new AppError("Request body is too large.", {
        statusCode: 413,
        code: "PAYLOAD_TOO_LARGE",
      });
    }

    chunks.push(buffer);
  }

  if (!total && !required) return {};

  if (!total) {
    throw new BadRequestError("Request body is required.");
  }

  try {
    const parsed = JSON.parse(
      Buffer.concat(chunks).toString("utf8"),
    );

    if (
      parsed === null ||
      typeof parsed !== "object" ||
      Array.isArray(parsed)
    ) {
      throw new Error("JSON object required.");
    }

    return parsed;
  } catch {
    throw new BadRequestError("Invalid JSON request body.");
  }
}

/**
 * Generate or validate a request correlation ID.
 */
export function getRequestId(req) {
  const supplied = req.headers?.["x-request-id"];

  return typeof supplied === "string" &&
    /^[a-zA-Z0-9._-]{1,128}$/.test(supplied)
    ? supplied
    : randomUUID();
}

/**
 * Send a JSON response with standard headers.
 */
export function json(res, statusCode, data) {
  setSecurityHeaders(res);
  res.setHeader?.("Content-Type", "application/json; charset=utf-8");

  if (typeof res.status === "function") {
    return res.status(statusCode).json(data);
  }

  res.statusCode = statusCode;
  return res.end(JSON.stringify(data));
}

/**
 * Send standardized successful response.
 */
export function success(res, data, options = {}) {
  setSecurityHeaders(res);

  return sendSuccess(res, data, options);
}

/**
 * Send standardized error response.
 */
export function failure(res, error, requestId) {
  setSecurityHeaders(res);

  return sendError(res, error, { requestId });
}

/**
 * Standard endpoint preparation.
 *
 * Returns false when the request has already been answered.
 */
export function prepareRequest(req, res, {
  methods = ["GET", "POST", "OPTIONS"],
  cors = {},
  preflight = true,
} = {}) {
  setSecurityHeaders(res);

  const requestId = getRequestId(req);
  res.setHeader?.("X-Request-ID", requestId);

  const corsAllowed = applyCors(req, res, cors);

  if (!corsAllowed) {
    failure(
      res,
      new AppError("Origin is not allowed.", {
        statusCode: 403,
        code: "CORS_ORIGIN_DENIED",
      }),
      requestId,
    );

    return false;
  }

  if (preflight && req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return false;
  }

  if (!requireMethod(req, res, methods)) {
    return false;
  }

  return true;
}

/**
 * Export a consistent HTTP interface.
 */
export const HTTP = Object.freeze({
  setSecurityHeaders,
  applyCors,
  handlePreflight,
  requireMethod,
  readJson,
  getRequestId,
  json,
  success,
  failure,
  prepareRequest,
});

export default HTTP;
