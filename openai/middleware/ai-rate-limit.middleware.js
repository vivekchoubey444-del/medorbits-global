import rateLimit from "express-rate-limit";

const DEFAULT_WINDOW_MS = 60 * 1000;
const DEFAULT_LIMIT = 20;

export function createAiRateLimitMiddleware(options = {}) {
  if (!options || typeof options !== "object" || Array.isArray(options)) {
    throw new TypeError("Rate-limit options must be an object.");
  }

  const windowMs = options.windowMs ?? DEFAULT_WINDOW_MS;
  const limit = options.limit ?? DEFAULT_LIMIT;

  if (!Number.isSafeInteger(windowMs) || windowMs <= 0) {
    throw new RangeError("windowMs must be a positive safe integer.");
  }

  if (!Number.isSafeInteger(limit) || limit < 0) {
    throw new RangeError("limit must be a non-negative safe integer.");
  }

  if (
    options.keyGenerator !== undefined &&
    typeof options.keyGenerator !== "function"
  ) {
    throw new TypeError("keyGenerator must be a function.");
  }

  if (
    options.skip !== undefined &&
    typeof options.skip !== "function"
  ) {
    throw new TypeError("skip must be a function.");
  }

  return rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      error: "Too many AI requests. Please try again later."
    },
    ...(options.keyGenerator
      ? { keyGenerator: options.keyGenerator }
      : {}),
    ...(options.skip
      ? { skip: options.skip }
      : {})
  });
}

export default Object.freeze({
  createAiRateLimitMiddleware
});
