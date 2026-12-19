'use strict';

/**
 * MedOrbits Global
 * File: src/middleware/async-handler.js
 * Version: 3.2.2
 *
 * Purpose:
 * - Safely wrap asynchronous Express handlers.
 * - Forward rejected promises to centralized error middleware.
 * - Support route handlers and middleware.
 * - Preserve Express request lifecycle and handler context.
 *
 * Compatible with Express 4 and Express 5.
 */

const ASYNC_HANDLER_ERRORS = Object.freeze({
  INVALID_HANDLER: 'ASYNC_HANDLER_INVALID_HANDLER',
});

/**
 * Validate an Express handler.
 *
 * @param {Function} handler
 * @returns {Function}
 */
function validateHandler(handler) {
  if (typeof handler !== 'function') {
    throw new TypeError(ASYNC_HANDLER_ERRORS.INVALID_HANDLER);
  }

  return handler;
}

/**
 * Wrap an asynchronous Express route handler.
 *
 * @param {Function} handler
 * @returns {Function}
 */
export function asyncHandler(handler) {
  validateHandler(handler);

  return function wrappedAsyncHandler(req, res, next) {
    try {
      const result = handler.call(this, req, res, next);

      return Promise.resolve(result).catch(next);
    } catch (error) {
      return next(error);
    }
  };
}

/**
 * Wrap asynchronous middleware.
 *
 * @param {Function} middleware
 * @returns {Function}
 */
export function asyncMiddleware(middleware) {
  return asyncHandler(middleware);
}

/**
 * Wrap multiple asynchronous handlers.
 *
 * @param {...Function} handlers
 * @returns {Function[]}
 */
export function asyncHandlers(...handlers) {
  if (handlers.length === 0) {
    throw new TypeError(ASYNC_HANDLER_ERRORS.INVALID_HANDLER);
  }

  return handlers.map((handler) => asyncHandler(handler));
}

/**
 * Wrap an asynchronous error-handling middleware.
 *
 * Express error middleware must retain four parameters.
 *
 * @param {Function} handler
 * @returns {Function}
 */
export function asyncErrorHandler(handler) {
  validateHandler(handler);

  if (handler.length < 4) {
    throw new TypeError(
      'Error handler must accept (error, req, res, next).',
    );
  }

  return function wrappedAsyncErrorHandler(error, req, res, next) {
    try {
      const result = handler.call(
        this,
        error,
        req,
        res,
        next,
      );

      return Promise.resolve(result).catch(next);
    } catch (nextError) {
      return next(nextError);
    }
  };
}

/**
 * Check whether a value is a promise-like object.
 *
 * @param {*} value
 * @returns {boolean}
 */
export function isPromiseLike(value) {
  return (
    value !== null &&
    value !== undefined &&
    (
      typeof value === 'object' ||
      typeof value === 'function'
    ) &&
    typeof value.then === 'function'
  );
}

export { ASYNC_HANDLER_ERRORS };

export default asyncHandler;
