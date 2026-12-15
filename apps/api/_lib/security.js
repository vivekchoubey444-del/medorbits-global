/**
 * MedOrbits Global | Core Application Security Engine
 * File: apps/api/_lib/security.js
 * Version: 3.0.0
 * Policy: MO-SEC-002
 * Runtime: Node.js >=22.13.0 | ESM
 */

import {
  createHash,
  createHmac,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";

const PRODUCTION = process.env.NODE_ENV === "production";

const CONFIG = Object.freeze({
  maxInputLength: 10_000,
  maxSecretLength: 16_384,
  allowedOrigins: new Set(
    (process.env.CORS_ALLOWED_ORIGINS || "")
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
  ),
});

/**
 * Validate plain objects.
 */
export function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
}

/**
 * Generate cryptographically secure random tokens.
 */
export function generateSecureToken(bytes = 32) {
  if (!Number.isInteger(bytes) || bytes < 16 || bytes > 128) {
    throw new RangeError("Token size must be between 16 and 128 bytes.");
  }

  return randomBytes(bytes).toString("base64url");
}

/**
 * Generate a unique request or operation identifier.
 */
export function generateRequestId() {
  return randomUUID();
}

/**
 * SHA-256 hashing.
 */
export function sha256(value) {
  if (typeof value !== "string" && !Buffer.isBuffer(value)) {
    throw new TypeError("A string or Buffer is required.");
  }

  return createHash("sha256").update(value).digest("hex");
}

/**
 * Constant-time comparison for equal-length values.
 */
export function safeCompare(left, right) {
  if (
    typeof left !== "string" ||
    typeof right !== "string"
  ) {
    return false;
  }

  const a = Buffer.from(left, "utf8");
  const b = Buffer.from(right, "utf8");

  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Generate an HMAC-SHA256 digest.
 */
export function createHmacSignature(payload, secret) {
  if (
    typeof secret !== "string" ||
    secret.length < 16 ||
    secret.length > CONFIG.maxSecretLength
  ) {
    throw new TypeError("Invalid HMAC secret.");
  }

  const data = Buffer.isBuffer(payload)
    ? payload
    : typeof payload === "string"
      ? payload
      : JSON.stringify(payload);

  return createHmac("sha256", secret)
    .update(data)
    .digest("hex");
}

/**
 * Verify an HMAC-SHA256 signature.
 */
export function verifyHmacSignature(payload, signature, secret) {
  if (
    typeof signature !== "string" ||
    !/^[a-fA-F0-9]{64}$/.test(signature)
  ) {
    return false;
  }

  try {
    const expected = createHmacSignature(payload, secret);
    return safeCompare(expected.toLowerCase(), signature.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * Verify Razorpay webhook signatures.
 * Pass the exact raw request body as a Buffer or string.
 */
export function verifyRazorpayWebhook(rawBody, signature, secret) {
  if (
    !Buffer.isBuffer(rawBody) &&
    typeof rawBody !== "string"
  ) {
    return false;
  }

  return verifyHmacSignature(rawBody, signature, secret);
}

/**
 * Verify Stripe webhook signatures.
 *
 * Prefer Stripe's official SDK constructEvent() method for production
 * webhook verification. This helper is not a replacement for it.
 */
export function verifyStripeWebhook(
  rawBody,
  signature,
  secret,
  toleranceSeconds = 300,
) {
  if (
    !Buffer.isBuffer(rawBody) &&
    typeof rawBody !== "string"
  ) {
    return false;
  }

  if (
    typeof signature !== "string" ||
    typeof secret !== "string" ||
    !Number.isInteger(toleranceSeconds) ||
    toleranceSeconds < 0
  ) {
    return false;
  }

  const parts = signature.split(",").map((part) => part.trim());
  const timestampPart = parts.find((part) => part.startsWith("t="));
  const signatures = parts
    .filter((part) => part.startsWith("v1="))
    .map((part) => part.slice(3));

  const timestamp = Number(timestampPart?.slice(2));

  if (
    !Number.isSafeInteger(timestamp) ||
    Math.abs(Math.floor(Date.now() / 1000) - timestamp) >
      toleranceSeconds
  ) {
    return false;
  }

  if (!signatures.length) return false;

  const signedPayload = `${timestamp}.${rawBody.toString()}`;
  const expected = createHmac("sha256", secret)
    .update(signedPayload)
    .digest("hex");

  return signatures.some((candidate) => safeCompare(candidate, expected));
}

/**
 * Check whether a browser origin is explicitly trusted.
 */
export function isAllowedOrigin(origin) {
  if (typeof origin !== "string" || !origin) return false;

  try {
    const parsed = new URL(origin);

    if (
      parsed.protocol !== "https:" &&
      !(parsed.protocol === "http:" && !PRODUCTION)
    ) {
      return false;
    }

    return CONFIG.allowedOrigins.has(parsed.origin);
  } catch {
    return false;
  }
}

/**
 * Validate a redirect URL against an explicit origin allowlist.
 */
export function validateRedirectUrl(value, allowedOrigins = []) {
  if (typeof value !== "string" || value.length > 2048) {
    return null;
  }

  try {
    const url = new URL(value);
    const allowed = new Set(allowedOrigins);

    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      !allowed.has(url.origin)
    ) {
      return null;
    }

    return url.toString();
  } catch {
    return null;
  }
}

/**
 * Remove control characters and bound text input.
 * This is not HTML sanitization or a replacement for schema validation.
 */
export function normalizeText(value, maxLength = CONFIG.maxInputLength) {
  if (typeof value !== "string") return "";

  if (!Number.isInteger(maxLength) || maxLength < 0) {
    throw new RangeError("Invalid maximum text length.");
  }

  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim()
    .slice(0, maxLength);
}

/**
 * Validate email format.
 * This checks syntax only, not mailbox ownership.
 */
export function isValidEmail(value) {
  return (
    typeof value === "string" &&
    value.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
  );
}

/**
 * Reject prototype-pollution property names recursively.
 */
export function hasUnsafeKeys(value, depth = 0) {
  if (depth > 20) return true;

  if (Array.isArray(value)) {
    return value.some((item) => hasUnsafeKeys(item, depth + 1));
  }

  if (!isPlainObject(value)) return false;

  return Object.entries(value).some(([key, child]) => {
    if (
      ["__proto__", "prototype", "constructor"].includes(key)
    ) {
      return true;
    }

    return hasUnsafeKeys(child, depth + 1);
  });
}

/**
 * Set standard security headers.
 */
export function applySecurityHeaders(res) {
  const headers = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Cache-Control": "no-store",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  };

  for (const [key, value] of Object.entries(headers)) {
    res.setHeader?.(key, value);
  }

  if (PRODUCTION) {
    res.setHeader?.(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains",
    );
  }
}

/**
 * Remove sensitive values before logging.
 */
export function redactSensitiveData(value, depth = 0) {
  if (depth > 10) return "[REDACTED]";

  const sensitive = /password|secret|token|authorization|cookie|api[-_]?key|cvv|card|credential/i;

  if (Array.isArray(value)) {
    return value.map((item) =>
      redactSensitiveData(item, depth + 1),
    );
  }

  if (!isPlainObject(value)) return value;

  const result = {};

  for (const [key, child] of Object.entries(value)) {
    result[key] = sensitive.test(key)
      ? "[REDACTED]"
      : redactSensitiveData(child, depth + 1);
  }

  return result;
}

/**
 * Return safe security configuration metadata.
 * Never expose actual secrets.
 */
export function getSecurityStatus() {
  return Object.freeze({
    production: PRODUCTION,
    httpsRequired: PRODUCTION,
    corsConfigured: CONFIG.allowedOrigins.size > 0,
    corsOriginCount: CONFIG.allowedOrigins.size,
    randomGenerator: "node:crypto",
    signatureAlgorithm: "HMAC-SHA256",
  });
}

/**
 * Central security interface.
 */
export const SECURITY = Object.freeze({
  isPlainObject,
  generateSecureToken,
  generateRequestId,
  sha256,
  safeCompare,
  createHmacSignature,
  verifyHmacSignature,
  verifyRazorpayWebhook,
  verifyStripeWebhook,
  isAllowedOrigin,
  validateRedirectUrl,
  normalizeText,
  isValidEmail,
  hasUnsafeKeys,
  applySecurityHeaders,
  redactSensitiveData,
  getSecurityStatus,
});

export default SECURITY;
