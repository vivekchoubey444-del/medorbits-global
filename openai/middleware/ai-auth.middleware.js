import crypto from "node:crypto";

const MIN_TOKEN_LENGTH = 32;
const DEFAULT_HEADER_NAME = "authorization";

function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") {
    return false;
  }

  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");

  return (
    left.length === right.length &&
    crypto.timingSafeEqual(left, right)
  );
}

function extractBearerToken(headerValue) {
  if (typeof headerValue !== "string") {
    return "";
  }

  const match = /^Bearer\s+(\S+)$/i.exec(headerValue.trim());

  return match ? match[1] : "";
}

export function createAiAuthMiddleware(options = {}) {
  const expectedToken =
    options.token ?? process.env.MEDORBITS_AI_ACCESS_TOKEN;

  const headerName = (
    options.headerName || DEFAULT_HEADER_NAME
  ).toLowerCase();

  if (!/^[a-z0-9-]+$/.test(headerName)) {
    throw new TypeError("headerName must be a valid HTTP header name.");
  }

  return function aiAuthMiddleware(req, res, next) {
    if (
      typeof expectedToken !== "string" ||
      expectedToken.length < MIN_TOKEN_LENGTH
    ) {
      return res.status(503).json({
        error: "AI service authentication is not configured."
      });
    }

    const supplied =
      typeof req.get === "function"
        ? req.get(headerName)
        : req.headers?.[headerName];

    const token = extractBearerToken(supplied);

    if (!token || !safeEqual(token, expectedToken)) {
      return res.status(401).json({
        error: "Unauthorized."
      });
    }

    return next();
  };
}

export { safeEqual, extractBearerToken };

export default Object.freeze({
  createAiAuthMiddleware,
  safeEqual,
  extractBearerToken
});
